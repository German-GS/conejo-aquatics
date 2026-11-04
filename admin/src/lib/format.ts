export function formatColones(amount: number): string {
  return `₡${amount.toLocaleString("es-CR", { maximumFractionDigits: 0 })}`;
}

/** Redondea a 2 decimales (colones con céntimos). */
export const redondear = (n: number): number => Math.round(n * 100) / 100;

/**
 * Fecha corta en español ("19 oct 2026"). Un "2026-10-19" sin hora se lee como fecha local:
 * interpretado como UTC se vería un día antes en Costa Rica.
 */
export function formatFecha(iso: string | null): string {
  if (!iso) return "—";
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T00:00:00`) : new Date(iso);
  return fecha.toLocaleDateString("es-CR", { day: "numeric", month: "short", year: "numeric" });
}
