import { describe, expect, it, vi } from 'vitest';
import type { EntityManager } from 'typeorm';
import { UbicacionesService } from './ubicaciones.service.js';

// Solo la lógica de aplicar(): el resto del servicio habla con la base.
function servicioCon(cantidadActual: number | null) {
  const query = vi.fn(async (sql: string, _params?: unknown[]): Promise<unknown[]> => {
    if (sql.includes('FOR UPDATE')) return cantidadActual === null ? [] : [{ cantidad: cantidadActual }];
    return [];
  });
  const manager = { query } as unknown as EntityManager;
  const servicio = new UbicacionesService({} as never, {} as never, {} as never, {} as never);
  const contexto = { nombreItem: 'Alimento', nombreUbicacion: 'Local' };
  return { servicio, manager, query, contexto };
}

describe('UbicacionesService.aplicar', () => {
  it('rechaza una salida mayor a lo que hay, sin tocar la fila', async () => {
    const { servicio, manager, query, contexto } = servicioCon(2);
    await expect(servicio.aplicar(manager, 'item', 'ub', -3, contexto)).rejects.toThrow(/Stock insuficiente/);
    expect(query.mock.calls.some(([sql]) => String(sql).startsWith('UPDATE'))).toBe(false);
  });

  it('rechaza una salida de una ubicación sin filas', async () => {
    const { servicio, manager, contexto } = servicioCon(null);
    await expect(servicio.aplicar(manager, 'item', 'ub', -1, contexto)).rejects.toThrow(/disponible: 0/);
  });

  it('descuenta cuando alcanza, con la cantidad exacta', async () => {
    const { servicio, manager, query, contexto } = servicioCon(5);
    await servicio.aplicar(manager, 'item', 'ub', -5, contexto);
    const update = query.mock.calls.find(([sql]) => String(sql).startsWith('UPDATE'));
    expect(update?.[1]).toEqual(['item', 'ub', -5]);
  });

  it('suma con upsert cuando el delta es positivo', async () => {
    const { servicio, manager, query, contexto } = servicioCon(null);
    await servicio.aplicar(manager, 'item', 'ub', 4, contexto);
    const insert = query.mock.calls.find(([sql]) => String(sql).includes('ON CONFLICT'));
    expect(insert?.[1]).toEqual(['item', 'ub', 4]);
  });

  it('no hace nada con delta 0', async () => {
    const { servicio, manager, query, contexto } = servicioCon(5);
    await servicio.aplicar(manager, 'item', 'ub', 0, contexto);
    expect(query).not.toHaveBeenCalled();
  });
});
