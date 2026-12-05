import PDFDocument from 'pdfkit';
import { colonesPdf as colones, fechaLarga as fecha } from '../common/pdf/formato-pdf.js';
import { LOGO_COLOR } from '../common/pdf/logo.js';

export type LineaLiquidacion = {
  itemId: string;
  nombre: string;
  codigo: string | null;
  abre: number;
  recibido: number;
  vendidoWeb: number;
  vendidoLocal: number;
  devueltos: number;
  mermas: number;
  ajustesConteo: number;
  cierre: number;
};

export type FirmaLiquidacion = {
  nombre: string;
  cedula: string;
  fecha: Date;
  imagen: Buffer;
};

export type DatosLiquidacion = {
  // Solo en la versión que firma el acuario por enlace.
  codigo?: string;
  firma?: FirmaLiquidacion | null;
  ubicacion: { nombre: string; direccion: string | null };
  desde: string | null;
  hasta: string;
  lineas: LineaLiquidacion[];
  saldoInicio: { porCobrar: string; porPagar: string; neto: number };
  saldoCierre: { porCobrar: string; porPagar: string; neto: number };
  movimientos: {
    ventasLocal: number;
    faltantes: number;
    cobros: number;
    gananciaWeb: number;
    devolucionGanancia: number;
    pagos: number;
    compensado: number;
  };
};

// Documento de liquidación de un acuario en consignación: unidades por producto,
// montos del período y saldo de cierre, con espacio para firmas.
export function generarLiquidacionPdf(d: DatosLiquidacion): PDFKit.PDFDocument {
  const doc = new PDFDocument({ size: 'letter', margin: 40 });
  const x = 40;
  const ancho = 532;

  doc.image(LOGO_COLOR, x, 40, { height: 44 });
  doc.fontSize(9).fillColor('#666').text('Liquidación de mercancía en consignación', x, 88);
  doc.moveDown(0.8);

  doc.fontSize(12).fillColor('#000').text(d.ubicacion.nombre);
  if (d.ubicacion.direccion) doc.fontSize(9).fillColor('#444').text(d.ubicacion.direccion);
  const periodo = d.desde
    ? `Del ${fecha(d.desde)} al ${fecha(d.hasta)}`
    : `Hasta el ${fecha(d.hasta)}`;
  doc.fontSize(9).fillColor('#444').text(periodo);
  doc.moveDown(0.8);

  // Unidades por producto
  doc.fontSize(10).fillColor('#000').text('Unidades por producto');
  doc.moveDown(0.3);
  const columnas = [
    { t: 'Producto', w: 150, a: 'left' },
    { t: 'Abre', w: 45, a: 'right' },
    { t: 'Recibido', w: 48, a: 'right' },
    { t: 'Vend. web', w: 50, a: 'right' },
    { t: 'Vend. local', w: 52, a: 'right' },
    { t: 'Devueltos', w: 48, a: 'right' },
    { t: 'Mermas', w: 46, a: 'right' },
    { t: 'Conteo', w: 52, a: 'right' },
    { t: 'Cierre', w: 41, a: 'right' },
  ];
  let y = doc.y;
  const encabezado = (yy: number) => {
    doc.rect(x, yy, ancho, 20).fill('#0f4c5c');
    let cx = x + 4;
    for (const c of columnas) {
      doc.fontSize(8).fillColor('#fff').text(c.t, cx, yy + 6, { width: c.w - 8, align: c.a as 'left' | 'right' });
      cx += c.w;
    }
    return yy + 20;
  };
  y = encabezado(y);
  d.lineas.forEach((l, i) => {
    if (y > doc.page.height - 200) {
      doc.addPage();
      y = encabezado(doc.page.margins.top);
    }
    if (i % 2 === 1) doc.rect(x, y, ancho, 18).fill('#f7f9fa');
    const valores = [l.nombre, l.abre, l.recibido, l.vendidoWeb, l.vendidoLocal, l.devueltos, l.mermas, l.ajustesConteo, l.cierre];
    let cx = x + 4;
    columnas.forEach((c, j) => {
      doc.fontSize(8).fillColor('#222').text(String(valores[j]), cx, y + 5, { width: c.w - 8, align: c.a as 'left' | 'right' });
      cx += c.w;
    });
    y += 18;
  });
  if (d.lineas.length === 0) {
    doc.rect(x, y, ancho, 22).fill('#f7f9fa');
    doc.fontSize(9).fillColor('#666').text('Sin movimientos de mercancía en el período.', x + 4, y + 6);
    y += 22;
  }

  // Montos del período (posiciones fijas para que no se encimen)
  let yy = y + 18;
  doc.fontSize(10).fillColor('#000').text('Movimientos de dinero', x, yy, { lineBreak: false });
  yy += 18;
  const m = d.movimientos;
  const fila = (etiqueta: string, valor: number) => {
    doc.fontSize(9).fillColor('#222').text(etiqueta, x + 4, yy, { width: 380, lineBreak: false });
    doc.text(colones(valor), x + 380, yy, { width: ancho - 384, align: 'right', lineBreak: false });
    yy += 15;
  };
  fila('Saldo al inicio (lo que nos debe, menos lo que le debemos)', d.saldoInicio.neto);
  fila('Ventas en su local a precio para el acuario', m.ventasLocal);
  fila('Faltantes cargados a costo', m.faltantes);
  fila('Cobros recibidos del acuario', -m.cobros);
  fila('Ganancia del acuario por ventas web', -m.gananciaWeb);
  fila('Devolución de ganancia por notas de crédito', m.devolucionGanancia);
  fila('Pagos al acuario', m.pagos);

  yy += 10;
  const cierre = d.saldoCierre.neto;
  doc.rect(x, yy, ancho, 28).fill('#eaf4f6');
  doc
    .fontSize(10)
    .fillColor('#0f4c5c')
    .text(cierre >= 0 ? 'Saldo al cierre: el acuario nos debe' : 'Saldo al cierre: le debemos al acuario', x + 6, yy + 9, { width: 360, lineBreak: false });
  doc.fontSize(11).text(colones(Math.abs(cierre)), x + 380, yy + 8, { width: ancho - 386, align: 'right', lineBreak: false });
  yy += 40;
  doc
    .fontSize(8)
    .fillColor('#555')
    .text(`Cuentas por cobrar al acuario: ${colones(d.saldoCierre.porCobrar)}`, x + 4, yy, { width: ancho - 8, lineBreak: false });
  yy += 13;
  doc.text(`Cuentas por pagar al acuario: ${colones(d.saldoCierre.porPagar)}`, x + 4, yy, { width: ancho - 8, lineBreak: false });
  yy += 13;
  if (m.compensado > 0) {
    doc.text(`Compensado entre ambos saldos en este período: ${colones(m.compensado)}`, x + 4, yy, { width: ancho - 8, lineBreak: false });
    yy += 13;
  }

  // Firmas
  yy += 60;
  if (d.firma?.imagen) {
    doc.image(d.firma.imagen, x + 300, yy - 46, { fit: [200, 44] });
  }
  doc.moveTo(x + 20, yy).lineTo(x + 240, yy).strokeColor('#333').stroke();
  doc.moveTo(x + 292, yy).lineTo(x + 512, yy).stroke();
  doc.fontSize(9).fillColor('#222').text('Por Conejo Aquatics', x + 20, yy + 4, { width: 220, align: 'center', lineBreak: false });
  doc.text('Por el acuario', x + 292, yy + 4, { width: 220, align: 'center', lineBreak: false });
  if (d.firma) {
    doc
      .fontSize(8)
      .fillColor('#444')
      .text(`${d.firma.nombre} · Cédula ${d.firma.cedula}`, x + 292, yy + 18, { width: 220, align: 'center', lineBreak: false });
    doc.text(`Recibido el ${fecha(d.firma.fecha)}`, x + 292, yy + 30, { width: 220, align: 'center', lineBreak: false });
  }

  const pie = [
    'Documento de control interno. Los montos están en colones costarricenses (CRC).',
    d.codigo ? `Código de verificación: ${d.codigo}` : null,
  ]
    .filter(Boolean)
    .join('   ·   ');
  doc
    .fontSize(7)
    .fillColor('#888')
    .text(pie, x, doc.page.height - 60, { width: ancho, align: 'center' });
  return doc;
}
