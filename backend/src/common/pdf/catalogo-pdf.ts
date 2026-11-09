import PDFDocument from 'pdfkit';
import { colonesPdf } from './formato-pdf.js';

export interface ProductoCatalogo {
  id: string;
  codigo: string | null;
  nombre: string;
  precio: number;
  seccion: string;
  agotado: boolean;
}

const AZUL = '#0f4c5c';
const PAGINA = { ancho: 612, alto: 792, margen: 36 };
const COLUMNAS = 3;
const SEPARACION = 12;
const TARJETA = {
  ancho: (PAGINA.ancho - PAGINA.margen * 2 - SEPARACION * (COLUMNAS - 1)) / COLUMNAS,
  alto: 196,
  foto: 120,
};
const ALTO_SECCION = 30;

// Catálogo para enviar a clientes: productos agrupados por sección, con foto, código y precio al
// detalle. `fotos` trae las imágenes ya reducidas (JPEG); sin foto se dibuja un recuadro gris.
export function generarCatalogoPdf(
  productos: ProductoCatalogo[],
  fotos: Map<string, Buffer>,
  fecha: string,
): PDFKit.PDFDocument {
  const doc = new PDFDocument({ size: 'letter', margin: PAGINA.margen, bufferPages: true });
  const limite = PAGINA.alto - PAGINA.margen - 22; // deja lugar al pie de página

  function encabezado(): number {
    doc.rect(0, 0, PAGINA.ancho, 70).fill(AZUL);
    doc.fillColor('#fff').fontSize(22).text('Conejo Aquatics', PAGINA.margen, 18, { lineBreak: false });
    doc.fontSize(9).fillColor('#cfe3e8').text(`Catálogo de productos · ${fecha}`, PAGINA.margen, 46, { lineBreak: false });
    doc
      .fontSize(8)
      .fillColor('#cfe3e8')
      .text('Precios al detalle en colones, sujetos a cambio sin previo aviso', PAGINA.margen, 46, {
        width: PAGINA.ancho - PAGINA.margen * 2,
        align: 'right',
        lineBreak: false,
      });
    return 86;
  }

  let y = encabezado();
  let columna = 0;
  let seccionActual = '';

  function nuevaPagina() {
    doc.addPage();
    y = PAGINA.margen;
    columna = 0;
  }

  function tituloSeccion(nombre: string) {
    doc.rect(PAGINA.margen, y, PAGINA.ancho - PAGINA.margen * 2, ALTO_SECCION - 8).fill('#e8f1f3');
    doc.fillColor(AZUL).fontSize(11).text(nombre, PAGINA.margen + 10, y + 5, { lineBreak: false });
    y += ALTO_SECCION;
  }

  for (const p of productos) {
    const cambiaSeccion = p.seccion !== seccionActual;
    if (cambiaSeccion) {
      // Una sección nueva empieza en fila nueva y con lugar para el título y al menos una fila.
      if (columna !== 0) {
        y += TARJETA.alto + SEPARACION;
        columna = 0;
      }
      if (y + ALTO_SECCION + TARJETA.alto > limite) nuevaPagina();
      tituloSeccion(p.seccion);
      seccionActual = p.seccion;
    } else if (columna === 0 && y + TARJETA.alto > limite) {
      nuevaPagina();
      tituloSeccion(`${p.seccion} (continuación)`);
    }

    const x = PAGINA.margen + columna * (TARJETA.ancho + SEPARACION);
    doc.roundedRect(x, y, TARJETA.ancho, TARJETA.alto, 6).lineWidth(0.6).strokeColor('#dde5e8').stroke();

    const foto = fotos.get(p.id);
    const fx = x + 8;
    const fw = TARJETA.ancho - 16;
    if (foto) {
      doc.image(foto, fx, y + 8, { fit: [fw, TARJETA.foto], align: 'center', valign: 'center' });
    } else {
      doc.rect(fx, y + 8, fw, TARJETA.foto).fill('#f2f5f6');
      doc.fillColor('#9aa8ad').fontSize(8).text('Sin foto', fx, y + 8 + TARJETA.foto / 2 - 4, { width: fw, align: 'center', lineBreak: false });
    }
    if (p.agotado) {
      doc.roundedRect(x + 8, y + 12, 44, 14, 3).fill('#b91c1c');
      doc.fillColor('#fff').fontSize(7.5).text('AGOTADO', x + 8, y + 16, { width: 44, align: 'center', lineBreak: false });
    }

    doc
      .fillColor('#1d2b30')
      .fontSize(8.5)
      .text(p.nombre, x + 8, y + TARJETA.foto + 16, { width: fw, height: 23, ellipsis: true });
    if (p.codigo) {
      doc.fillColor('#7b8a90').fontSize(7.5).text(`Cód. ${p.codigo}`, x + 8, y + TARJETA.foto + 40, { width: fw, lineBreak: false, ellipsis: true });
    }
    doc
      .fillColor(AZUL)
      .fontSize(12)
      .text(colonesPdf(p.precio), x + 8, y + TARJETA.alto - 22, { width: fw, lineBreak: false });

    columna += 1;
    if (columna === COLUMNAS) {
      columna = 0;
      y += TARJETA.alto + SEPARACION;
    }
  }

  // Pie de página con el número de cada hoja (se escribe al final, cuando ya se sabe el total).
  const paginas = doc.bufferedPageRange();
  for (let i = 0; i < paginas.count; i++) {
    doc.switchToPage(paginas.start + i);
    doc
      .fontSize(8)
      .fillColor('#9aa8ad')
      .text(`Conejo Aquatics · Página ${i + 1} de ${paginas.count}`, PAGINA.margen, PAGINA.alto - PAGINA.margen + 4, {
        width: PAGINA.ancho - PAGINA.margen * 2,
        align: 'center',
        lineBreak: false,
      });
  }

  doc.end();
  return doc;
}
