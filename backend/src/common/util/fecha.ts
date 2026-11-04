// Costa Rica no tiene horario de verano (UTC-6 todo el año) pero el
// servidor corre en UTC: pasadas las 6 p. m. locales ya sería "mañana".
const ZONA = 'America/Costa_Rica';

/** Fecha de hoy en Costa Rica como "YYYY-MM-DD". */
export function fechaHoyCostaRica(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: ZONA });
}

/** Mediodía en Costa Rica de una fecha "YYYY-MM-DD" (para fechar asientos de días pasados sin que la zona horaria los corra). */
export function mediodiaCostaRica(fecha: string): Date {
  return new Date(`${fecha}T12:00:00-06:00`);
}

/** Suma días a una fecha "YYYY-MM-DD" y devuelve otra "YYYY-MM-DD". */
export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Días entre dos fechas "YYYY-MM-DD" (hasta − desde). */
export function diasEntre(desde: string, hasta: string): number {
  return Math.round(
    (new Date(`${hasta}T00:00:00Z`).getTime() - new Date(`${desde}T00:00:00Z`).getTime()) /
      86_400_000,
  );
}
