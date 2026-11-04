import { AsyncLocalStorage } from 'node:async_hooks';

// De dónde viene la petición que se está atendiendo (IP real). Así la bitácora de actividad la anota en TODO evento,
// no solo en los de seguridad, sin tener que pasar la IP por cada servicio.
export interface ContextoPeticion {
  ip: string | null;
}

export const contextoPeticion = new AsyncLocalStorage<ContextoPeticion>();

export const ipActual = (): string | null => contextoPeticion.getStore()?.ip ?? null;
