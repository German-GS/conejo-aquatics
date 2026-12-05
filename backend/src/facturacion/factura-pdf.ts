import PDFDocument from 'pdfkit';
import { Factura } from './factura.entity.js';
import { colonesPdf as colones, fechaLarga as fecha } from '../common/pdf/formato-pdf.js';
import { numeroFactura } from '../common/util/numero.js';
import { LOGO_COLOR } from '../common/pdf/logo.js';

// Genera el PDF de una factura ya emitida — NO es un comprobante
// electrónico ante Hacienda, es el documento interno de la venta
// (ver nota en factura.entity.ts). `factura` debe venir con `cliente`
// y `lineas` cargadas (FacturasService.buscar ya las trae).
export function generarFacturaPdf(factura: Factura): PDFKit.PDFDocument {
  const doc = new PDFDocument({ size: 'letter', margin: 50 });

  doc.image(LOGO_COLOR, 50, 45, { height: 60 });
  doc.fontSize(9).fillColor('#666').text('Peces, plantas y equipo para acuario — San José, Costa Rica', 50, 110);

  doc.moveDown(1.2);
  doc
    .fontSize(14)
    .fillColor('#000')
    .text(`Factura N.° ${numeroFactura(factura.numeroConsecutivo)}`);

  doc
    .fontSize(9)
    .fillColor('#444')
    .text(`Emitida: ${fecha(factura.fechaEmision)}${factura.historica ? ' (venta histórica)' : ''}`)
    .text(`Tipo de venta: ${factura.tipoVenta === 'mayoreo' ? 'al por mayor' : 'al detalle'}`)
    .text(
      factura.condicionPago === 'credito'
        ? `Condición: crédito a ${factura.diasCredito} días — vence ${
            factura.fechaVencimiento ? fecha(factura.fechaVencimiento) : '—'
          }`
        : 'Condición: contado',
    );

  doc.moveDown(1);
  doc.fontSize(10).fillColor('#000').text('Cliente', { underline: true });
  doc
    .fontSize(10)
    .fillColor('#333')
    .text(
      factura.nombreCliente
        ? `${factura.nombreCliente}${factura.cliente.tipoCliente === 'anonimo' ? ' (cliente de mostrador)' : ` — ${factura.cliente.nombre}`}`
        : factura.cliente.nombre,
    );
  const contacto = [factura.cliente.telefono, factura.cliente.email, factura.cliente.ubicacion]
    .filter(Boolean)
    .join(' · ');
  if (contacto) doc.text(contacto);

  doc.moveDown(1.2);

  // Columnas: el producto se lleva la mayor parte del ancho (los nombres
  // importados del catálogo son largos — "Conejo Aquatics SET PECERAS
  // CON AGARRADERA", etc.) y las tres columnas numéricas van alineadas
  // a la derecha, como en cualquier factura.
  const tablaX = 50;
  const tablaAncho = 512;
  // PAD_H deja aire a ambos lados de la tabla — antes "Subtotal" quedaba
  // pegado exactamente al borde derecho (0pt de margen), por eso se veía
  // cortado/apretado.
  const PAD_H = 10;
  const col = {
    desc: { x: tablaX + PAD_H, width: 220 },
    cant: { x: tablaX + 250, width: 50 },
    precio: { x: tablaX + 310, width: 85 },
    subtotal: { x: tablaX + 405, width: tablaAncho - PAD_H - 405 },
  };
  const PAD_V = 8;
  const FILA_MIN = 22;

  function encabezadoTabla(yInicio: number): number {
    doc
      .rect(tablaX, yInicio, tablaAncho, FILA_MIN)
      .fill('#0f4c5c')
      .fontSize(9)
      .fillColor('#fff')
      .text('Producto', col.desc.x, yInicio + PAD_V - 2, { width: col.desc.width })
      .text('Cant.', col.cant.x, yInicio + PAD_V - 2, { width: col.cant.width, align: 'right' })
      .text('Precio', col.precio.x, yInicio + PAD_V - 2, { width: col.precio.width, align: 'right' })
      .text('Subtotal', col.subtotal.x, yInicio + PAD_V - 2, {
        width: col.subtotal.width,
        align: 'right',
      });
    return yInicio + FILA_MIN;
  }

  let y = encabezadoTabla(doc.y);
  const limiteInferior = doc.page.height - doc.page.margins.bottom;

  factura.lineas.forEach((linea, indice) => {
    doc.fontSize(9);
    const alturaTexto = doc.heightOfString(linea.descripcion, { width: col.desc.width });
    const tieneDescuento = Number(linea.descuento) > 0;
    const alturaFila = Math.max(FILA_MIN, alturaTexto + PAD_V * 2 - 4 + (tieneDescuento ? 11 : 0));

    // Si la fila no cabe antes del margen inferior, se abre página nueva
    // y se repite el encabezado — una factura con muchas líneas no debe
    // cortar una fila a la mitad.
    if (y + alturaFila > limiteInferior) {
      doc.addPage();
      y = encabezadoTabla(doc.page.margins.top);
    }

    if (indice % 2 === 1) {
      doc.rect(tablaX, y, tablaAncho, alturaFila).fill('#f7f9fa');
    }

    doc
      .fontSize(9)
      .fillColor('#222')
      .text(linea.descripcion, col.desc.x, y + PAD_V - 2, { width: col.desc.width })
      .text(String(linea.cantidad), col.cant.x, y + PAD_V - 2, {
        width: col.cant.width,
        align: 'right',
      })
      .text(linea.esBonificacion ? 'Gratis' : colones(linea.precioUnitario), col.precio.x, y + PAD_V - 2, {
        width: col.precio.width,
        align: 'right',
      })
      .text(colones(linea.subtotal), col.subtotal.x, y + PAD_V - 2, {
        width: col.subtotal.width,
        align: 'right',
      });
    if (tieneDescuento) {
      doc
        .fontSize(7.5)
        .fillColor('#b45309')
        .text(`Descuento: -${colones(linea.descuento)}`, col.desc.x, y + PAD_V - 2 + alturaTexto + 1, {
          width: col.desc.width,
        });
    }

    doc
      .moveTo(tablaX, y + alturaFila)
      .lineTo(tablaX + tablaAncho, y + alturaFila)
      .strokeColor('#e5e5e5')
      .stroke();
    y += alturaFila;
  });

  y += 16;
  if (y > limiteInferior - 30) {
    doc.addPage();
    y = doc.page.margins.top;
  }
  const sumaLineas = factura.lineas.reduce((acc, l) => acc + Number(l.subtotal), 0);
  const xTot = col.subtotal.x - 90;
  const lineaTotal = (texto: string, color = '#444') => {
    doc.fontSize(9).fillColor(color).text(texto, xTot, y, { width: 197, align: 'right' });
    y += 16;
  };
  const totalNeto = Number(factura.total) - Number(factura.devuelto ?? 0);
  if (Number(factura.descuento) > 0 || Number(factura.devuelto ?? 0) > 0) {
    lineaTotal(`Subtotal: ${colones(sumaLineas)}`);
  }
  if (Number(factura.descuento) > 0) {
    lineaTotal(`Descuento: -${colones(factura.descuento)}`, '#b45309');
  }
  doc
    .fontSize(12)
    .fillColor('#0f4c5c')
    .text(`Total: ${colones(factura.total)}`, xTot, y, { width: 197, align: 'right' });
  y += 20;
  if (Number(factura.devuelto ?? 0) > 0) {
    lineaTotal(`Notas de crédito: -${colones(factura.devuelto)}`, '#b45309');
    doc
      .fontSize(10)
      .fillColor('#0f4c5c')
      .text(`Total neto: ${colones(totalNeto)}`, xTot, y, { width: 197, align: 'right' });
    y += 18;
  }

  // Observaciones y motivo del descuento (a la izquierda, bajo la tabla).
  const observaciones = [
    factura.motivoDescuento ? `Motivo del descuento: ${factura.motivoDescuento}` : null,
    factura.nota ? `Observaciones: ${factura.nota}` : null,
  ].filter(Boolean) as string[];
  if (observaciones.length > 0) {
    y += 6;
    doc.fontSize(8.5).fillColor('#555').text(observaciones.join('\n'), tablaX, y, { width: tablaAncho - 220 });
  }

  doc
    .fontSize(8)
    .fillColor('#999')
    .text(
      factura.historica
        ? 'Venta histórica registrada desde archivo — documento interno, no constituye comprobante electrónico ante el Ministerio de Hacienda.'
        : 'Documento interno de venta — no constituye comprobante electrónico ante el Ministerio de Hacienda.',
      50,
      700,
      { width: 512, align: 'center' },
    );

  doc.end();
  return doc;
}
