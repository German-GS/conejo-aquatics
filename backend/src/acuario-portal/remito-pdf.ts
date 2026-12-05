import PDFDocument from 'pdfkit';
import { fechaLarga as fecha } from '../common/pdf/formato-pdf.js';
import { LOGO_COLOR } from '../common/pdf/logo.js';

export type DatosRemito = {
  numero: number;
  acuario: { nombre: string; direccion: string | null };
  creadoEn: Date;
  enviadaEn: Date | null;
  recibidaEn: Date | null;
  lineas: { nombre: string; enviada: number; recibida: number | null }[];
  codigo: string;
  firma: { nombre: string; cedula: string; fecha: Date; imagen: Buffer; observacion: string | null } | null;
};

// Remito de una reposición: qué se envió, qué confirmó recibir el acuario, y su firma.
export function generarRemitoPdf(d: DatosRemito): PDFKit.PDFDocument {
  const doc = new PDFDocument({ size: 'letter', margin: 40 });
  const x = 40;
  const ancho = 532;

  doc.image(LOGO_COLOR, x, 40, { height: 44 });
  doc.fontSize(9).fillColor('#666').text('Remito de reposición de mercancía en consignación', x, 88);
  doc.moveDown(0.8);

  doc.fontSize(12).fillColor('#000').text(`Reposición #${d.numero} · ${d.acuario.nombre}`);
  if (d.acuario.direccion) doc.fontSize(9).fillColor('#444').text(d.acuario.direccion);
  doc.fontSize(9).fillColor('#444').text(`Pedido el ${fecha(d.creadoEn)}`);
  if (d.enviadaEn) doc.text(`Enviado el ${fecha(d.enviadaEn)}`);
  doc.moveDown(0.8);

  const columnas = [
    { t: 'Producto', w: 300, a: 'left' as const },
    { t: 'Enviado', w: 116, a: 'right' as const },
    { t: 'Recibido', w: 116, a: 'right' as const },
  ];
  let y = doc.y;
  const encabezado = (yy: number) => {
    doc.fontSize(8).fillColor('#555');
    let cx = x;
    for (const c of columnas) {
      doc.text(c.t, cx + 4, yy, { width: c.w - 8, align: c.a, lineBreak: false });
      cx += c.w;
    }
    doc.moveTo(x, yy + 12).lineTo(x + ancho, yy + 12).strokeColor('#bbb').stroke();
    return yy + 16;
  };
  y = encabezado(y);
  doc.fontSize(9).fillColor('#000');
  for (const l of d.lineas) {
    let cx = x;
    const valores = [l.nombre, String(l.enviada), l.recibida === null ? '—' : String(l.recibida)];
    columnas.forEach((c, i) => {
      doc.text(valores[i], cx + 4, y, { width: c.w - 8, align: c.a, lineBreak: false, ellipsis: true });
      cx += c.w;
    });
    y += 16;
  }
  doc.moveTo(x, y).lineTo(x + ancho, y).strokeColor('#bbb').stroke();

  if (d.firma?.observacion) {
    y += 14;
    doc.fontSize(9).fillColor('#444').text(`Observación: ${d.firma.observacion}`, x, y, { width: ancho });
    y = doc.y;
  }

  // Firma de quien recibe (si ya firmó); si no, espacio en blanco para firmar.
  const yFirma = Math.max(y + 60, 520);
  if (d.firma) {
    doc.image(d.firma.imagen, x + 300, yFirma - 46, { fit: [200, 44] });
  }
  doc.moveTo(x + 292, yFirma).lineTo(x + 512, yFirma).strokeColor('#333').stroke();
  doc.fontSize(9).fillColor('#222').text('Recibido por el acuario', x + 292, yFirma + 4, { width: 220, align: 'center', lineBreak: false });
  if (d.firma) {
    doc.fontSize(8).fillColor('#444').text(`${d.firma.nombre} · Cédula ${d.firma.cedula}`, x + 292, yFirma + 18, { width: 220, align: 'center', lineBreak: false });
    doc.text(`Recibido el ${fecha(d.firma.fecha)}`, x + 292, yFirma + 30, { width: 220, align: 'center', lineBreak: false });
  }
  doc.moveTo(x + 20, yFirma).lineTo(x + 240, yFirma).stroke();
  doc.fontSize(9).fillColor('#222').text('Entregado por Conejo Aquatics', x + 20, yFirma + 4, { width: 220, align: 'center', lineBreak: false });

  const pie = ['Documento de control interno. Las cantidades son unidades.', `Código de verificación: ${d.codigo}`].join('   ·   ');
  doc.fontSize(7).fillColor('#888').text(pie, x, doc.page.height - 60, { width: ancho, align: 'center' });
  return doc;
}
