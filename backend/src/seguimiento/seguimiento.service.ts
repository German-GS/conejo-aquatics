import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ConsignacionService } from '../consignacion/consignacion.service.js';
import { ETAPA_TEXTO, ETAPAS, esActiva, siguienteEtapa, SECUENCIA, type Etapa } from './etapas.js';
import type { TipoPedidoSeguimiento } from './seguimiento-evento.entity.js';
import { redondear } from '../common/util/numero.js';

// Alertas: umbrales en horas (o días donde se indica). Si cambian, cambian aquí.
const HORAS_SIN_PREPARAR = 4;
const HORAS_REPOSICION_SIN_SALIR = 24;
const DIAS_LISTO_SIN_ENTREGAR = 2;
const DIAS_EN_CAMINO = 3;
const DIAS_SIN_FIRMA = 2;
const UMBRAL_SALDO_ACUARIO = 100_000; // colones que el acuario nos debe antes de avisar
const DIAS_TABLERO_HISTORICO = 30; // entregados y cancelados recientes que se muestran en el tablero

export type Alerta = {
  clave: string;
  nivel: 'alta' | 'media';
  titulo: string;
  detalle: string;
  ruta: string;
};

function horasDesde(fecha: Date | string | null): number {
  if (!fecha) return 0;
  return (Date.now() - new Date(fecha).getTime()) / 3_600_000;
}

function tiempo(horas: number): string {
  if (horas < 48) return `${Math.max(1, Math.floor(horas))} h`;
  return `${Math.floor(horas / 24)} días`;
}

@Injectable()
export class SeguimientoService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly consignacion: ConsignacionService,
  ) {}

  // Pedidos agrupados por etapa, el más antiguo primero. Los cerrados solo se muestran si son recientes.
  async tablero(filtro: { tipo?: TipoPedidoSeguimiento; ubicacionId?: string }) {
    const filas = (await this.dataSource.query(
      `WITH pedidos AS (
         SELECT 'web'::text AS tipo, p.id, p.numero::int AS numero, p.nombre AS cliente,
                p.telefono AS telefono, p.email AS email,
                u.id AS "ubicacionId", u.nombre AS ubicacion, p.total::text AS total,
                COALESCE(p.etapa, 'recibido') AS etapa,
                COALESCE(p.etapa_en, p.creado_en) AS "etapaEn", p.creado_en AS "creadoEn",
                (SELECT COALESCE(SUM(l.cantidad), 0)::int FROM pedido_web_lineas l WHERE l.pedido_id = p.id) AS unidades
         FROM pedidos_web p JOIN ubicaciones u ON u.id = p.ubicacion_id
         UNION ALL
         SELECT 'acuario'::text, s.id, s.numero, ub.nombre, NULL, NULL,
                ub.id, ub.nombre, NULL,
                s.etapa, s.etapa_en, s.creado_en,
                (SELECT COALESCE(SUM(l.pedida), 0)::int FROM solicitudes_acuario_lineas l WHERE l.solicitud_id = s.id)
         FROM solicitudes_acuario s JOIN ubicaciones ub ON ub.id = s.ubicacion_id
       )
       SELECT * FROM pedidos p
       WHERE ($1::text IS NULL OR p.tipo = $1)
         AND ($2::uuid IS NULL OR p."ubicacionId" = $2::uuid)
         AND (p.etapa IN ('recibido', 'preparacion', 'listo_envio', 'en_camino', 'enviado')
              OR p."etapaEn" > now() - make_interval(days => $3::int))
       ORDER BY p."creadoEn" ASC
       LIMIT 1000`,
      [filtro.tipo ?? null, filtro.ubicacionId ?? null, DIAS_TABLERO_HISTORICO],
    )) as {
      tipo: TipoPedidoSeguimiento;
      id: string;
      numero: number;
      cliente: string;
      telefono: string | null;
      email: string | null;
      ubicacionId: string;
      ubicacion: string;
      total: string | null;
      etapa: Etapa;
      etapaEn: Date;
      creadoEn: Date;
      unidades: number;
    }[];

    const tarjetas = filas.map((f) => ({
      tipo: f.tipo,
      id: f.id,
      referencia: f.tipo === 'web' ? `Pedido #${f.numero}` : `Reposición #${f.numero}`,
      cliente: f.cliente,
      contacto: f.tipo === 'web' ? { telefono: f.telefono, email: f.email } : null,
      ubicacionId: f.ubicacionId,
      ubicacion: f.ubicacion,
      unidades: f.unidades,
      total: f.total,
      etapa: f.etapa,
      creadoEn: f.creadoEn,
      etapaEn: f.etapaEn,
      horasEnEtapa: Math.floor(horasDesde(f.etapaEn)),
    }));

    const columnas = ETAPAS.map((etapa) => ({
      etapa,
      texto: ETAPA_TEXTO[etapa],
      pedidos: tarjetas.filter((t) => t.etapa === etapa && (!filtro.tipo || t.tipo === filtro.tipo)),
    }));
    return { columnas };
  }

  async detalle(tipo: TipoPedidoSeguimiento, id: string) {
    return tipo === 'web' ? this.detalleWeb(id) : this.detalleAcuario(id);
  }

  // Alertas del dashboard: pedidos atorados, firmas pendientes, liquidaciones por vencer y saldos altos.
  async alertas(): Promise<Alerta[]> {
    const alertas: Alerta[] = [];

    const web = (await this.dataSource.query(
      `SELECT p.id, p.numero, p.nombre, COALESCE(p.etapa, 'recibido') AS etapa,
              COALESCE(p.etapa_en, p.creado_en) AS "etapaEn"
       FROM pedidos_web p
       WHERE p.estado IN ('pendiente', 'listo')`,
    )) as { id: string; numero: number; nombre: string; etapa: Etapa; etapaEn: Date }[];
    for (const p of web) {
      const horas = horasDesde(p.etapaEn);
      if (p.etapa === 'recibido' && horas > HORAS_SIN_PREPARAR) {
        alertas.push({
          clave: `web-sin-preparar-${p.id}`,
          nivel: horas > 24 ? 'alta' : 'media',
          titulo: `Pedido #${p.numero} sin preparar`,
          detalle: `${p.nombre} · recibido hace ${tiempo(horas)}`,
          ruta: '/seguimiento',
        });
      }
      if (p.etapa === 'listo_envio' && horas > DIAS_LISTO_SIN_ENTREGAR * 24) {
        alertas.push({
          clave: `web-listo-${p.id}`,
          nivel: 'media',
          titulo: `Pedido #${p.numero} listo hace ${tiempo(horas)}`,
          detalle: `${p.nombre} · todavía no se entrega`,
          ruta: '/seguimiento',
        });
      }
      if (p.etapa === 'en_camino' && horas > DIAS_EN_CAMINO * 24) {
        alertas.push({
          clave: `web-camino-${p.id}`,
          nivel: 'media',
          titulo: `Pedido #${p.numero} en camino hace ${tiempo(horas)}`,
          detalle: `${p.nombre} · confirmá que llegó`,
          ruta: '/seguimiento',
        });
      }
    }

    const reposiciones = (await this.dataSource.query(
      `SELECT s.id, s.numero, s.etapa, s.etapa_en AS "etapaEn", ub.nombre AS acuario
       FROM solicitudes_acuario s JOIN ubicaciones ub ON ub.id = s.ubicacion_id
       WHERE s.etapa IN ('recibido', 'preparacion', 'listo_envio', 'enviado')`,
    )) as { id: string; numero: number; etapa: Etapa; etapaEn: Date; acuario: string }[];
    for (const r of reposiciones) {
      const horas = horasDesde(r.etapaEn);
      if (r.etapa === 'enviado' && horas > DIAS_SIN_FIRMA * 24) {
        alertas.push({
          clave: `acuario-sin-firma-${r.id}`,
          nivel: 'alta',
          titulo: `Falta la firma de recibido: Reposición #${r.numero}`,
          detalle: `${r.acuario} · enviado hace ${tiempo(horas)}`,
          ruta: '/seguimiento',
        });
      } else if (r.etapa !== 'enviado' && horas > HORAS_REPOSICION_SIN_SALIR) {
        alertas.push({
          clave: `acuario-sin-salir-${r.id}`,
          nivel: horas > 72 ? 'alta' : 'media',
          titulo: `Reposición #${r.numero} sin enviar`,
          detalle: `${r.acuario} · ${ETAPA_TEXTO[r.etapa].toLowerCase()} hace ${tiempo(horas)}`,
          ruta: '/seguimiento',
        });
      }
    }

    // Enlaces de firma de liquidación: los que están por vencer, y los vencidos sin firmar.
    const enlaces = (await this.dataSource.query(
      `SELECT e.id, e.expira_en AS "expiraEn", e.hasta, ub.nombre AS acuario
       FROM enlaces_acuario e JOIN ubicaciones ub ON ub.id = e.ubicacion_id
       WHERE e.tipo = 'liquidacion' AND e.firmado_en IS NULL AND e.revocado_en IS NULL
         AND e.creado_en > now() - interval '15 days'`,
    )) as { id: string; expiraEn: Date; hasta: string; acuario: string }[];
    for (const e of enlaces) {
      const restan = (new Date(e.expiraEn).getTime() - Date.now()) / 3_600_000;
      if (restan > 0 && restan <= 24) {
        alertas.push({
          clave: `liquidacion-por-vencer-${e.id}`,
          nivel: 'media',
          titulo: `Liquidación de ${e.acuario} sin firmar`,
          detalle: `El enlace vence en ${Math.max(1, Math.floor(restan))} h`,
          ruta: '/consignacion',
        });
      } else if (restan <= 0) {
        alertas.push({
          clave: `liquidacion-vencida-${e.id}`,
          nivel: 'media',
          titulo: `Enlace de firma vencido: ${e.acuario}`,
          detalle: `Hasta ${e.hasta}. Generá un enlace nuevo para que firme.`,
          ruta: '/consignacion',
        });
      }
    }

    // Saldos: lo que los acuarios nos deben por sus ventas directas.
    const acuarios = (await this.consignacion.resumen()) as { id: string; nombre: string; activa: boolean; porCobrar: string }[];
    for (const a of acuarios) {
      const cobrar = redondear(Number(a.porCobrar));
      if (a.activa && cobrar > UMBRAL_SALDO_ACUARIO) {
        alertas.push({
          clave: `saldo-acuario-${a.id}`,
          nivel: 'media',
          titulo: `${a.nombre} nos debe ${cobrar.toLocaleString('es-CR', { maximumFractionDigits: 0 })}`,
          detalle: 'Ventas directas del acuario pendientes de cobro',
          ruta: '/consignacion',
        });
      }
    }

    const orden = { alta: 0, media: 1 };
    return alertas.sort((a, b) => orden[a.nivel] - orden[b.nivel]);
  }

  private async detalleWeb(id: string) {
    const pedido = (await this.dataSource.query(
      `SELECT p.id, p.numero, p.nombre, p.telefono, p.email, p.nota, p.estado, p.total::text AS total,
              COALESCE(p.etapa, 'recibido') AS etapa, COALESCE(p.etapa_en, p.creado_en) AS "etapaEn", p.creado_en AS "creadoEn",
              u.id AS "ubicacionId", u.nombre AS ubicacion, u.direccion AS "ubicacionDireccion",
              f.id AS "facturaId", f."numeroConsecutivo" AS "facturaNumero"
       FROM pedidos_web p
       JOIN ubicaciones u ON u.id = p.ubicacion_id
       LEFT JOIN facturas f ON f.id = p.factura_id
       WHERE p.id = $1`,
      [id],
    )) as Record<string, unknown>[];
    if (!pedido[0]) throw new NotFoundException('Pedido no encontrado.');
    const p = pedido[0];
    const lineas = (await this.dataSource.query(
      `SELECT i.id AS "itemId", i.nombre, l.cantidad, l.precio_unitario::text AS "precioUnitario", l.subtotal::text AS subtotal
       FROM pedido_web_lineas l JOIN inventario_items i ON i.id = l.item_id
       WHERE l.pedido_id = $1 ORDER BY i.nombre`,
      [id],
    )) as { itemId: string; nombre: string; cantidad: number; precioUnitario: string; subtotal: string }[];
    return this.armarDetalle({
      tipo: 'web',
      id,
      referencia: `Pedido #${p.numero}`,
      cliente: String(p.nombre),
      contacto: { telefono: String(p.telefono), email: (p.email as string | null) ?? null },
      ubicacion: { id: String(p.ubicacionId), nombre: String(p.ubicacion), direccion: (p.ubicacionDireccion as string | null) ?? null },
      etapa: p.etapa as Etapa,
      etapaEn: p.etapaEn as Date,
      creadoEn: p.creadoEn as Date,
      nota: (p.nota as string | null) ?? null,
      total: String(p.total),
      abierto: ['pendiente', 'listo'].includes(String(p.estado)),
      lineas: lineas.map((l) => ({ itemId: l.itemId, nombre: l.nombre, cantidad: l.cantidad, enviada: null, recibida: null, subtotal: l.subtotal })),
      factura: p.facturaId ? { id: String(p.facturaId), numero: Number(p.facturaNumero) } : null,
      firma: null,
      puedeRemito: false,
    });
  }

  private async detalleAcuario(id: string) {
    const [s] = (await this.dataSource.query(
      `SELECT s.id, s.numero, s.etapa, s.etapa_en AS "etapaEn", s.creado_en AS "creadoEn", s.nota,
              s.firmante_nombre AS "firmanteNombre", s.firmante_cedula AS "firmanteCedula",
              s.recibida_en AS "recibidaEn", s.observacion_recepcion AS "observacionRecepcion",
              u.id AS "ubicacionId", u.nombre AS ubicacion, u.direccion AS "ubicacionDireccion"
       FROM solicitudes_acuario s JOIN ubicaciones u ON u.id = s.ubicacion_id
       WHERE s.id = $1`,
      [id],
    )) as Record<string, unknown>[];
    if (!s) throw new NotFoundException('Pedido no encontrado.');
    const lineas = (await this.dataSource.query(
      `SELECT item_id AS "itemId", nombre_item AS nombre, pedida, enviada, recibida FROM solicitudes_acuario_lineas
       WHERE solicitud_id = $1 ORDER BY nombre_item`,
      [id],
    )) as { itemId: string; nombre: string; pedida: number; enviada: number | null; recibida: number | null }[];
    return this.armarDetalle({
      tipo: 'acuario',
      id,
      referencia: `Reposición #${s.numero}`,
      cliente: String(s.ubicacion),
      contacto: null,
      ubicacion: { id: String(s.ubicacionId), nombre: String(s.ubicacion), direccion: (s.ubicacionDireccion as string | null) ?? null },
      etapa: s.etapa as Etapa,
      etapaEn: s.etapaEn as Date,
      creadoEn: s.creadoEn as Date,
      nota: (s.nota as string | null) ?? null,
      total: null,
      abierto: esActiva(s.etapa as Etapa),
      lineas: lineas.map((l) => ({ itemId: l.itemId, nombre: l.nombre, cantidad: l.pedida, enviada: l.enviada, recibida: l.recibida, subtotal: null })),
      factura: null,
      firma: s.firmanteNombre
        ? { nombre: String(s.firmanteNombre), cedula: (s.firmanteCedula as string | null) ?? null, fecha: s.recibidaEn as Date, observacion: (s.observacionRecepcion as string | null) ?? null }
        : null,
      puedeRemito: true,
    });
  }

  private async armarDetalle(d: {
    tipo: TipoPedidoSeguimiento;
    id: string;
    referencia: string;
    cliente: string;
    contacto: { telefono: string; email: string | null } | null;
    ubicacion: { id: string; nombre: string; direccion: string | null };
    etapa: Etapa;
    etapaEn: Date;
    creadoEn: Date;
    nota: string | null;
    total: string | null;
    abierto: boolean;
    lineas: { itemId: string; nombre: string; cantidad: number; enviada: number | null; recibida: number | null; subtotal: string | null }[];
    factura: { id: string; numero: number } | null;
    firma: { nombre: string; cedula: string | null; fecha: Date; observacion: string | null } | null;
    puedeRemito: boolean;
  }) {
    const eventos = (await this.dataSource.query(
      `SELECT etapa_anterior AS "etapaAnterior", etapa_nueva AS "etapaNueva", nota,
              usuario_nombre AS "usuarioNombre", creado_en AS "creadoEn"
       FROM seguimiento_eventos WHERE tipo = $1 AND pedido_id = $2 ORDER BY creado_en ASC`,
      [d.tipo, d.id],
    )) as unknown[];
    const siguiente = d.abierto ? siguienteEtapa(d.etapa) : null;
    // En el tablero el paso final lo marca la acción propia: entregar y cobrar (web) o la firma (acuario).
    const siguientePaso = siguiente && SECUENCIA.includes(siguiente) ? siguiente : null;
    return {
      ...d,
      estadoTexto: ETAPA_TEXTO[d.etapa],
      eventos,
      acciones: {
        siguiente: siguientePaso,
        siguienteTexto: siguientePaso ? ETAPA_TEXTO[siguientePaso] : null,
        puedeCancelar: d.tipo === 'web' ? d.abierto : ['recibido', 'preparacion', 'listo_envio'].includes(d.etapa),
        puedeEntregar: d.tipo === 'web' && d.abierto,
        requiereCantidades: siguientePaso === 'listo_envio' && d.tipo === 'acuario',
        esperaFirma: d.tipo === 'acuario' && d.etapa === 'enviado',
      },
      secuencia: SECUENCIA,
    };
  }
}

