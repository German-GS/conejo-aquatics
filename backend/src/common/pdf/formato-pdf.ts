// Formato compartido por los PDF (factura y nota de crédito).

// currencyDisplay: 'code' a propósito — el glyph ₡ (U+20A1) no existe
// en la codificación WinAnsi que usan las 14 fuentes base de PDFKit,
// así que sale como "¡" en el PDF. "CRC" es ASCII puro, sale bien siempre.
const formatoColones = new Intl.NumberFormat('es-CR', {
  style: 'currency',
  currency: 'CRC',
  currencyDisplay: 'code',
  maximumFractionDigits: 0,
});

export const colonesPdf = (valor: string | number): string => formatoColones.format(Number(valor));

export function fechaLarga(valor: Date | string): string {
  // Las columnas `date` llegan como "2026-10-19" (sin hora): se leen en
  // UTC para que no se corran un día según la zona horaria del servidor.
  const soloFecha = typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor);
  return new Date(valor).toLocaleDateString('es-CR', {
    ...(soloFecha ? { timeZone: 'UTC' } : {}),
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}
