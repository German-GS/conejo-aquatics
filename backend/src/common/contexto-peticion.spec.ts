import { describe, expect, it } from 'vitest';
import { contextoPeticion, ipActual } from './contexto-peticion.js';

describe('contextoPeticion', () => {
  it('sin petición en curso no hay IP', () => {
    expect(ipActual()).toBeNull();
  });
  it('la IP de la petición llega a lo que se haga después, aunque sea asíncrono', async () => {
    const r = await contextoPeticion.run({ ip: '201.1.2.3' }, async () => {
      await new Promise((ok) => setTimeout(ok, 5));
      return ipActual();
    });
    expect(r).toBe('201.1.2.3');
  });
  it('dos peticiones a la vez no se mezclan', async () => {
    const leer = (ip: string, ms: number) => contextoPeticion.run({ ip }, async () => { await new Promise((ok) => setTimeout(ok, ms)); return ipActual(); });
    expect(await Promise.all([leer('1.1.1.1', 20), leer('2.2.2.2', 5)])).toEqual(['1.1.1.1', '2.2.2.2']);
  });
});
