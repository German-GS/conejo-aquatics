import PDFDocument from 'pdfkit';
import { colonesPdf as colones, fechaLarga as fecha } from '../common/pdf/formato-pdf.js';
import { LOGO_COLOR } from '../common/pdf/logo.js';

export type LineaEnvio = {
  lineaId: string;
  descripcion: string;
  cantidad: number;
  precioUnitario: string;
  subtotal: string;
  esBonificacion: boolean;
  esAjuste: boolean;
  descuento: string;
};

// Documento congelado al generar el comprobante: lo que el cliente firma no cambia si después se toca la factura.
export type DatosEnvio = {
  numeroFactura: string;
  fechaEmision: string;
  cliente: { nombre: string; telefono: string | null; direccion: string | null };
  condicionPago: 'contado' | 'credito';
  diasCredito: number | null;
  fechaVencimiento: string | null;
  lineas: LineaEnvio[];
  descuento: string;
  total: string;
  nota: string | null;
};

export type FirmaEnvio = {
  nombre: string;
  cedula: string;
  fecha: Date;
  imagen: Buffer;
  observacion: string | null;
  recibidas: Map<string, number>;
};

export function textoCondicion(d: Pick<DatosEnvio, 'condicionPago' | 'diasCredito' | 'fechaVencimiento'>): string {
  if (d.condicionPago !== 'credito') return 'Venta de contado';
  const plazo = d.diasCredito ? `plazo de ${d.diasCredito} días` : 'a crédito';
  return `Venta a crédito, ${plazo}${d.fechaVencimiento ? ` · vence el ${fecha(d.fechaVencimiento)}` : ''}`;
}

// «Comprobante de envío de productos»: parecido a la factura (con montos y condición de pago) pero
// con el espacio para que quien recibe confirme lo recibido y firme.
export function generarComprobanteEnvioPdf(d: DatosEnvio, codigo: string, firma: FirmaEnvio | null): PDFKit.PDFDocument {
  const doc = new PDFDocument({ size: 'letter', margin: 40 });
  const x = 40;
  const ancho = 532;

  doc.image(LOGO_COLOR, x, 40, { height: 50 });
  doc.fontSize(15).fillColor('#0f4c5c').text('Comprobante de envío de productos', x, 44, { width: ancho, align: 'right' });
  doc.fontSize(9).fillColor('#666').text(`Factura N.° ${d.numeroFactura} · ${fecha(d.fechaEmision)}`, x, 66, { width: ancho, align: 'right' });
  doc.fontSize(9).fillColor('#666').text('Peces, plantas y equipo para acuario — San José, Costa Rica', x, 96);

  let y = 124;
  doc.fontSize(10).fillColor('#000').text('Cliente', x, y, { underline: true });
  y += 14;
  doc.fontSize(10).fillColor('#333').text(d.cliente.nombre, x, y);
  const contacto = [d.cliente.telefono, d.cliente.direccion].filter(Boolean).join(' · ');
  if (contacto) doc.fontSize(9).fillColor('#555').text(contacto, x, doc.y);
  y = doc.y + 6;

  // Condición de pago, bien visible: contado o a cuántos días se vendió.
  const condicion = textoCondicion(d);
  doc.roundedRect(x, y, ancho, 22, 4).fill(d.condicionPago === 'credito' ? '#fff7ed' : '#f0f7f8');
  doc.fontSize(10).fillColor(d.condicionPago === 'credito' ? '#9a3412' : '#0f4c5c').text(condicion, x + 10, y + 6, { width: ancho - 20, lineBreak: false });
  y += 36;

  const columnas = [
    { t: 'Producto', w: 232, a: 'left' as const },
    { t: 'Cant.', w: 44, a: 'right' as const },
    { t: 'Recibido', w: 56, a: 'right' as const },
    { t: 'Precio', w: 96, a: 'right' as const },
    { t: 'Subtotal', w: 104, a: 'right' as const },
  ];
  const encabezado = (yy: number) => {
    doc.rect(x, yy, ancho, 20).fill('#0f4c5c');
    doc.fontSize(8.5).fillColor('#fff');
    let cx = x;
    for (const c of columnas) {
      doc.text(c.t, cx + 6, yy + 6, { width: c.w - 12, align: c.a, lineBreak: false });
      cx += c.w;
    }
    return yy + 20;
  };
  const limite = doc.page.height - 190;
  y = encabezado(y);
  d.lineas.forEach((l, i) => {
    doc.fontSize(9);
    const alto = Math.max(18, doc.heightOfString(l.descripcion, { width: columnas[0].w - 12 }) + 8);
    if (y + alto > limite) {
      doc.addPage();
      y = encabezado(40);
    }
    if (i % 2 === 1) doc.rect(x, y, ancho, alto).fill('#f7f9fa');
    const recibida = l.esAjuste ? '' : firma ? String(firma.recibidas.get(l.lineaId) ?? 0) : '';
    const valores = [
      l.descripcion + (Number(l.descuento) > 0 ? `\nDescuento: -${colones(l.descuento)}` : ''),
      l.esAjuste ? '' : String(l.cantidad),
      recibida,
      l.esBonificacion ? 'Gratis' : colones(l.precioUnitario),
      colones(l.subtotal),
    ];
    let cx = x;
    doc.fillColor('#222');
    columnas.forEach((c, k) => {
      doc.text(valores[k], cx + 6, y + 5, { width: c.w - 12, align: c.a });
      cx += c.w;
    });
    doc.moveTo(x, y + alto).lineTo(x + ancho, y + alto).strokeColor('#e5e5e5').stroke();
    y += alto;
  });

  y += 12;
  if (Number(d.descuento) > 0) {
    doc.fontSize(9).fillColor('#b45309').text(`Descuento: -${colones(d.descuento)}`, x, y, { width: ancho, align: 'right' });
    y += 14;
  }
  doc.fontSize(12).fillColor('#0f4c5c').text(`Total: ${colones(d.total)}`, x, y, { width: ancho, align: 'right' });
  y += 22;
  if (d.nota) {
    doc.fontSize(8.5).fillColor('#555').text(`Observaciones: ${d.nota}`, x, y, { width: ancho - 160 });
    y = doc.y;
  }
  if (firma?.observacion) {
    y += 6;
    doc.fontSize(9).fillColor('#444').text(`Observación de quien recibe: ${firma.observacion}`, x, y, { width: ancho });
    y = doc.y;
  }

  // Firmas: entrega Conejo, recibe el cliente (con su firma si ya firmó).
  const yFirma = Math.max(y + 70, doc.page.height - 150);
  if (yFirma > doc.page.height - 90) doc.addPage();
  const yf = yFirma > doc.page.height - 90 ? 120 : yFirma;
  if (firma) doc.image(firma.imagen, x + 300, yf - 46, { fit: [200, 44] });
  doc.moveTo(x + 292, yf).lineTo(x + 512, yf).strokeColor('#333').stroke();
  doc.fontSize(9).fillColor('#222').text('Recibido por el cliente', x + 292, yf + 4, { width: 220, align: 'center', lineBreak: false });
  if (firma) {
    doc.fontSize(8).fillColor('#444').text(`${firma.nombre} · Cédula ${firma.cedula}`, x + 292, yf + 18, { width: 220, align: 'center', lineBreak: false });
    doc.text(`Recibido el ${fecha(firma.fecha)}`, x + 292, yf + 30, { width: 220, align: 'center', lineBreak: false });
  }
  doc.moveTo(x + 20, yf).lineTo(x + 240, yf).stroke();
  doc.fontSize(9).fillColor('#222').text('Entregado por Conejo Aquatics', x + 20, yf + 4, { width: 220, align: 'center', lineBreak: false });

  doc.fontSize(7).fillColor('#888').text(
    `Documento de control interno; no constituye comprobante electrónico ante el Ministerio de Hacienda.   ·   Código de verificación: ${codigo}`,
    x,
    doc.page.height - 60,
    { width: ancho, align: 'center' },
  );
  return doc;
}
