import PDFDocument from 'pdfkit';
import { NotaCredito } from './nota-credito.entity.js';
import { colonesPdf as colones, fechaLarga as fecha } from '../common/pdf/formato-pdf.js';
import { numeroFactura as numero } from '../common/util/numero.js';
import { LOGO_COLOR } from '../common/pdf/logo.js';

// PDF de una nota de crédito (documento interno, no electrónico ante Hacienda).
// `nota` debe venir con `lineas` y `factura.cliente` (NotasCreditoService.buscar).
export function generarNotaCreditoPdf(nota: NotaCredito): PDFKit.PDFDocument {
  const doc = new PDFDocument({ size: 'letter', margin: 50 });

  doc.image(LOGO_COLOR, 50, 45, { height: 60 });
  doc.fontSize(9).fillColor('#666').text('Peces, plantas y equipo para acuario — San José, Costa Rica', 50, 110);

  doc.moveDown(1.2);
  doc.fontSize(14).fillColor('#000').text(`Nota de crédito N.° ${numero(nota.numeroConsecutivo)}`);
  doc
    .fontSize(9)
    .fillColor('#444')
    .text(`Emitida: ${fecha(nota.fecha)}`)
    .text(`Sobre la factura N.° ${numero(nota.factura.numeroConsecutivo)}`)
    .text(`Motivo: ${nota.motivo}`);

  doc.moveDown(1);
  doc.fontSize(10).fillColor('#000').text('Cliente', { underline: true });
  doc.fontSize(10).fillColor('#333').text(nota.factura.cliente.nombre);
  const contacto = [nota.factura.cliente.telefono, nota.factura.cliente.email].filter(Boolean).join(' · ');
  if (contacto) doc.text(contacto);

  doc.moveDown(1.2);
  const x = 50;
  const ancho = 512;
  const PAD = 10;
  let y = doc.y;
  doc
    .rect(x, y, ancho, 22)
    .fill('#0f4c5c')
    .fontSize(9)
    .fillColor('#fff')
    .text('Producto devuelto', x + PAD, y + 6, { width: 330 })
    .text('Cant.', x + 350, y + 6, { width: 50, align: 'right' })
    .text('Monto', x + 410, y + 6, { width: ancho - PAD - 410, align: 'right' });
  y += 22;

  nota.lineas.forEach((l, i) => {
    const alto = Math.max(22, doc.fontSize(9).heightOfString(l.descripcion, { width: 330 }) + 12);
    if (y + alto > doc.page.height - doc.page.margins.bottom - 80) {
      doc.addPage();
      y = doc.page.margins.top;
    }
    if (i % 2 === 1) doc.rect(x, y, ancho, alto).fill('#f7f9fa');
    doc
      .fontSize(9)
      .fillColor('#222')
      .text(l.descripcion, x + PAD, y + 6, { width: 330 })
      .text(String(l.cantidad), x + 350, y + 6, { width: 50, align: 'right' })
      .text(colones(l.subtotal), x + 410, y + 6, { width: ancho - PAD - 410, align: 'right' });
    doc.moveTo(x, y + alto).lineTo(x + ancho, y + alto).strokeColor('#e5e5e5').stroke();
    y += alto;
  });

  y += 16;
  doc
    .fontSize(12)
    .fillColor('#0f4c5c')
    .text(`Total acreditado: ${colones(nota.total)}`, x, y, { width: ancho - PAD, align: 'right' });
  y += 20;
  if (Number(nota.reembolso) > 0) {
    doc
      .fontSize(9)
      .fillColor('#444')
      .text(`Dinero devuelto al cliente: ${colones(nota.reembolso)}`, x, y, { width: ancho - PAD, align: 'right' });
  }

  doc
    .fontSize(8)
    .fillColor('#999')
    .text(
      'Documento interno — no constituye nota de crédito electrónica ante el Ministerio de Hacienda.',
      50,
      700,
      { width: 512, align: 'center' },
    );

  doc.end();
  return doc;
}
