import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { FacturasService } from '../facturacion/facturas.service.js';
import { ContabilidadService } from '../contabilidad/contabilidad.service.js';
import { fechaHoyCostaRica, sumarDias } from '../common/util/fecha.js';
import { redondear } from '../common/util/numero.js';

const ZONA = 'America/Costa_Rica';

// Los totales de dinero (ventas, costo, utilidad) se leen del libro mayor:
// es la única fuente de verdad contable. Lo que solo existe en el detalle
// de la factura —qué producto, qué cliente— se toma de las líneas de las
// facturas no anuladas.
@Injectable()
export class InformesService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly facturasService: FacturasService,
    private readonly contabilidadService: ContabilidadService,
  ) {}

  // Ventas, costo y utilidad bruta por mes (últimos `meses`, incluyendo el actual).
  async ventasMensuales(meses = 12) {
    const filas = (await this.dataSource.query(
      `
      SELECT to_char(date_trunc('month', a.fecha AT TIME ZONE '${ZONA}'), 'YYYY-MM') AS periodo,
             COALESCE(SUM(l.haber - l.debe) FILTER (WHERE c.codigo = '4000'), 0) AS ventas,
             COALESCE(SUM(l.debe - l.haber) FILTER (WHERE c.codigo = '5100'), 0) AS costo
      FROM lineas_asiento l
      JOIN asientos_contables a ON a.id = l.asiento_id
      JOIN cuentas_contables c ON c.id = l.cuenta_id
      WHERE c.codigo IN ('4000', '5100')
        AND (a.fecha AT TIME ZONE '${ZONA}') >= date_trunc('month', now() AT TIME ZONE '${ZONA}') - ($1::int - 1) * interval '1 month'
      GROUP BY 1
      `,
      [meses],
    )) as { periodo: string; ventas: string; costo: string }[];
    const cuentaFacturas = (await this.dataSource.query(
      `
      SELECT to_char(date_trunc('month', fecha_emision), 'YYYY-MM') AS periodo, COUNT(*)::int AS n
      FROM facturas WHERE "estadoCobro" <> 'anulada' GROUP BY 1
      `,
    )) as { periodo: string; n: number }[];

    const porPeriodo = new Map(filas.map((f) => [f.periodo, f]));
    const nFacturas = new Map(cuentaFacturas.map((f) => [f.periodo, f.n]));

    // Rellena los meses sin ventas con ceros, del más viejo al actual.
    const [anio, mes] = fechaHoyCostaRica().split('-').map(Number);
    const resultado: {
      periodo: string;
      ventas: number;
      costo: number;
      utilidad: number;
      facturas: number;
    }[] = [];
    for (let i = meses - 1; i >= 0; i--) {
      const d = new Date(Date.UTC(anio, mes - 1 - i, 1));
      const periodo = d.toISOString().slice(0, 7);
      const f = porPeriodo.get(periodo);
      const ventas = redondear(Number(f?.ventas ?? 0));
      const costo = redondear(Number(f?.costo ?? 0));
      resultado.push({
        periodo,
        ventas,
        costo,
        utilidad: redondear(ventas - costo),
        facturas: nFacturas.get(periodo) ?? 0,
      });
    }
    return resultado;
  }

  // Ventas por semana (lunes a domingo), últimas `semanas`.
  async ventasSemanales(semanas = 12) {
    const filas = (await this.dataSource.query(
      `
      SELECT to_char(date_trunc('week', a.fecha AT TIME ZONE '${ZONA}'), 'YYYY-MM-DD') AS periodo,
             COALESCE(SUM(l.haber - l.debe), 0) AS ventas
      FROM lineas_asiento l
      JOIN asientos_contables a ON a.id = l.asiento_id
      JOIN cuentas_contables c ON c.id = l.cuenta_id
      WHERE c.codigo = '4000'
        AND (a.fecha AT TIME ZONE '${ZONA}') >= date_trunc('week', now() AT TIME ZONE '${ZONA}') - ($1::int - 1) * interval '1 week'
      GROUP BY 1
      `,
      [semanas],
    )) as { periodo: string; ventas: string }[];
    const porPeriodo = new Map(filas.map((f) => [f.periodo, Number(f.ventas)]));

    // Lunes de la semana actual en Costa Rica.
    const hoy = fechaHoyCostaRica();
    const diaSemana = new Date(`${hoy}T00:00:00Z`).getUTCDay(); // 0 = domingo
    const lunesActual = sumarDias(hoy, -((diaSemana + 6) % 7));

    const resultado: { periodo: string; ventas: number }[] = [];
    for (let i = semanas - 1; i >= 0; i--) {
      const periodo = sumarDias(lunesActual, -7 * i);
      resultado.push({ periodo, ventas: redondear(porPeriodo.get(periodo) ?? 0) });
    }
    return resultado;
  }

  private rango(desde?: string, hasta?: string) {
    const fin = hasta && /^\d{4}-\d{2}-\d{2}$/.test(hasta) ? hasta : fechaHoyCostaRica();
    const ini = desde && /^\d{4}-\d{2}-\d{2}$/.test(desde) ? desde : sumarDias(fin, -29);
    return { desde: ini, hasta: fin };
  }

  // Productos más vendidos en el período (por unidades vendidas), incluyendo las
// ventas históricas importadas (el ranking histórico completo está en
// /ventas-historicas/mas-vendidos).
  async productosMasVendidos(desde?: string, hasta?: string, limite = 10) {
    const r = this.rango(desde, hasta);
    const filas = (await this.dataSource.query(
      `
      SELECT MAX(fl.descripcion) AS producto,
             SUM(fl.cantidad - fl.cantidad_devuelta)::int AS unidades,
             SUM(fl.subtotal * (fl.cantidad - fl.cantidad_devuelta) / NULLIF(fl.cantidad, 0)) AS total
      FROM factura_lineas fl
      JOIN facturas f ON f.id = fl.factura_id
      WHERE f."estadoCobro" <> 'anulada' AND NOT fl.es_ajuste AND f.fecha_emision BETWEEN $1 AND $2
      GROUP BY COALESCE(fl.item_id::text, fl.descripcion)
      ORDER BY unidades DESC, total DESC
      LIMIT $3
      `,
      [r.desde, r.hasta, limite],
    )) as { producto: string; unidades: number; total: string }[];
    return {
      ...r,
      productos: filas.map((f) => ({
        producto: f.producto,
        unidades: f.unidades,
        total: redondear(Number(f.total)),
      })),
    };
  }

  async mejoresClientes(desde?: string, hasta?: string, limite = 10) {
    const r = this.rango(desde, hasta);
    const filas = (await this.dataSource.query(
      `
      SELECT c.nombre AS cliente, COUNT(*)::int AS facturas, SUM(f.total - f.devuelto) AS total
      FROM facturas f JOIN clientes c ON c.id = f.cliente_id
      WHERE f."estadoCobro" <> 'anulada' AND f.fecha_emision BETWEEN $1 AND $2
      GROUP BY c.id, c.nombre
      ORDER BY total DESC
      LIMIT $3
      `,
      [r.desde, r.hasta, limite],
    )) as { cliente: string; facturas: number; total: string }[];
    return {
      ...r,
      clientes: filas.map((f) => ({
        cliente: f.cliente,
        facturas: f.facturas,
        total: redondear(Number(f.total)),
      })),
    };
  }

  // Cobros del período por método de pago.
  async cobrosPorMetodo(desde?: string, hasta?: string) {
    const r = this.rango(desde, hasta);
    const filas = (await this.dataSource.query(
      `
      SELECT metodo, COUNT(*)::int AS pagos, SUM(monto) AS total
      FROM pagos WHERE NOT anulado AND fecha BETWEEN $1 AND $2
      GROUP BY metodo ORDER BY total DESC
      `,
      [r.desde, r.hasta],
    )) as { metodo: string; pagos: number; total: string }[];
    return {
      ...r,
      metodos: filas.map((f) => ({
        metodo: f.metodo,
        pagos: f.pagos,
        total: redondear(Number(f.total)),
      })),
    };
  }

  // Antigüedad de saldos: cuánto se debe y hace cuánto venció. La suma
  // se contrasta contra el saldo de Cuentas por cobrar (1200) del mayor.
  async antiguedadCuentasPorCobrar() {
    const pendientes = await this.facturasService.listarPendientes();
    const tramos = [
      { clave: 'al_dia', etiqueta: 'Al día (sin vencer)', monto: 0, facturas: 0 },
      { clave: '1_30', etiqueta: 'Vencido 1–30 días', monto: 0, facturas: 0 },
      { clave: '31_60', etiqueta: 'Vencido 31–60 días', monto: 0, facturas: 0 },
      { clave: '61_90', etiqueta: 'Vencido 61–90 días', monto: 0, facturas: 0 },
      { clave: 'mas_90', etiqueta: 'Vencido más de 90 días', monto: 0, facturas: 0 },
    ];
    for (const f of pendientes) {
      const vencidoDias = f.diasParaVencer !== null && f.diasParaVencer < 0 ? -f.diasParaVencer : 0;
      const t =
        vencidoDias === 0 ? tramos[0]
        : vencidoDias <= 30 ? tramos[1]
        : vencidoDias <= 60 ? tramos[2]
        : vencidoDias <= 90 ? tramos[3]
        : tramos[4];
      t.monto = redondear(t.monto + f.saldo);
      t.facturas += 1;
    }
    const totalFacturas = redondear(tramos.reduce((s, t) => s + t.monto, 0));
    const { porCobrar } = await this.contabilidadService.resumenVentas();
    return {
      tramos,
      total: totalFacturas,
      saldoMayor: redondear(porCobrar),
      cuadra: Math.abs(totalFacturas - porCobrar) < 0.01,
    };
  }

  // ---------------- Informe de ventas (mayoreo vs. detalle) ----------------

  // Todo sale de las facturas NO anuladas; el total se contrasta contra la
  // cuenta Ventas (4000) del libro mayor para el mismo período. El costo de
  // ventas de cada factura es el que quedó asentado en el mayor.
  async informeVentas(desde?: string, hasta?: string, agrupar: 'dia' | 'semana' | 'mes' = 'dia') {
    const r = this.rango(desde, hasta);
    const unidad = { dia: 'day', semana: 'week', mes: 'month' }[agrupar] ?? 'day';
    const q = <T>(sql: string, p: unknown[] = [r.desde, r.hasta]) => this.dataSource.query(sql, p) as Promise<T[]>;
    const COSTO = `LEFT JOIN LATERAL (
        SELECT SUM(l.debe) AS costo FROM asientos_contables a
        JOIN lineas_asiento l ON l.asiento_id = a.id
        JOIN cuentas_contables cc ON cc.id = l.cuenta_id
        WHERE a.origen_tipo = 'factura_costo' AND a.origen_id = f.id AND cc.codigo = '5100') c ON true`;
    const FILTRO = `f."estadoCobro" <> 'anulada' AND f.fecha_emision BETWEEN $1 AND $2`;

    const NC_LINEAS = `SELECT n.fecha, f.tipo_venta AS tipo, f.condicion_pago AS condicion, f.cliente_id, cl.nombre AS cliente,
          fl.item_id, fl.descripcion, ncl.cantidad, ncl.subtotal
        FROM nota_credito_lineas ncl
        JOIN notas_credito n ON n.id = ncl.nota_credito_id
        JOIN facturas f ON f.id = n.factura_id
        JOIN clientes cl ON cl.id = f.cliente_id
        JOIN factura_lineas fl ON fl.id = ncl.factura_linea_id
        WHERE f."estadoCobro" <> 'anulada' AND n.fecha BETWEEN $1 AND $2`;

    const [histFila, porTipoFilas, unidadesFilas, condicionFilas, cobroFila, serieFilas, productosFilas, clientesFilas, facturasFilas, mayorFila, ncFilas, ncCostoFilas, descuentoFila, bonificacionFila] =
      await Promise.all([
        // Ventas históricas del período: no tienen costo ni asiento en el mayor.
        q<{ tipo: string; facturas: number; ventas: string }>(
          `SELECT f.tipo_venta AS tipo, count(*)::int AS facturas, COALESCE(SUM(f.total),0) AS ventas FROM facturas f WHERE ${FILTRO} AND f.historica GROUP BY f.tipo_venta`,
        ),
        q<{ tipo: string; facturas: number; ventas: string; costo: string }>(
          `SELECT f.tipo_venta AS tipo, count(*)::int AS facturas, COALESCE(SUM(f.total),0) AS ventas, COALESCE(SUM(c.costo),0) AS costo
           FROM facturas f ${COSTO} WHERE ${FILTRO} GROUP BY f.tipo_venta`,
        ),
        q<{ tipo: string; unidades: number }>(
          `SELECT f.tipo_venta AS tipo, COALESCE(SUM(fl.cantidad),0)::int AS unidades
           FROM factura_lineas fl JOIN facturas f ON f.id = fl.factura_id WHERE ${FILTRO} AND NOT fl.es_ajuste GROUP BY f.tipo_venta`,
        ),
        q<{ condicion: string; facturas: number; ventas: string }>(
          `SELECT f.condicion_pago AS condicion, count(*)::int AS facturas, COALESCE(SUM(f.total),0) AS ventas
           FROM facturas f WHERE ${FILTRO} GROUP BY f.condicion_pago`,
        ),
        q<{ cobrado: string; total: string }>(
          `SELECT COALESCE(SUM(p.cobrado),0) AS cobrado, COALESCE(SUM(f.total - f.devuelto),0) AS total
           FROM facturas f
           LEFT JOIN LATERAL (SELECT SUM(monto) AS cobrado FROM pagos WHERE factura_id = f.id AND NOT anulado) p ON true
           WHERE ${FILTRO}`,
        ),
        q<{ periodo: string; tipo: string; ventas: string }>(
          `SELECT to_char(date_trunc('${unidad}', f.fecha_emision), 'YYYY-MM-DD') AS periodo, f.tipo_venta AS tipo, SUM(f.total) AS ventas
           FROM facturas f WHERE ${FILTRO} GROUP BY 1, 2`,
        ),
        q<{ producto: string; tipo: string; unidades: number; ventas: string }>(
          `SELECT MAX(fl.descripcion) AS producto, f.tipo_venta AS tipo, SUM(fl.cantidad)::int AS unidades,
                  SUM(fl.subtotal * CASE WHEN s.suma > 0 THEN f.total / s.suma ELSE 1 END) AS ventas
           FROM factura_lineas fl JOIN facturas f ON f.id = fl.factura_id
           JOIN LATERAL (SELECT SUM(subtotal) AS suma FROM factura_lineas WHERE factura_id = f.id) s ON true
           WHERE ${FILTRO} AND NOT fl.es_ajuste
           GROUP BY COALESCE(fl.item_id::text, fl.descripcion), f.tipo_venta`,
        ),
        q<{ cliente: string; tipo: string; facturas: number; ventas: string }>(
          `SELECT cl.nombre AS cliente, f.tipo_venta AS tipo, count(*)::int AS facturas, SUM(f.total) AS ventas
           FROM facturas f JOIN clientes cl ON cl.id = f.cliente_id WHERE ${FILTRO}
           GROUP BY cl.id, cl.nombre, f.tipo_venta ORDER BY ventas DESC LIMIT 25`,
        ),
        q<Record<string, unknown>>(
          `SELECT f."numeroConsecutivo" AS numero, f.fecha_emision AS fecha, cl.nombre AS cliente, f.tipo_venta AS tipo,
                  f.condicion_pago AS condicion, f.total, f.devuelto, f."estadoCobro" AS estado
           FROM facturas f JOIN clientes cl ON cl.id = f.cliente_id WHERE ${FILTRO}
           ORDER BY f.fecha_emision DESC, f."numeroConsecutivo" DESC LIMIT 501`,
        ),
        q<{ ventas: string }>(
          `SELECT COALESCE(SUM(l.haber - l.debe),0) AS ventas
           FROM lineas_asiento l JOIN asientos_contables a ON a.id = l.asiento_id JOIN cuentas_contables c ON c.id = l.cuenta_id
           WHERE c.codigo = '4000' AND ((a.fecha AT TIME ZONE '${ZONA}')::date) BETWEEN $1 AND $2`,
        ),
        q<{ fecha: string; tipo: string; condicion: string; cliente_id: string; cliente: string; item_id: string | null; descripcion: string; cantidad: number; subtotal: string }>(
          NC_LINEAS,
        ),
        q<{ tipo: string; costo: string }>(
          `SELECT f.tipo_venta AS tipo, COALESCE(SUM(l.haber - l.debe),0) AS costo
           FROM asientos_contables a JOIN lineas_asiento l ON l.asiento_id = a.id
           JOIN cuentas_contables cc ON cc.id = l.cuenta_id
           JOIN notas_credito n ON n.id = a.origen_id JOIN facturas f ON f.id = n.factura_id
           WHERE a.origen_tipo = 'nota_credito_costo' AND cc.codigo = '5100' AND n.fecha BETWEEN $1 AND $2
           GROUP BY f.tipo_venta`,
        ),
        q<{ monto: string; facturas: number }>(
          `SELECT COALESCE(SUM(f.descuento + COALESCE(d.lineas, 0)), 0) AS monto,
                  count(*) FILTER (WHERE f.descuento + COALESCE(d.lineas, 0) > 0)::int AS facturas
           FROM facturas f
           LEFT JOIN LATERAL (SELECT SUM(descuento) AS lineas FROM factura_lineas WHERE factura_id = f.id) d ON true
           WHERE ${FILTRO}`,
        ),
        // Unidades regaladas por promociones al por mayor y lo que costaron (ya están dentro del costo de ventas).
        q<{ unidades: number; costo: string }>(
          `SELECT COALESCE(SUM(fl.cantidad - fl.cantidad_devuelta), 0)::int AS unidades,
                  COALESCE(SUM(fl.costo_bonificacion * (fl.cantidad - fl.cantidad_devuelta) / NULLIF(fl.cantidad, 0)), 0) AS costo
           FROM factura_lineas fl JOIN facturas f ON f.id = fl.factura_id
           WHERE ${FILTRO} AND fl.es_bonificacion`,
        ),
      ]);

    // Devoluciones (notas de crédito) del período: restan en la fecha de la nota,
    // igual que el mayor, para que el cuadre con Ventas (4000) se mantenga.
    const devolucionTipo = { detalle: 0, mayoreo: 0 };
    const devolucionCosto = { detalle: 0, mayoreo: 0 };
    const devolucionUnidades = { detalle: 0, mayoreo: 0 };
    for (const n of ncFilas) {
      const t = n.tipo as 'detalle' | 'mayoreo';
      devolucionTipo[t] += Number(n.subtotal);
      devolucionUnidades[t] += n.cantidad;
    }
    for (const c of ncCostoFilas) devolucionCosto[c.tipo as 'detalle' | 'mayoreo'] += Number(c.costo);

    const tipos = ['detalle', 'mayoreo'] as const;
    const base = () => ({ facturas: 0, ventas: 0, costo: 0, utilidad: 0, margen: 0, unidades: 0, ticket: 0, porcentaje: 0 });
    const porTipo = { detalle: base(), mayoreo: base() };
    for (const f of porTipoFilas) {
      const t = porTipo[f.tipo as 'detalle' | 'mayoreo'];
      t.facturas = f.facturas;
      t.ventas = redondear(Number(f.ventas));
      t.costo = redondear(Number(f.costo));
    }
    for (const u of unidadesFilas) porTipo[u.tipo as 'detalle' | 'mayoreo'].unidades = u.unidades;
    for (const t of ['detalle', 'mayoreo'] as const) {
      porTipo[t].ventas = redondear(porTipo[t].ventas - devolucionTipo[t]);
      porTipo[t].costo = redondear(porTipo[t].costo - devolucionCosto[t]);
      porTipo[t].unidades -= devolucionUnidades[t];
    }
    const total = redondear(porTipo.detalle.ventas + porTipo.mayoreo.ventas);
    const costoTotal = redondear(porTipo.detalle.costo + porTipo.mayoreo.costo);
    // La utilidad solo cuenta ventas con costo conocido (las del sistema).
    const histPorTipo = new Map(histFila.map((h) => [h.tipo, redondear(Number(h.ventas))]));
    const histVentas = redondear([...histPorTipo.values()].reduce((a, b) => a + b, 0));
    const histFacturas = histFila.reduce((a, h) => a + h.facturas, 0);
    const ventasConCosto = redondear(total - histVentas);
    const facturasTotal = porTipo.detalle.facturas + porTipo.mayoreo.facturas;
    for (const t of tipos) {
      const x = porTipo[t];
      const conCosto = redondear(x.ventas - (histPorTipo.get(t) ?? 0));
      x.utilidad = redondear(conCosto - x.costo);
      x.margen = conCosto > 0 ? Math.round((x.utilidad / conCosto) * 1000) / 10 : 0;
      x.ticket = x.facturas > 0 ? redondear(x.ventas / x.facturas) : 0;
      x.porcentaje = total > 0 ? Math.round((x.ventas / total) * 1000) / 10 : 0;
    }

    // Serie completa (con ceros en los períodos sin ventas), de desde a hasta.
    const mapa = new Map<string, { detalle: number; mayoreo: number }>();
    for (const s of serieFilas) {
      const e = mapa.get(s.periodo) ?? { detalle: 0, mayoreo: 0 };
      e[s.tipo as 'detalle' | 'mayoreo'] = redondear(Number(s.ventas));
      mapa.set(s.periodo, e);
    }
    const periodoDe = (fecha: string | Date) => {
      const f = typeof fecha === 'string' ? fecha.slice(0, 10) : fecha.toISOString().slice(0, 10);
      const d = new Date(`${f}T00:00:00Z`);
      if (agrupar === 'mes') d.setUTCDate(1);
      if (agrupar === 'semana') d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
      return d.toISOString().slice(0, 10);
    };
    for (const n of ncFilas) {
      const clave = periodoDe(n.fecha);
      const e = mapa.get(clave) ?? { detalle: 0, mayoreo: 0 };
      e[n.tipo as 'detalle' | 'mayoreo'] = redondear(e[n.tipo as 'detalle' | 'mayoreo'] - Number(n.subtotal));
      mapa.set(clave, e);
    }
    const serie: { periodo: string; detalle: number; mayoreo: number }[] = [];
    const inicio = (f: string) => {
      const d = new Date(`${f}T00:00:00Z`);
      if (agrupar === 'mes') d.setUTCDate(1);
      if (agrupar === 'semana') d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
      return d;
    };
    for (let d = inicio(r.desde), n = 0; d.toISOString().slice(0, 10) <= r.hasta && n < 800; n++) {
      const clave = d.toISOString().slice(0, 10);
      serie.push({ periodo: clave, ...(mapa.get(clave) ?? { detalle: 0, mayoreo: 0 }) });
      if (agrupar === 'mes') d.setUTCMonth(d.getUTCMonth() + 1);
      else d.setUTCDate(d.getUTCDate() + (agrupar === 'semana' ? 7 : 1));
    }

    // Productos: una fila por producto con sus dos columnas (detalle / mayoreo).
    const prod = new Map<string, { producto: string; unidadesDetalle: number; unidadesMayoreo: number; ventasDetalle: number; ventasMayoreo: number }>();
    for (const p of productosFilas) {
      const e = prod.get(p.producto) ?? { producto: p.producto, unidadesDetalle: 0, unidadesMayoreo: 0, ventasDetalle: 0, ventasMayoreo: 0 };
      if (p.tipo === 'mayoreo') {
        e.unidadesMayoreo += p.unidades;
        e.ventasMayoreo += redondear(Number(p.ventas));
      } else {
        e.unidadesDetalle += p.unidades;
        e.ventasDetalle += redondear(Number(p.ventas));
      }
      prod.set(p.producto, e);
    }
    for (const n of ncFilas) {
      const e = prod.get(n.descripcion);
      if (!e) continue;
      if (n.tipo === 'mayoreo') {
        e.unidadesMayoreo -= n.cantidad;
        e.ventasMayoreo -= Number(n.subtotal);
      } else {
        e.unidadesDetalle -= n.cantidad;
        e.ventasDetalle -= Number(n.subtotal);
      }
    }
    const productos = [...prod.values()]
      .map((p) => ({ ...p, ventas: redondear(p.ventasDetalle + p.ventasMayoreo), unidades: p.unidadesDetalle + p.unidadesMayoreo }))
      .sort((a, b) => b.ventas - a.ventas)
      .slice(0, 25);

    const cobro = cobroFila[0];
    const ventasMayor = redondear(Number(mayorFila[0].ventas));
    return {
      ...r,
      agrupar,
      resumen: {
        ventas: total,
        facturas: facturasTotal,
        ticketPromedio: facturasTotal > 0 ? redondear(total / facturasTotal) : 0,
        costo: costoTotal,
        utilidad: redondear(ventasConCosto - costoTotal),
        margen: ventasConCosto > 0 ? Math.round(((ventasConCosto - costoTotal) / ventasConCosto) * 1000) / 10 : 0,
        historicas: { facturas: histFacturas, ventas: histVentas },
        descuentos: { monto: redondear(Number(descuentoFila[0].monto)), facturas: descuentoFila[0].facturas },
        devoluciones: redondear(devolucionTipo.detalle + devolucionTipo.mayoreo),
        bonificaciones: { unidades: bonificacionFila[0].unidades, costo: redondear(Number(bonificacionFila[0].costo)) },
        cobrado: redondear(Number(cobro.cobrado)),
        porCobrar: redondear(Number(cobro.total) - Number(cobro.cobrado)),
      },
      porTipo,
      porCondicion: condicionFilas.map((c) => ({
        condicion: c.condicion,
        facturas: c.facturas,
        ventas: redondear(Number(c.ventas) - ncFilas.filter((n) => n.condicion === c.condicion).reduce((a, n) => a + Number(n.subtotal), 0)),
      })),
      serie,
      productos,
      clientes: clientesFilas
        .map((c) => ({
          cliente: c.cliente,
          tipo: c.tipo,
          facturas: c.facturas,
          ventas: redondear(Number(c.ventas) - ncFilas.filter((n) => n.cliente === c.cliente && n.tipo === c.tipo).reduce((a, n) => a + Number(n.subtotal), 0)),
        }))
        .sort((a, b) => b.ventas - a.ventas),
      facturas: facturasFilas.slice(0, 500).map((f) => ({ ...f, total: redondear(Number(f.total)), devuelto: redondear(Number(f.devuelto)) })),
      facturasTruncadas: facturasFilas.length > 500,
      cuadre: { ventasMayor, ventasFacturas: total, cuadra: Math.abs(ventasMayor - total) < 0.01 },
    };
  }
}
