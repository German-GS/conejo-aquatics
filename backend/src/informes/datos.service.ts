import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import ExcelJS from 'exceljs';
import { DataSource } from 'typeorm';
import { rangoValido, valorDeCelda, type Columna, type Fila, type RangoFechas } from './datos.util.js';

export interface Conjunto {
  id: string;
  titulo: string;
  descripcion: string;
  usaRango: boolean; // true: se filtra por fechas; false: es una lista actual (clientes, productos)
  columnas: Columna[];
  sql: string; // $1 = desde, $2 = hasta (solo si usaRango)
}

const t = (clave: string, titulo: string): Columna => ({ clave, titulo, tipo: 'texto' });
const n = (clave: string, titulo: string): Columna => ({ clave, titulo, tipo: 'numero' });
const e = (clave: string, titulo: string): Columna => ({ clave, titulo, tipo: 'entero' });
const f = (clave: string, titulo: string): Columna => ({ clave, titulo, tipo: 'fecha' });
const b = (clave: string, titulo: string): Columna => ({ clave, titulo, tipo: 'booleano' });

const ESTADO = `CASE fa."estadoCobro" WHEN 'cobrada' THEN 'Cobrada' WHEN 'por_cobrar' THEN 'Por cobrar' WHEN 'anulada' THEN 'Anulada' ELSE fa."estadoCobro"::text END`;
const TIPO_VENTA = `CASE fa.tipo_venta WHEN 'mayoreo' THEN 'Al por mayor' ELSE 'Al detalle' END`;
const CONDICION = `CASE fa.condicion_pago WHEN 'credito' THEN 'Crédito' ELSE 'Contado' END`;
const CLIENTE = `COALESCE(NULLIF(fa.nombre_cliente, ''), c.nombre)`;
const COBRADO = `(SELECT COALESCE(SUM(p.monto), 0) FROM pagos p WHERE p.factura_id = fa.id AND NOT p.anulado)`;
const METODO = `CASE p.metodo WHEN 'efectivo' THEN 'Efectivo' WHEN 'transferencia' THEN 'Transferencia' WHEN 'sinpe' THEN 'SINPE Móvil' WHEN 'tarjeta' THEN 'Tarjeta' WHEN 'cheque' THEN 'Cheque' ELSE p.metodo::text END`;
const TIPO_CLIENTE = `CASE c."tipoCliente" WHEN 'mayorista' THEN 'Mayorista' WHEN 'anonimo' THEN 'Mostrador' ELSE 'Detalle' END`;

// Las tablas que se pueden ver y descargar. Cada una es una consulta plana: una fila por registro, sin totales ni
// títulos mezclados, para que Power BI las reconozca como tablas y se puedan relacionar (por número de factura,
// cliente_id o codigo del producto).
export const CONJUNTOS: Conjunto[] = [
  {
    id: 'facturas',
    titulo: 'Facturas',
    descripcion: 'Una fila por factura: fecha, cliente, tipo de venta, condición, descuento, total, cobrado y saldo.',
    usaRango: true,
    columnas: [
      e('numero_factura', 'Factura'), f('fecha', 'Fecha'), e('anio', 'Año'), e('mes', 'Mes'), t('cliente_id', 'Id cliente'), t('cliente', 'Cliente'),
      t('tipo_cliente', 'Tipo de cliente'), t('tipo_venta', 'Tipo de venta'), t('condicion_pago', 'Condición'), e('dias_credito', 'Días de crédito'),
      f('fecha_vencimiento', 'Vence'), n('subtotal', 'Subtotal'), n('descuento', 'Descuento'), n('total', 'Total'), n('devuelto', 'Devuelto'),
      n('cobrado', 'Cobrado'), n('saldo', 'Saldo'), t('estado', 'Estado'), b('anulada', 'Anulada'), b('historica', 'Histórica'),
    ],
    sql: `
      SELECT fa."numeroConsecutivo" AS numero_factura, fa.fecha_emision AS fecha,
             EXTRACT(YEAR FROM fa.fecha_emision)::int AS anio, EXTRACT(MONTH FROM fa.fecha_emision)::int AS mes,
             c.id::text AS cliente_id, ${CLIENTE} AS cliente, ${TIPO_CLIENTE} AS tipo_cliente,
             ${TIPO_VENTA} AS tipo_venta, ${CONDICION} AS condicion_pago, fa.dias_credito, fa.fecha_vencimiento,
             fa.total + fa.descuento AS subtotal, fa.descuento, fa.total, fa.devuelto,
             ${COBRADO} AS cobrado,
             CASE WHEN fa."estadoCobro" = 'anulada' THEN 0 ELSE fa.total - ${COBRADO} END AS saldo,
             ${ESTADO} AS estado, (fa."estadoCobro" = 'anulada') AS anulada, fa.historica
        FROM facturas fa JOIN clientes c ON c.id = fa.cliente_id
       WHERE fa.fecha_emision BETWEEN $1 AND $2
       ORDER BY fa.fecha_emision DESC, fa."numeroConsecutivo" DESC`,
  },
  {
    id: 'lineas',
    titulo: 'Productos vendidos (líneas de factura)',
    descripcion: 'Una fila por producto de cada factura: qué se vendió, cuánto, a qué precio y a quién. Es la tabla para analizar productos.',
    usaRango: true,
    columnas: [
      e('numero_factura', 'Factura'), f('fecha', 'Fecha'), e('anio', 'Año'), e('mes', 'Mes'), t('cliente', 'Cliente'), t('tipo_venta', 'Tipo de venta'),
      t('codigo_producto', 'Código'), t('producto', 'Producto'), t('categoria', 'Categoría'), e('cantidad', 'Cantidad'), n('precio_unitario', 'Precio unitario'),
      n('descuento_linea', 'Descuento de la línea'), n('subtotal_linea', 'Subtotal'), e('cantidad_devuelta', 'Devuelta'), b('es_ajuste', 'Es ajuste'),
      t('estado', 'Estado'), b('anulada', 'Anulada'),
    ],
    sql: `
      SELECT fa."numeroConsecutivo" AS numero_factura, fa.fecha_emision AS fecha,
             EXTRACT(YEAR FROM fa.fecha_emision)::int AS anio, EXTRACT(MONTH FROM fa.fecha_emision)::int AS mes,
             ${CLIENTE} AS cliente, ${TIPO_VENTA} AS tipo_venta,
             i.codigo AS codigo_producto, COALESCE(i.nombre, l.descripcion) AS producto, cat.nombre AS categoria,
             l.cantidad, l.precio_unitario, l.descuento AS descuento_linea, l.subtotal AS subtotal_linea, l.cantidad_devuelta, l.es_ajuste,
             ${ESTADO} AS estado, (fa."estadoCobro" = 'anulada') AS anulada
        FROM factura_lineas l
        JOIN facturas fa ON fa.id = l.factura_id
        JOIN clientes c ON c.id = fa.cliente_id
        LEFT JOIN inventario_items i ON i.id = l.item_id
        LEFT JOIN categorias cat ON cat.id = i.categoria_id
       WHERE fa.fecha_emision BETWEEN $1 AND $2
       ORDER BY fa.fecha_emision DESC, fa."numeroConsecutivo" DESC, l.descripcion`,
  },
  {
    id: 'pagos',
    titulo: 'Pagos recibidos',
    descripcion: 'Una fila por pago: fecha, factura, cliente, método y monto (con los anulados marcados).',
    usaRango: true,
    columnas: [f('fecha', 'Fecha'), e('numero_factura', 'Factura'), t('cliente', 'Cliente'), t('metodo', 'Método'), n('monto', 'Monto'), n('recibido', 'Recibido'), t('referencia', 'Referencia'), b('anulado', 'Anulado')],
    sql: `
      SELECT p.fecha, fa."numeroConsecutivo" AS numero_factura, ${CLIENTE} AS cliente, ${METODO} AS metodo, p.monto, p.recibido, p.referencia, p.anulado
        FROM pagos p JOIN facturas fa ON fa.id = p.factura_id JOIN clientes c ON c.id = fa.cliente_id
       WHERE p.fecha BETWEEN $1 AND $2
       ORDER BY p.fecha DESC, fa."numeroConsecutivo" DESC`,
  },
  {
    id: 'cuentas_por_cobrar',
    titulo: 'Cuentas por cobrar',
    descripcion: 'Las facturas a crédito con saldo pendiente hoy, con sus días de atraso y el tramo de antigüedad.',
    usaRango: false,
    columnas: [e('numero_factura', 'Factura'), f('fecha', 'Fecha'), f('fecha_vencimiento', 'Vence'), t('cliente', 'Cliente'), n('total', 'Total'), n('cobrado', 'Cobrado'), n('saldo', 'Saldo'), e('dias_atraso', 'Días de atraso'), t('tramo', 'Tramo')],
    sql: `
      SELECT x.* FROM (
        SELECT fa."numeroConsecutivo" AS numero_factura, fa.fecha_emision AS fecha, fa.fecha_vencimiento, ${CLIENTE} AS cliente, fa.total,
               ${COBRADO} AS cobrado, fa.total - ${COBRADO} AS saldo,
               GREATEST(0, (CURRENT_DATE - COALESCE(fa.fecha_vencimiento, fa.fecha_emision)))::int AS dias_atraso,
               CASE WHEN CURRENT_DATE <= COALESCE(fa.fecha_vencimiento, fa.fecha_emision) THEN 'Al día'
                    WHEN CURRENT_DATE - COALESCE(fa.fecha_vencimiento, fa.fecha_emision) <= 30 THEN '1 a 30 días'
                    WHEN CURRENT_DATE - COALESCE(fa.fecha_vencimiento, fa.fecha_emision) <= 60 THEN '31 a 60 días'
                    ELSE 'Más de 60 días' END AS tramo
          FROM facturas fa JOIN clientes c ON c.id = fa.cliente_id
         WHERE fa."estadoCobro" = 'por_cobrar'
      ) x WHERE x.saldo > 0 ORDER BY x.dias_atraso DESC, x.saldo DESC`,
  },
  {
    id: 'clientes',
    titulo: 'Clientes',
    descripcion: 'Una fila por cliente, con cuántas facturas y cuánto ha comprado en total (sin contar anuladas).',
    usaRango: false,
    columnas: [t('cliente_id', 'Id cliente'), t('cliente', 'Cliente'), t('tipo_cliente', 'Tipo'), t('telefono', 'Teléfono'), t('ubicacion', 'Ubicación'), b('activo', 'Activo'), f('creado', 'Creado'), e('facturas', 'Facturas'), n('ventas_total', 'Ventas totales'), f('ultima_compra', 'Última compra')],
    sql: `
      SELECT c.id::text AS cliente_id, c.nombre AS cliente, ${TIPO_CLIENTE} AS tipo_cliente,
             c.telefono, c.ubicacion, c.activo, c.creado_en AS creado,
             COUNT(fa.id) FILTER (WHERE fa."estadoCobro" <> 'anulada')::int AS facturas,
             COALESCE(SUM(fa.total) FILTER (WHERE fa."estadoCobro" <> 'anulada'), 0) AS ventas_total,
             MAX(fa.fecha_emision) FILTER (WHERE fa."estadoCobro" <> 'anulada') AS ultima_compra
        FROM clientes c LEFT JOIN facturas fa ON fa.cliente_id = c.id
       GROUP BY c.id ORDER BY ventas_total DESC, c.nombre`,
  },
  {
    id: 'productos',
    titulo: 'Productos e inventario',
    descripcion: 'Una fila por producto: precios, costo, existencias y valor del inventario, más lo vendido en toda su historia.',
    usaRango: false,
    columnas: [t('codigo', 'Código'), t('producto', 'Producto'), t('tipo', 'Tipo'), t('categoria', 'Categoría'), t('unidad', 'Unidad'), n('precio_detalle', 'Precio al detalle'), n('precio_mayoreo', 'Precio mayoreo'), n('costo_unitario', 'Costo'), e('stock', 'Existencias'), n('valor_inventario', 'Valor del inventario'), b('destacado', 'Destacado'), e('unidades_vendidas', 'Unidades vendidas'), n('ventas_total', 'Ventas totales')],
    sql: `
      SELECT i.codigo, i.nombre AS producto, i.tipo::text AS tipo, cat.nombre AS categoria, i.unidad_medida::text AS unidad,
             i.precio_detalle, i.precio_mayoreo, i.costo_unitario, i.stock,
             COALESCE(i.costo_unitario, 0) * i.stock AS valor_inventario, i.destacado,
             COALESCE(v.unidades, 0)::int AS unidades_vendidas, COALESCE(v.ventas, 0) AS ventas_total
        FROM inventario_items i
        LEFT JOIN categorias cat ON cat.id = i.categoria_id
        LEFT JOIN (
          SELECT l.item_id, SUM(l.cantidad) AS unidades, SUM(l.subtotal) AS ventas
            FROM factura_lineas l JOIN facturas fa ON fa.id = l.factura_id
           WHERE fa."estadoCobro" <> 'anulada' AND NOT l.es_ajuste GROUP BY l.item_id
        ) v ON v.item_id = i.id
       ORDER BY ventas_total DESC, i.nombre`,
  },
  {
    id: 'movimientos_inventario',
    titulo: 'Movimientos de inventario',
    descripcion: 'Cada entrada y salida de mercancía (compras, ventas, mortalidad, ajustes), con su fecha y cantidad.',
    usaRango: true,
    columnas: [f('fecha', 'Fecha'), t('codigo_producto', 'Código'), t('producto', 'Producto'), t('tipo_movimiento', 'Tipo'), e('cantidad', 'Cantidad'), n('costo_unitario', 'Costo'), e('numero_factura', 'Factura')],
    sql: `
      SELECT (m.creado_en AT TIME ZONE 'America/Costa_Rica')::date AS fecha, i.codigo AS codigo_producto, i.nombre AS producto,
             m.tipo::text AS tipo_movimiento, m.cantidad, m.costo_unitario, fa."numeroConsecutivo" AS numero_factura
        FROM movimientos_inventario m
        JOIN inventario_items i ON i.id = m.item_id
        LEFT JOIN facturas fa ON fa.id = m.factura_id
       WHERE (m.creado_en AT TIME ZONE 'America/Costa_Rica')::date BETWEEN $1 AND $2
       ORDER BY m.creado_en DESC`,
  },
  {
    id: 'notas_credito',
    titulo: 'Notas de crédito (devoluciones)',
    descripcion: 'Una fila por nota de crédito: la factura que corrige, el motivo, el total y el reembolso.',
    usaRango: true,
    columnas: [e('numero_nota', 'Nota'), f('fecha', 'Fecha'), e('numero_factura', 'Factura'), t('cliente', 'Cliente'), t('motivo', 'Motivo'), n('total', 'Total'), n('reembolso', 'Reembolso')],
    sql: `
      SELECT nc."numeroConsecutivo" AS numero_nota, nc.fecha, fa."numeroConsecutivo" AS numero_factura, ${CLIENTE} AS cliente, nc.motivo, nc.total, nc.reembolso
        FROM notas_credito nc JOIN facturas fa ON fa.id = nc.factura_id JOIN clientes c ON c.id = fa.cliente_id
       WHERE nc.fecha BETWEEN $1 AND $2
       ORDER BY nc.fecha DESC, nc."numeroConsecutivo" DESC`,
  },
];

const LIMITE_VISTA = 200;
const LIMITE_ARCHIVO = 200_000;

export interface Catalogo {
  id: string;
  titulo: string;
  descripcion: string;
  usaRango: boolean;
  columnas: Columna[];
}

export interface Vista {
  id: string;
  titulo: string;
  usaRango: boolean;
  desde: string | null;
  hasta: string | null;
  columnas: Columna[];
  total: number;
  filas: Fila[];
  truncado: boolean;
}

@Injectable()
export class DatosService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  catalogo(): Catalogo[] {
    return CONJUNTOS.map(({ id, titulo, descripcion, usaRango, columnas }) => ({ id, titulo, descripcion, usaRango, columnas }));
  }

  conjunto(id: string): Conjunto | undefined {
    return CONJUNTOS.find((c) => c.id === id);
  }

  private params(c: Conjunto, rango: RangoFechas): string[] {
    return c.usaRango ? [rango.desde, rango.hasta] : [];
  }

  // Para la pantalla: las primeras filas y cuántas hay en total.
  async vista(id: string, desde?: string, hasta?: string): Promise<Vista | null> {
    const c = this.conjunto(id);
    if (!c) return null;
    const rango = rangoValido(desde, hasta);
    const [{ total }] = (await this.dataSource.query(`SELECT COUNT(*)::int AS total FROM (${c.sql}) q`, this.params(c, rango))) as { total: number }[];
    const filas = (await this.dataSource.query(`${c.sql} LIMIT ${LIMITE_VISTA}`, this.params(c, rango))) as Fila[];
    return {
      id: c.id,
      titulo: c.titulo,
      usaRango: c.usaRango,
      desde: c.usaRango ? rango.desde : null,
      hasta: c.usaRango ? rango.hasta : null,
      columnas: c.columnas,
      total,
      filas: filas.map((fila) => this.limpiar(c.columnas, fila)),
      truncado: total > filas.length,
    };
  }

  // Todas las filas, para el archivo.
  async todasLasFilas(c: Conjunto, desde?: string, hasta?: string): Promise<{ filas: Fila[]; rango: RangoFechas }> {
    const rango = rangoValido(desde, hasta);
    const filas = (await this.dataSource.query(`${c.sql} LIMIT ${LIMITE_ARCHIVO}`, this.params(c, rango))) as Fila[];
    return { filas, rango };
  }

  // Los valores listos para mostrarse (fechas en texto, números redondeados).
  private limpiar(columnas: Columna[], fila: Fila): Fila {
    const salida: Fila = {};
    for (const c of columnas) salida[c.clave] = valorDeCelda(c, fila[c.clave]);
    return salida;
  }

  // Un Excel con una hoja por tabla (mismos nombres de columna que los CSV) y una hoja «Leeme» que explica cada una.
  // Los números y las fechas van como números y fechas de Excel, para que Power BI les reconozca el tipo.
  async paqueteExcel(desde?: string, hasta?: string): Promise<{ buffer: Buffer; rango: RangoFechas }> {
    const rango = rangoValido(desde, hasta);
    const libro = new ExcelJS.Workbook();
    libro.creator = 'Conejo Aquatics';
    libro.created = new Date();

    const lee = libro.addWorksheet('Leeme');
    lee.addRow(['Conejo Aquatics — datos para Power BI']).font = { bold: true, size: 14 };
    lee.addRow([`Período de las tablas con fechas: ${rango.desde} a ${rango.hasta}. Clientes, productos y cuentas por cobrar son la situación de hoy.`]);
    lee.addRow([]);
    lee.addRow(['Hoja', 'Qué contiene', 'Período']).font = { bold: true };

    for (const c of CONJUNTOS) {
      const { filas } = await this.todasLasFilas(c, rango.desde, rango.hasta);
      const hoja = libro.addWorksheet(c.id.slice(0, 31));
      hoja.addRow(c.columnas.map((col) => col.clave)).font = { bold: true };
      for (const fila of filas) {
        hoja.addRow(
          c.columnas.map((col) => {
            const v = valorDeCelda(col, fila[col.clave]);
            // Las fechas van como fecha de Excel (mediodía UTC para que la zona horaria no las corra de día).
            return col.tipo === 'fecha' && typeof v === 'string' && v ? new Date(`${v}T12:00:00Z`) : v;
          }),
        );
      }
      c.columnas.forEach((col, i) => {
        const columna = hoja.getColumn(i + 1);
        columna.width = Math.max(col.clave.length + 2, col.tipo === 'texto' ? 22 : 14);
        if (col.tipo === 'fecha') columna.numFmt = 'yyyy-mm-dd';
        if (col.tipo === 'numero') columna.numFmt = '#,##0.00';
      });
      hoja.views = [{ state: 'frozen', ySplit: 1 }];
      hoja.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: c.columnas.length } };
      lee.addRow([c.id, `${c.titulo}. ${c.descripcion}`, c.usaRango ? `${rango.desde} a ${rango.hasta}` : 'Hoy']);
    }
    lee.getColumn(1).width = 26;
    lee.getColumn(2).width = 110;
    lee.getColumn(3).width = 26;

    const datos = await libro.xlsx.writeBuffer();
    return { buffer: Buffer.from(datos as ArrayBuffer), rango };
  }
}
