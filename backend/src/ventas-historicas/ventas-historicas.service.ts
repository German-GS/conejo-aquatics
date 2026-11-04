import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Cliente } from '../clientes/cliente.entity.js';
import { Factura } from '../facturacion/factura.entity.js';
import { FacturaLinea } from '../facturacion/factura-linea.entity.js';
import { InventarioItem } from '../inventario/inventario-item.entity.js';
import { diasEntre } from '../common/util/fecha.js';
import { Pago } from '../facturacion/pago.entity.js';
import { MetodoPago } from '../common/enums/metodo-pago.enum.js';
import { Usuario } from '../usuarios/usuario.entity.js';
import { ContabilidadService } from '../contabilidad/contabilidad.service.js';
import { mediodiaCostaRica } from '../common/util/fecha.js';
import { ActividadService } from '../actividad/actividad.service.js';
import { CondicionPago } from '../common/enums/condicion-pago.enum.js';
import { EstadoCobroFactura } from '../common/enums/estado-cobro-factura.enum.js';
import { TipoCliente } from '../common/enums/tipo-cliente.enum.js';
import { TipoVenta } from '../common/enums/tipo-venta.enum.js';
import { parsearLibro } from './parser-excel.js';
import { AJUSTES_TRABAJO_2026 } from './ajustes-trabajo-2026.js';
import { claveCliente, construirPlan, resumenPlan, type FotoBase, type OpcionesPlan, type Plan } from './planificador.js';
import { numeroFactura } from '../common/util/numero.js';
import { colonesExacto } from '../common/util/formato.js';

export type ResumenAplicacion = {
  clientesCreados: number;
  clientesYaExistian: number;
  facturasCreadas: number;
  facturasYaImportadas: number;
  facturasOmitidas: number;
  total: number;
};

// Importa ventas pasadas desde un Excel. Garantías (cubiertas por pruebas):
//  - NO toca inventario, lotes ni kardex: las líneas solo apuntan al
//    producto, no descuentan stock.
//  - Contabilidad mínima, con la fecha original: venta (Cuentas por cobrar
//    contra Ventas) y cobro (Caja y bancos contra Cuentas por cobrar). Sin IVA
//    y sin costo de ventas: lo que entró va a bancos y lo que se debe queda en
//    Cuentas por cobrar.
//  - Repetible: cada venta lleva una clave de origen única; volver a
//    correrlo no duplica nada.
// Todo ocurre en una sola transacción: o se importa todo o nada.
@Injectable()
export class VentasHistoricasService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly actividad: ActividadService,
    private readonly contabilidad: ContabilidadService,
  ) {}

  private async foto(): Promise<FotoBase> {
    const [clientes, items, claves] = await Promise.all([
      this.dataSource.query(`SELECT id, nombre, telefono FROM clientes`) as Promise<FotoBase['clientes']>,
      this.dataSource.query(`SELECT id, codigo, nombre FROM inventario_items`) as Promise<FotoBase['items']>,
      this.dataSource.query(`SELECT origen_clave FROM facturas WHERE origen_clave IS NOT NULL`) as Promise<{ origen_clave: string }[]>,
    ]);
    return { clientes, items, clavesFacturas: new Set(claves.map((c) => c.origen_clave)) };
  }

  /** Simulación: lee el Excel y dice qué pasaría, sin escribir nada. */
  async previsualizar(buffer: Buffer, opciones: OpcionesPlan = {}) {
    const plan = await this.planear(buffer, opciones);
    return { resumen: resumenPlan(plan), plan };
  }

  private async planear(buffer: Buffer, opciones: OpcionesPlan): Promise<Plan> {
    let libro;
    try {
      libro = await parsearLibro(buffer);
    } catch (e) {
      throw new BadRequestException(`No se pudo leer el Excel: ${(e as Error).message}`);
    }
    // Los ajustes conocidos de este Excel van siempre; lo que llegue en la
    // petición los complementa o corrige.
    const ajustes = AJUSTES_TRABAJO_2026;
    const combinadas: OpcionesPlan = {
      alias: { ...ajustes.alias, ...opciones.alias },
      fechas: { ...ajustes.fechas, ...opciones.fechas },
      desgloseManual: { ...ajustes.desgloseManual, ...opciones.desgloseManual },
      montos: { ...ajustes.montos, ...opciones.montos },
      vencimientos: { ...ajustes.vencimientos, ...opciones.vencimientos },
      extras: { ...ajustes.extras, ...opciones.extras },
    };
    return construirPlan(libro, await this.foto(), combinadas);
  }

  async aplicar(buffer: Buffer, usuarioId: string, opciones: OpcionesPlan = {}): Promise<ResumenAplicacion> {
    const plan = await this.planear(buffer, opciones);
    const nuevas = plan.facturas.filter((f) => !f.yaImportada);

    const resumen = await this.dataSource.transaction(async (manager) => {
      const clienteRepo = manager.getRepository(Cliente);
      const facturaRepo = manager.getRepository(Factura);

      // Clientes: crear los que no existen (sin correo ni contraseña: no
      // pueden iniciar sesión en la tienda). Solo los que se necesitan o
      // vienen de la hoja de clientes.
      const idPorClave = new Map<string, string>();
      let clientesCreados = 0;
      const usados = new Set(nuevas.map((f) => f.clienteClave));
      for (const c of plan.clientes) {
        if (c.existenteId) {
          idPorClave.set(c.clave, c.existenteId);
          continue;
        }
        if (c.origen !== 'hoja' && !usados.has(c.clave)) continue;
        const guardado = await clienteRepo.save(
          clienteRepo.create({
            nombre: c.nombre,
            email: null,
            passwordHash: null,
            telefono: c.telefono,
            ubicacion: c.ubicacion,
            tipoCliente: c.tipo === 'mayorista' ? TipoCliente.MAYORISTA : TipoCliente.DETALLE,
            activo: true,
          }),
        );
        idPorClave.set(c.clave, guardado.id);
        clientesCreados += 1;
      }

      // Facturas, de la más antigua a la más reciente: así el consecutivo
      // sigue el orden de las fechas.
      let total = 0;
      for (const f of nuevas) {
        const clienteId = idPorClave.get(f.clienteClave);
        if (!clienteId) throw new Error(`Sin cliente para «${f.clienteNombre}».`);
        const guardada = await facturaRepo.save(
          facturaRepo.create({
            cliente: { id: clienteId } as Cliente,
            fechaEmision: f.fecha as unknown as Date,
            tipoVenta: f.tipo === 'mayor' ? TipoVenta.MAYOREO : TipoVenta.DETALLE,
            condicionPago: f.estado === 'por_cobrar' ? CondicionPago.CREDITO : CondicionPago.CONTADO,
            diasCredito: f.fechaVencimiento ? diasEntre(f.fecha, f.fechaVencimiento) : null,
            fechaVencimiento: (f.fechaVencimiento ?? null) as unknown as Date | null,
            total: f.total.toString(),
            descuento: f.descuento.toString(),
            estadoCobro: f.estado === 'por_cobrar' ? EstadoCobroFactura.POR_COBRAR : EstadoCobroFactura.COBRADA,
            historica: true,
            origenClave: f.origenClave,
            nota: [f.nota, f.desglose ? `Desglose del Excel: ${f.desglose}` : null].filter(Boolean).join(' · ') || null,
            creadoPor: { id: usuarioId } as Usuario,
            lineas: f.lineas.map((l) =>
              manager.getRepository(FacturaLinea).create({
                item: l.itemId ? ({ id: l.itemId } as InventarioItem) : null,
                descripcion: l.descripcion,
                cantidad: l.cantidad,
                precioUnitario: l.precioUnitario.toString(),
                subtotal: l.subtotal.toString(),
                esAjuste: l.esAjuste,
              }),
            ),
          }),
        );
        const numero = numeroFactura(guardada.numeroConsecutivo);
        await this.contabilidad.registrarVentaFactura(manager, {
          facturaId: guardada.id,
          numero,
          total: f.total,
          costosPorCuenta: new Map(),
          fecha: mediodiaCostaRica(f.fecha),
        });
        // Lo ya cobrado: una venta cobrada entra completa a bancos; en una por
        // cobrar solo entra lo abonado.
        const cobros =
          f.estado === 'cobrada'
            ? [{ monto: f.total, fecha: f.fecha, ref: 'Cobro histórico (método no indicado)' }]
            : f.abonos.map((a) => ({ monto: a.monto, fecha: a.fecha, ref: 'Abono previo sin recibo (confirmó el administrador)' }));
        for (const c of cobros) {
          const pagoRepo = manager.getRepository(Pago);
          const pago = await pagoRepo.save(
            pagoRepo.create({
              factura: guardada,
              monto: c.monto.toString(),
              fecha: c.fecha as unknown as Date,
              metodo: MetodoPago.EFECTIVO,
              referencia: c.ref,
              creadoPor: { id: usuarioId } as Usuario,
            }),
          );
          await this.contabilidad.registrarPagoCobro(manager, {
            pagoId: pago.id,
            numeroFactura: numero,
            monto: c.monto,
            fecha: mediodiaCostaRica(c.fecha),
          });
        }
        total += f.total;
      }

      return {
        clientesCreados,
        clientesYaExistian: plan.clientes.filter((c) => c.existenteId).length,
        facturasCreadas: nuevas.length,
        facturasYaImportadas: plan.facturas.length - nuevas.length,
        facturasOmitidas: plan.omitidas.length,
        total,
      };
    });

    await this.actividad.registrar({
      usuarioId,
      area: 'facturacion',
      accion: 'importacion_ventas_historicas',
      entidadTipo: 'importacion',
      descripcion: `Importó ventas históricas desde Excel: ${resumen.facturasCreadas} facturas (${colonesExacto(resumen.total)}) y ${resumen.clientesCreados} clientes nuevos; ${resumen.facturasYaImportadas} ya estaban cargadas y ${resumen.facturasOmitidas} se omitieron. Se asentaron en el mayor (ventas y bancos / cuentas por cobrar); no se tocó el inventario.`,
    });
    return resumen;
  }

  // Ranking de productos más vendidos. El monto es neto: reparte el
  // descuento de cada factura entre sus líneas. Las líneas de «sin
  // desglose» / diferencia no cuentan como producto.
  async masVendidos(filtros: { desde?: string; hasta?: string; alcance?: 'historicas' | 'todas'; limite?: number }) {
    const limite = Math.min(Math.max(filtros.limite ?? 50, 1), 500);
    const f = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
    const filas = (await this.dataSource.query(
      `
      WITH lineas AS (
        SELECT fl.item_id, fl.descripcion, fl.cantidad, f.id AS factura_id,
               fl.subtotal * CASE WHEN s.suma > 0 THEN f.total / s.suma ELSE 1 END AS neto
        FROM factura_lineas fl
        JOIN facturas f ON f.id = fl.factura_id
        JOIN LATERAL (SELECT SUM(subtotal) AS suma FROM factura_lineas WHERE factura_id = f.id) s ON true
        WHERE NOT fl.es_ajuste AND f."estadoCobro" <> 'anulada'
          AND ($3 = 'todas' OR f.historica)
          AND ($1::date IS NULL OR f.fecha_emision >= $1::date)
          AND ($2::date IS NULL OR f.fecha_emision <= $2::date)
      )
      SELECT COALESCE(i.nombre, MAX(l.descripcion)) AS producto,
             l.item_id AS "itemId",
             i.codigo,
             SUM(l.cantidad)::int AS unidades,
             ROUND(SUM(l.neto))::bigint AS monto,
             COUNT(DISTINCT l.factura_id)::int AS facturas
      FROM lineas l LEFT JOIN inventario_items i ON i.id = l.item_id
      GROUP BY COALESCE(l.item_id::text, lower(btrim(l.descripcion))), l.item_id, i.nombre, i.codigo
      `,
      [f(filtros.desde), f(filtros.hasta), filtros.alcance === 'todas' ? 'todas' : 'historicas'],
    )) as { producto: string; itemId: string | null; codigo: string | null; unidades: number; monto: string; facturas: number }[];

    const productos = filas.map((x) => ({ ...x, monto: Number(x.monto) }));
    const rango = (clave: 'unidades' | 'monto') => {
      const orden = [...productos].sort((a, b) => b[clave] - a[clave] || b.unidades - a.unidades);
      return new Map(orden.map((p, i) => [p, i + 1] as const));
    };
    const porCantidad = rango('unidades');
    const porMonto = rango('monto');
    const lista = productos
      .map((p) => ({ ...p, rangoCantidad: porCantidad.get(p)!, rangoMonto: porMonto.get(p)! }))
      .sort((a, b) => a.rangoCantidad - b.rangoCantidad)
      .slice(0, limite);

    const [tot] = (await this.dataSource.query(
      `SELECT count(*)::int AS facturas, COALESCE(SUM(total),0) AS total, min(fecha_emision)::text AS desde, max(fecha_emision)::text AS hasta
       FROM facturas WHERE historica AND "estadoCobro" <> 'anulada'`,
    )) as { facturas: number; total: string; desde: string | null; hasta: string | null }[];
    return {
      historicas: { facturas: tot.facturas, total: Number(tot.total), desde: tot.desde, hasta: tot.hasta },
      productos: lista,
    };
  }
}

export { claveCliente };
