import type { Existencia, PuntoRetiro } from "@/lib/api";

// itemId → (puntoId → disponible). Solo trae lo que de verdad se puede retirar en cada punto.
export type MapaExistencias = Map<string, Map<string, number>>;

export function armarMapa(filas: Existencia[]): MapaExistencias {
  const mapa: MapaExistencias = new Map();
  for (const f of filas) {
    const porPunto = mapa.get(f.itemId) ?? new Map<string, number>();
    porPunto.set(f.ubicacionId, f.disponible);
    mapa.set(f.itemId, porPunto);
  }
  return mapa;
}

// El local principal: donde se retira por defecto.
export function puntoPrincipal(puntos: PuntoRetiro[]): PuntoRetiro | undefined {
  return puntos.find((p) => p.esPrincipal) ?? puntos[0];
}

// Puntos donde hay existencias de un producto, con el local primero.
export function puntosConStock(mapa: MapaExistencias, itemId: string, puntos: PuntoRetiro[]): PuntoRetiro[] {
  const porPunto = mapa.get(itemId);
  if (!porPunto) return [];
  return puntos.filter((p) => (porPunto.get(p.id) ?? 0) > 0);
}
