import { describe, expect, it } from 'vitest';
import { MantenimientoInterceptor } from './mantenimiento.interceptor.js';

const contexto = (req: object) => ({ getType: () => 'http', switchToHttp: () => ({ getRequest: () => req }) }) as never;
const siguiente = { handle: () => 'pasa' } as never;
const estado = (activo: boolean) => ({ estado: async () => ({ activo, mensaje: 'Volvemos pronto' }) }) as never;

const crear = (activo: boolean) => new MantenimientoInterceptor(estado(activo));

describe('MantenimientoInterceptor', () => {

  it('sin mantenimiento deja pasar todo', async () => {
    expect(await crear(false).intercept(contexto({ url: '/auth/login', user: { id: 1, protegido: false } }), siguiente)).toBe('pasa');
  });

  it('en mantenimiento rechaza a una cuenta común con 503 y el mensaje', async () => {
    await expect(crear(true).intercept(contexto({ url: '/clientes', user: { id: 1, protegido: false } }), siguiente)).rejects.toMatchObject({
      status: 503,
      response: { code: 'MANTENIMIENTO', message: 'Volvemos pronto' },
    });
  });

  it('en mantenimiento deja pasar a la cuenta de sistema', async () => {
    expect(await crear(true).intercept(contexto({ url: '/clientes', user: { id: 1, protegido: true } }), siguiente)).toBe('pasa');
  });

  it('en mantenimiento bloquea el ingreso, pero no la entrada del portal ni el sitio público', async () => {
    await expect(crear(true).intercept(contexto({ url: '/auth/login' }), siguiente)).rejects.toMatchObject({ status: 503 });
    expect(await crear(true).intercept(contexto({ url: '/auth/portal' }), siguiente)).toBe('pasa');
    expect(await crear(true).intercept(contexto({ url: '/publico/vehiculos' }), siguiente)).toBe('pasa');
  });
});
