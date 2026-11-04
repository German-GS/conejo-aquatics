// Modo mantenimiento (lo prende el administrador desde el Panel Conejo). Mientras está activo, nadie usa el sistema
// salvo la cuenta de administrador del sistema; el sitio público sigue como siempre. Es idéntico en los sistemas
// que lo comparten (los proyectos son independientes) y tiene pruebas.

export interface EstadoMantenimiento {
  activo: boolean;
  mensaje: string;
}

export const MENSAJE_MANTENIMIENTO = 'El sistema está en mantenimiento. Vuelva a intentar en unos minutos.';
export const MAX_MENSAJE = 300;

export function mensajeValido(v: unknown): string {
  if (typeof v !== 'string' || v.trim().length === 0 || v.length > MAX_MENSAJE) {
    throw new Error(`El mensaje debe ser un texto de 1 a ${MAX_MENSAJE} caracteres.`);
  }
  return v.trim();
}

// Rutas por las que alguien entraría al sistema: sin sesión no hay a quién rechazar, así que se bloquean por su ruta.
export function esRutaDeIngreso(ruta: string, patron: RegExp): boolean {
  return patron.test(ruta.split('?')[0]);
}
