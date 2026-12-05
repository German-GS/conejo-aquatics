import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { Ubicacion } from './ubicacion.entity.js';
import { StockUbicacion } from './stock-ubicacion.entity.js';
import { TipoUbicacion } from '../common/enums/tipo-ubicacion.enum.js';
import { ActividadService } from '../actividad/actividad.service.js';
import type { CrearUbicacionDto } from './dto/crear-ubicacion.dto.js';
import type { ActualizarUbicacionDto } from './dto/actualizar-ubicacion.dto.js';

export const NOMBRE_LOCAL_PRINCIPAL = 'Local Conejo Aquatics';

// Fuente única para tocar las existencias por ubicación. Ingresos, ajustes,
// mortalidad, traslados, ventas y devoluciones pasan por acá, así nunca hay
// dos caminos para cambiar el stock de un lugar.
@Injectable()
export class UbicacionesService implements OnApplicationBootstrap {
  constructor(
    @InjectRepository(Ubicacion)
    private readonly ubicacionRepo: Repository<Ubicacion>,
    @InjectRepository(StockUbicacion)
    private readonly stockRepo: Repository<StockUbicacion>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly actividad: ActividadService,
  ) {}

  // Al arrancar: garantiza que exista el local principal y que el stock que ya
  // existía (antes de haber ubicaciones) quede asignado a ese local. Es
  // idempotente: solo asigna productos que todavía no tienen filas por ubicación.
  async onApplicationBootstrap(): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      let principal = await manager.findOne(Ubicacion, { where: { esPrincipal: true } });
      if (!principal) {
        const existente = await manager.findOne(Ubicacion, { where: { nombre: NOMBRE_LOCAL_PRINCIPAL } });
        if (existente) {
          existente.esPrincipal = true;
          existente.tipo = TipoUbicacion.PROPIA;
          principal = await manager.save(existente);
        } else {
          principal = await manager.save(
            manager.create(Ubicacion, {
              nombre: NOMBRE_LOCAL_PRINCIPAL,
              tipo: TipoUbicacion.PROPIA,
              esPrincipal: true,
              activa: true,
            }),
          );
        }
      }
      await manager.query(
        `INSERT INTO stock_ubicacion (item_id, ubicacion_id, cantidad)
         SELECT i.id, $1, i.stock FROM inventario_items i
         WHERE i.stock > 0 AND NOT EXISTS (SELECT 1 FROM stock_ubicacion s WHERE s.item_id = i.id)`,
        [principal.id],
      );
    });
  }

  // Cada ubicación trae el nombre de su cliente (los acuarios en consignación) para mostrarlo.
  async listar(): Promise<(Ubicacion & { clienteNombre: string | null })[]> {
    const ubicaciones = await this.ubicacionRepo.find({ order: { esPrincipal: 'DESC', nombre: 'ASC' } });
    const ids = [...new Set(ubicaciones.map((u) => u.clienteId).filter((id): id is string => !!id))];
    const nombres = new Map<string, string>(
      ids.length
        ? ((await this.dataSource.query(`SELECT id, nombre FROM clientes WHERE id = ANY($1::uuid[])`, [ids])) as { id: string; nombre: string }[]).map((c) => [c.id, c.nombre])
        : [],
    );
    return ubicaciones.map((u) => Object.assign(u, { clienteNombre: u.clienteId ? (nombres.get(u.clienteId) ?? null) : null }));
  }

  // Mayoristas con consignación habilitada: de entre ellos se elige el dueño de un acuario nuevo.
  clientesConsignacion(): Promise<{ id: string; nombre: string }[]> {
    return this.dataSource.query(
      `SELECT id, nombre FROM clientes
       WHERE "tipoCliente" = 'mayorista' AND activo = true AND consignacion_habilitada = true
       ORDER BY nombre ASC`,
    );
  }

  // El cliente debe ser mayorista, estar activo y tener la consignación habilitada.
  private async verificarClienteConsignacion(clienteId: string): Promise<void> {
    const filas = (await this.dataSource.query(
      `SELECT nombre, "tipoCliente" AS "tipo", activo, consignacion_habilitada AS "habilitada" FROM clientes WHERE id = $1`,
      [clienteId],
    )) as { nombre: string; tipo: string; activo: boolean; habilitada: boolean }[];
    const c = filas[0];
    if (!c) throw new BadRequestException('El cliente elegido no existe.');
    if (c.tipo !== 'mayorista' || !c.activo || !c.habilitada) {
      throw new BadRequestException(`«${c.nombre}» no tiene la consignación habilitada. Actívala en Clientes (solo mayoristas).`);
    }
  }

  async buscar(id: string, manager?: EntityManager): Promise<Ubicacion> {
    const repo = manager ? manager.getRepository(Ubicacion) : this.ubicacionRepo;
    const ubicacion = await repo.findOneBy({ id });
    if (!ubicacion) throw new NotFoundException('Ubicación no encontrada.');
    return ubicacion;
  }

  // Ubicación a usar para una operación: la indicada (debe estar activa) o la principal.
  async resolver(id: string | null | undefined, manager?: EntityManager): Promise<Ubicacion> {
    const repo = manager ? manager.getRepository(Ubicacion) : this.ubicacionRepo;
    if (!id) {
      const principal = await repo.findOneBy({ esPrincipal: true });
      if (!principal) throw new BadRequestException('No hay una ubicación principal configurada.');
      return principal;
    }
    const ubicacion = await this.buscar(id, manager);
    if (!ubicacion.activa) {
      throw new BadRequestException(`La ubicación «${ubicacion.nombre}» está inactiva.`);
    }
    return ubicacion;
  }

  async crear(dto: CrearUbicacionDto, usuarioId: string): Promise<Ubicacion> {
    await this.verificarNombre(dto.nombre);
    if (dto.tipo === TipoUbicacion.CONSIGNATARIA) {
      if (!dto.clienteId) throw new BadRequestException('Elegí el cliente mayorista dueño del acuario (con la consignación habilitada en Clientes).');
      await this.verificarClienteConsignacion(dto.clienteId);
    }
    const guardada = await this.ubicacionRepo.save(
      this.ubicacionRepo.create({
        nombre: dto.nombre.trim(),
        tipo: dto.tipo,
        clienteId: dto.tipo === TipoUbicacion.CONSIGNATARIA ? dto.clienteId! : null,
        direccion: dto.direccion?.trim() || null,
        esPrincipal: false,
        activa: true,
      }),
    );
    await this.actividad.registrar({
      usuarioId,
      area: 'inventario',
      accion: 'ubicacion_crear',
      entidadTipo: 'ubicacion',
      entidadId: guardada.id,
      entidadNombre: guardada.nombre,
      descripcion: `Creó la ubicación «${guardada.nombre}» (${guardada.tipo === TipoUbicacion.PROPIA ? 'local propio' : 'acuario en consignación'}).`,
    });
    return guardada;
  }

  async actualizar(id: string, dto: ActualizarUbicacionDto, usuarioId: string): Promise<Ubicacion> {
    const ubicacion = await this.buscar(id);
    if (dto.nombre !== undefined && dto.nombre.trim() !== ubicacion.nombre) {
      await this.verificarNombre(dto.nombre, ubicacion.id);
      ubicacion.nombre = dto.nombre.trim();
    }
    if (dto.direccion !== undefined) ubicacion.direccion = dto.direccion?.trim() || null;
    if (dto.clienteId !== undefined) {
      if (ubicacion.tipo !== TipoUbicacion.CONSIGNATARIA) throw new BadRequestException('Solo un acuario en consignación tiene cliente.');
      if (dto.clienteId !== ubicacion.clienteId) await this.verificarClienteConsignacion(dto.clienteId);
      ubicacion.clienteId = dto.clienteId;
    }
    // Reactivar un acuario cuyo cliente ya no tiene la consignación habilitada no está permitido.
    if (dto.activa === true && !ubicacion.activa && ubicacion.clienteId) await this.verificarClienteConsignacion(ubicacion.clienteId);
    if (dto.activa !== undefined) {
      if (!dto.activa && ubicacion.esPrincipal) {
        throw new BadRequestException('La ubicación principal no se puede desactivar.');
      }
      if (!dto.activa) await this.verificarSinExistencias(ubicacion);
      ubicacion.activa = dto.activa;
    }
    const guardada = await this.ubicacionRepo.save(ubicacion);
    await this.actividad.registrar({
      usuarioId,
      area: 'inventario',
      accion: 'ubicacion_editar',
      entidadTipo: 'ubicacion',
      entidadId: guardada.id,
      entidadNombre: guardada.nombre,
      descripcion: `Editó la ubicación «${guardada.nombre}»${guardada.activa ? '' : ' (quedó inactiva)'}.`,
    });
    return guardada;
  }

  // Existencias de un producto en cada ubicación donde tiene unidades (o filas).
  existenciasDeItem(itemId: string): Promise<{ ubicacionId: string; nombre: string; tipo: TipoUbicacion; cantidad: number }[]> {
    return this.dataSource.query(
      `SELECT u.id AS "ubicacionId", u.nombre, u.tipo, s.cantidad
       FROM stock_ubicacion s JOIN ubicaciones u ON u.id = s.ubicacion_id
       WHERE s.item_id = $1
       ORDER BY u.es_principal DESC, u.nombre ASC`,
      [itemId],
    );
  }

  // Productos con existencias en una ubicación (para el selector de ventas).
  existenciasDeUbicacion(ubicacionId: string): Promise<{ itemId: string; cantidad: number }[]> {
    return this.dataSource.query(
      `SELECT item_id AS "itemId", cantidad FROM stock_ubicacion WHERE ubicacion_id = $1 AND cantidad > 0`,
      [ubicacionId],
    );
  }

  async cantidadEn(manager: EntityManager, itemId: string, ubicacionId: string): Promise<number> {
    const fila = await manager.getRepository(StockUbicacion).findOne({
      where: { item: { id: itemId }, ubicacion: { id: ubicacionId } },
    });
    return fila?.cantidad ?? 0;
  }

  // Suma (delta > 0) o resta (delta < 0) existencias en una ubicación. La resta
  // falla si la ubicación no tiene suficiente, antes de tocar la fila.
  async aplicar(
    manager: EntityManager,
    itemId: string,
    ubicacionId: string,
    delta: number,
    contexto: { nombreItem: string; nombreUbicacion: string },
  ): Promise<void> {
    if (delta === 0) return;
    if (delta < 0) {
      // Se lee con bloqueo y se compara antes de restar: así no depende de lo
      // que devuelva el UPDATE, que no es confiable para saber si tocó filas.
      const [fila] = (await manager.query(
        `SELECT cantidad FROM stock_ubicacion WHERE item_id = $1 AND ubicacion_id = $2 FOR UPDATE`,
        [itemId, ubicacionId],
      )) as { cantidad: number }[];
      const disponible = fila ? Number(fila.cantidad) : 0;
      if (disponible + delta < 0) {
        throw new BadRequestException(
          `Stock insuficiente de «${contexto.nombreItem}» en ${contexto.nombreUbicacion} (disponible: ${disponible}, se necesitan: ${-delta}).`,
        );
      }
      await manager.query(
        `UPDATE stock_ubicacion SET cantidad = cantidad + $3 WHERE item_id = $1 AND ubicacion_id = $2`,
        [itemId, ubicacionId, delta],
      );
      return;
    }
    await manager.query(
      `INSERT INTO stock_ubicacion (item_id, ubicacion_id, cantidad) VALUES ($1, $2, $3)
       ON CONFLICT (item_id, ubicacion_id) DO UPDATE SET cantidad = stock_ubicacion.cantidad + EXCLUDED.cantidad`,
      [itemId, ubicacionId, delta],
    );
  }

  private async verificarNombre(nombre: string, ignorarId?: string): Promise<void> {
    const otra = await this.ubicacionRepo.findOneBy({ nombre: nombre.trim() });
    if (otra && otra.id !== ignorarId) {
      throw new ConflictException(`Ya existe una ubicación llamada «${otra.nombre}».`);
    }
  }

  private async verificarSinExistencias(ubicacion: Ubicacion): Promise<void> {
    const [fila] = (await this.dataSource.query(
      `SELECT COUNT(*)::int AS n FROM stock_ubicacion WHERE ubicacion_id = $1 AND cantidad > 0`,
      [ubicacion.id],
    )) as { n: number }[];
    if (fila.n > 0) {
      throw new BadRequestException(
        `«${ubicacion.nombre}» todavía tiene mercancía. Trasladala a otra ubicación antes de desactivarla.`,
      );
    }
  }
}
