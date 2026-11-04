/** Colones enteros con separador de miles: ₡12 500 (para pantallas y avisos). */
export const colones = (valor: string | number): string =>
  `₡${Math.round(Number(valor)).toLocaleString('es-CR')}`;

/** Colones con sus céntimos tal cual (para la bitácora); "—" si no hay valor. */
export function colonesExacto(valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined || valor === '') return '—';
  return `₡${Number(valor).toLocaleString('es-CR')}`;
}
