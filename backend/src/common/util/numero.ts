/** Redondea a 2 decimales (colones con céntimos). */
export const redondear = (n: number): number => Math.round(n * 100) / 100;

/** Número consecutivo como se imprime en facturas y notas de crédito: 000123. */
export const numeroFactura = (n: number): string => String(n).padStart(6, '0');
