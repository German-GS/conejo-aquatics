import { Controller, Get, Post, type INestApplication } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MantenimientoInterceptor } from './mantenimiento.interceptor.js';
import { MantenimientoService } from './mantenimiento.service.js';

// Comprueba la conexión real con Nest: el interceptor registrado como APP_INTERCEPTOR responde 503 con el código
// MANTENIMIENTO (lo que esperan las pantallas) y deja pasar lo que debe.
@Controller()
class Prueba {
  @Get('publico/x') publico() { return { ok: true }; }
  @Post('auth/login') login() { return { ok: true }; }
  @Post('auth/portal') portal() { return { ok: true }; }
}

describe('Mantenimiento (integración)', () => {
  let app: INestApplication;
  const estado = { activo: false, mensaje: 'Volvemos pronto' };

  beforeAll(async () => {
    const m = await Test.createTestingModule({
      controllers: [Prueba],
      providers: [
        { provide: MantenimientoService, useValue: { estado: async () => estado } },
        { provide: APP_INTERCEPTOR, useClass: MantenimientoInterceptor },
      ],
    }).compile();
    app = m.createNestApplication();
    await app.init();
  });
  afterAll(async () => { await app.close(); });

  it('sin mantenimiento todo responde normal', async () => {
    estado.activo = false;
    await request(app.getHttpServer()).post('/auth/login').expect(201);
  });

  it('en mantenimiento el ingreso responde 503 con código y mensaje; el sitio público y el portal siguen', async () => {
    estado.activo = true;
    const r = await request(app.getHttpServer()).post('/auth/login').expect(503);
    expect(r.body).toMatchObject({ statusCode: 503, code: 'MANTENIMIENTO', message: 'Volvemos pronto' });
    await request(app.getHttpServer()).get('/publico/x').expect(200);
    await request(app.getHttpServer()).post('/auth/portal').expect(201);
  });
});
