import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import ExcelJS from 'exceljs';
import { DataSource } from 'typeorm';
import { fechaHoyCostaRica } from '../common/util/fecha.js';

const TIPO: Record<string, string> = { animal_vivo: 'Animal vivo', producto_general: 'Producto general' };
const UNIDAD: Record<string, string> = { unidad: 'Unidad', kg: 'Kg', g: 'g', l: 'Litro', ml: 'ml' };
const ESTADO_LOTE: Record<string, string> = { cuarentena: 'En cuarentena', disponible: 'Disponible', agotado: 'Agotado' };
const ORIGEN_LOTE: Record<string, string> = { compra: 'Compra', compra_engorde: 'Compra para engorde', produccion_propia: 'Producción propia' };

const AZUL = 'FF0F4C5C';

// Excel del inventario para revisar, contar o imprimir: una fila por producto (sin fotos) con existencias, costo,
// precios y valor, más una hoja con los lotes de animales. No es la tabla para Power BI (esa está en Informes → Datos).
@Injectable()
export class ExportacionInventarioService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async excel(): Promise<{ buffer: Buffer; nombre: string }> {
    const hoy = fechaHoyCostaRica();
    const productos = (await this.dataSource.query(`
      SELECT i.codigo, i.nombre, i.tipo::text AS tipo, cat.nombre AS categoria, i.unidad_medida::text AS unidad,
             i.stock, i.costo_unitario AS costo, i.precio_detalle AS detalle, i.precio_mayoreo AS mayoreo,
             i.destacado, i.descripcion
        FROM inventario_items i LEFT JOIN categorias cat ON cat.id = i.categoria_id
       ORDER BY cat.nombre NULLS LAST, i.nombre
    `)) as Record<string, unknown>[];
    const lotes = (await this.dataSource.query(`
      SELECT l.numero_lote, i.codigo, i.nombre AS producto, l.estado::text AS estado, l.origen::text AS origen,
             l.cantidad_ingresada AS ingresada, l.cantidad_disponible AS disponible, l.valor_unitario AS costo,
             l.fecha_ingreso AS fecha, l.proveedor
        FROM lotes l JOIN inventario_items i ON i.id = l.item_id
       ORDER BY l.estado, i.nombre, l.fecha_ingreso
    `)) as Record<string, unknown>[];

    const libro = new ExcelJS.Workbook();
    libro.creator = 'Conejo Aquatics';
    libro.created = new Date();

    // ---- Hoja 1: inventario ----
    const hoja = libro.addWorksheet('Inventario', { views: [{ state: 'frozen', ySplit: 3 }] });
    const COLUMNAS = [
      { titulo: 'Código', ancho: 24 },
      { titulo: 'Producto', ancho: 44 },
      { titulo: 'Tipo', ancho: 16 },
      { titulo: 'Categoría', ancho: 22 },
      { titulo: 'Unidad', ancho: 10 },
      { titulo: 'Existencias', ancho: 13 },
      { titulo: 'Costo', ancho: 13 },
      { titulo: 'Precio al detalle', ancho: 16 },
      { titulo: 'Precio mayoreo', ancho: 16 },
      { titulo: 'Valor al costo', ancho: 16 },
      { titulo: 'Valor al detalle', ancho: 16 },
      { titulo: 'Destacado', ancho: 11 },
      { titulo: 'Descripción', ancho: 50 },
    ];
    hoja.mergeCells(1, 1, 1, COLUMNAS.length);
    hoja.getCell('A1').value = `Inventario de Conejo Aquatics — al ${hoy}`;
    hoja.getCell('A1').font = { bold: true, size: 14, color: { argb: AZUL } };
    hoja.getRow(2).height = 6;
    const cab = hoja.getRow(3);
    COLUMNAS.forEach((c, i) => {
      const celda = cab.getCell(i + 1);
      celda.value = c.titulo;
      celda.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: AZUL } };
      celda.alignment = { vertical: 'middle', horizontal: i >= 5 && i <= 10 ? 'right' : 'left', wrapText: true };
      hoja.getColumn(i + 1).width = c.ancho;
    });
    cab.height = 22;

    const num = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v));
    let sumaExistencias = 0;
    let sumaCosto = 0;
    let sumaDetalle = 0;
    productos.forEach((p, idx) => {
      const fila = idx + 4;
      // Las fórmulas llevan su resultado ya calculado para que se vean también en visores que no recalculan.
      const existencias = num(p.stock) ?? 0;
      const valorCosto = existencias * (num(p.costo) ?? 0);
      const valorDetalle = existencias * (num(p.detalle) ?? 0);
      sumaExistencias += existencias;
      sumaCosto += valorCosto;
      sumaDetalle += valorDetalle;
      hoja.addRow([
        p.codigo ?? '',
        p.nombre,
        TIPO[String(p.tipo)] ?? p.tipo,
        p.categoria ?? 'Sin categoría',
        UNIDAD[String(p.unidad)] ?? p.unidad,
        num(p.stock) ?? 0,
        num(p.costo),
        num(p.detalle),
        num(p.mayoreo),
        { formula: `IF(G${fila}="",0,F${fila}*G${fila})`, result: valorCosto },
        { formula: `IF(H${fila}="",0,F${fila}*H${fila})`, result: valorDetalle },
        p.destacado ? 'Sí' : '',
        p.descripcion ?? '',
      ]);
    });
    const ultima = productos.length + 3;
    for (const col of [7, 8, 9, 10, 11]) hoja.getColumn(col).numFmt = '"₡"#,##0';
    hoja.getColumn(6).numFmt = '#,##0';
    hoja.getColumn(12).alignment = { horizontal: 'center' };

    const total = hoja.addRow([
      'Totales', '', '', '', '',
      { formula: `SUM(F4:F${ultima})`, result: sumaExistencias }, '', '', '',
      { formula: `SUM(J4:J${ultima})`, result: sumaCosto },
      { formula: `SUM(K4:K${ultima})`, result: sumaDetalle },
    ]);
    total.font = { bold: true };
    total.eachCell((c) => {
      c.border = { top: { style: 'thin', color: { argb: AZUL } } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F6' } };
    });
    if (productos.length > 0) hoja.autoFilter = { from: { row: 3, column: 1 }, to: { row: ultima, column: COLUMNAS.length } };
    hoja.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '3:3' };

    // ---- Hoja 2: lotes de animales ----
    const hl = libro.addWorksheet('Lotes de animales', { views: [{ state: 'frozen', ySplit: 1 }] });
    const COL_L = [
      ['Lote', 18], ['Código', 14], ['Producto', 36], ['Estado', 16], ['Origen', 22],
      ['Ingresados', 12], ['Disponibles', 12], ['Costo por unidad', 16], ['Fecha de ingreso', 16], ['Proveedor', 26],
    ] as const;
    const cl = hl.addRow(COL_L.map(([t]) => t));
    cl.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cl.eachCell((c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: AZUL } }));
    COL_L.forEach(([, ancho], i) => (hl.getColumn(i + 1).width = ancho));
    for (const l of lotes) {
      hl.addRow([
        l.numero_lote, l.codigo ?? '', l.producto, ESTADO_LOTE[String(l.estado)] ?? l.estado, ORIGEN_LOTE[String(l.origen)] ?? l.origen,
        num(l.ingresada), num(l.disponible), num(l.costo),
        l.fecha ? new Date(`${(l.fecha instanceof Date ? l.fecha.toISOString() : (l.fecha as string)).slice(0, 10)}T12:00:00Z`) : null,
        l.proveedor ?? '',
      ]);
    }
    hl.getColumn(8).numFmt = '"₡"#,##0';
    hl.getColumn(9).numFmt = 'dd/mm/yyyy';
    if (lotes.length > 0) hl.autoFilter = { from: { row: 1, column: 1 }, to: { row: lotes.length + 1, column: COL_L.length } };

    const datos = await libro.xlsx.writeBuffer();
    return { buffer: Buffer.from(datos as ArrayBuffer), nombre: `inventario-${hoy}.xlsx` };
  }
}
