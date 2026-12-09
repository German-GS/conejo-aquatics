import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, MoreThan, Repository } from 'typeorm';
import { RegistroActividad, type CambioCampo } from './registro-actividad.entity.js';
import { Usuario } from '../usuarios/usuario.entity.js';
import { ipActual } from '../common/contexto-peticion.js';

export const AREAS_ACTIVIDAD = [
  'catalogo',
  'inventario',
  'facturacion',
  'clientes',
  'usuarios',
  'seguridad',
  'sistema',
] as const;
export type AreaActividad = (typeof AREAS_ACTIVIDAD)[number];

export type DatosActividad = {
  usuarioId: string | null;
  area: AreaActividad;
  accion: string;
  entidadTipo: 'item' | 'categoria' | 'lote' | 'importacion' | 'factura' | 'pago' | 'cliente' | 'usuario' | 'sesion' | 'asiento' | 'ubicacion' | 'marca';
  // Quién figura como autor cuando no hay un usuario del personal (ej. un
  // cliente que se registra solo desde la tienda en línea).
  actorNombre?: string;
  // Dirección IP de donde vino la petición (eventos de seguridad).
  ip?: string | null;
  entidadId?: string | null;
  entidadNombre?: string | null;
  descripcion: string;
  cambios?: CambioCampo[] | null;
};

@Injectable()
export class ActividadService {
  private readonly logger = new Logger(ActividadService.name);

  constructor(
    @InjectRepository(RegistroActividad)
    private readonly repo: Repository<RegistroActividad>,
    @InjectRepository(Usuario)
    private readonly usuarioRepo: Repository<Usuario>,
  ) {}

  // Nunca debe tumbar la operación que se está registrando: si la
  // bitácora falla, se deja constancia en el log del servidor y la
  // operación (ej. guardar un precio) sigue su curso.
  async registrar(datos: DatosActividad, manager?: EntityManager): Promise<void> {
    try {
      const usuarioRepo = manager?.getRepository(Usuario) ?? this.usuarioRepo;
      const repo = manager?.getRepository(RegistroActividad) ?? this.repo;
      const usuario = datos.usuarioId
        ? await usuarioRepo.findOneBy({ id: datos.usuarioId })
        : null;
      await repo.save(
        repo.create({
          usuario: usuario ? ({ id: usuario.id } as Usuario) : null,
          usuarioNombre: usuario?.nombre ?? datos.actorNombre ?? 'Sistema',
          area: datos.area,
          accion: datos.accion,
          entidadTipo: datos.entidadTipo,
          entidadId: datos.entidadId ?? null,
          entidadNombre: datos.entidadNombre ?? null,
          descripcion: datos.descripcion,
          cambios: datos.cambios && datos.cambios.length > 0 ? datos.cambios : null,
          // Si quien registra no pasó la IP, se toma la de la petición en curso.
          ip: datos.ip ?? ipActual(),
        }),
      );
    } catch (err) {
      this.logger.error(
        `No se pudo registrar la actividad "${datos.accion}": ${(err as Error).message}`,
      );
    }
  }

  // Eventos de seguridad (inicios de sesión fallidos, accesos bloqueados):
  // los puede provocar cualquiera —incluso alguien sin cuenta—, así que
  // tienen tope para que un script no pueda inundar la tabla:
  //  - máximo 20 por IP y tipo cada 10 minutos;
  //  - con `sinRepetidos`, el mismo usuario repitiendo lo mismo deja una
  //    sola entrada cada 10 minutos.
  async registrarSeguridad(
    datos: DatosActividad & { sinRepetidos?: boolean },
  ): Promise<void> {
    try {
      const desde = new Date(Date.now() - 10 * 60_000);
      if (datos.ip) {
        const recientes = await this.repo.count({
          where: { accion: datos.accion, ip: datos.ip, creadoEn: MoreThan(desde) },
        });
        if (recientes >= 20) return;
      }
      if (datos.sinRepetidos) {
        const repetido = await this.repo.exists({
          where: {
            accion: datos.accion,
            descripcion: datos.descripcion,
            usuario: datos.usuarioId ? { id: datos.usuarioId } : undefined,
            ip: datos.ip ?? undefined,
            creadoEn: MoreThan(desde),
          },
        });
        if (repetido) return;
      }
    } catch (err) {
      this.logger.error(`No se pudo evaluar el tope de seguridad: ${(err as Error).message}`);
    }
    await this.registrar(datos);
  }

  async listar(filtros: {
    area?: string;
    acciones?: string[];
    usuarioId?: string;
    q?: string;
    antes?: string;
    limite?: number;
  }) {
    const limite = Math.min(Math.max(filtros.limite ?? 50, 1), 100);
    const qb = this.repo
      .createQueryBuilder('r')
      .orderBy('r.creadoEn', 'DESC')
      .take(limite + 1);

    if ((AREAS_ACTIVIDAD as readonly string[]).includes(filtros.area ?? '')) {
      qb.andWhere('r.area = :area', { area: filtros.area });
    }
    if (filtros.acciones && filtros.acciones.length > 0) {
      qb.andWhere('r.accion IN (:...acciones)', { acciones: filtros.acciones });
    }
    if (filtros.usuarioId) qb.andWhere('r.usuario_id = :uid', { uid: filtros.usuarioId });
    if (filtros.antes) {
      const fecha = new Date(filtros.antes);
      if (!Number.isNaN(fecha.getTime())) qb.andWhere('r.creadoEn < :antes', { antes: fecha });
    }
    const q = filtros.q?.trim();
    if (q) {
      qb.andWhere(
        `(r.descripcion ILIKE :q OR r.entidad_nombre ILIKE :q OR r.usuario_nombre ILIKE :q)`,
        { q: `%${q.replace(/[%_]/g, '\\$&')}%` },
      );
    }

    const filas = await qb.getMany();
    const hayMas = filas.length > limite;
    return { registros: filas.slice(0, limite), hayMas };
  }

  // Usuarios que alguna vez dejaron algo en la bitácora — para el filtro.
  // Lista para el filtro de la bitácora. No incluye a la cuenta protegida (administrador del sistema).
  async usuarios() {
    return this.repo
      .createQueryBuilder('r')
      .leftJoin('r.usuario', 'u')
      .select('r.usuario_id', 'id')
      .addSelect('MAX(r.usuario_nombre)', 'nombre')
      .where('r.usuario_id IS NOT NULL')
      .andWhere('(u.protegido IS NULL OR u.protegido = false)')
      .groupBy('r.usuario_id')
      .orderBy('nombre', 'ASC')
      .getRawMany<{ id: string; nombre: string }>();
  }
}

// Utilidades para armar las listas de cambios de una edición.
export function diferencias(
  antes: Record<string, string | null>,
  despues: Record<string, string | null>,
  etiquetas: Record<string, string>,
): CambioCampo[] {
  return Object.keys(etiquetas)
    .filter((k) => (antes[k] ?? null) !== (despues[k] ?? null))
    .map((k) => ({ campo: etiquetas[k], antes: antes[k] ?? null, despues: despues[k] ?? null }));
}

export const METODO_PAGO_TEXTO: Record<string, string> = {
  efectivo: 'efectivo',
  transferencia: 'transferencia',
  sinpe: 'SINPE Móvil',
  tarjeta: 'tarjeta',
  cheque: 'cheque',
};

/**
 * IP del cliente según Express (con `trust proxy` configurado en main.ts, ya
 * descuenta el proxy de Cloud Run). No se lee X-Forwarded-For a mano: un
 * cliente podría mandarlo inventado para falsear su IP en la bitácora.
 */
export function ipDe(req: { ip?: string }): string | null {
  return (req.ip ?? '').replace(/^::ffff:/, '').slice(0, 64) || null;
}
