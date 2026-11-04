import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { ConexionesService, describirDispositivo } from './conexiones.service.js';
import { MetricasService, percentil } from './metricas.service.js';
import { MonitorService } from './monitor.service.js';
import { SaludService } from './salud.service.js';

// Base de datos de mentira: responde según el texto de la consulta.
function bd(respuestas: Array<[RegExp, unknown]>) {
  return { query: vi.fn(async (sql: string) => respuestas.find(([re]) => re.test(sql))?.[1] ?? []) };
}
const bdMetricas = () =>
  bd([
    [/FROM registro_actividad/, [{ accion: 'login_fallido', n: 3 }, { accion: 'intento_bloqueado', n: 1 }]],
    [/FROM usuarios WHERE ultimo_acceso/, [{ n: 2 }]],
  ]);

describe('MetricasService', () => {
  it('cuenta peticiones, errores 4xx/5xx y latencia', async () => {
    const m = new MetricasService(bdMetricas() as never);
    m.registrarPeticion(10, 200, 'administrador', 'GET', '/inventario');
    m.registrarPeticion(30, 201, 'administrador', 'POST', '/facturas');
    m.registrarPeticion(20, 404, 'vendedor', 'GET', '/x');
    m.registrarPeticion(40, 500, 'vendedor', 'GET', '/y');
    const r = await m.instantanea(60);
    expect(r.http.peticiones).toBe(4);
    expect(r.http.errores4xx).toBe(1);
    expect(r.http.errores5xx).toBe(1);
    expect(r.http.tasaError5xx).toBe(25);
    expect(r.http.rttPromedioMs).toBe(25);
    expect(r.serie).toHaveLength(60);
    expect(r.serie.at(-1)?.req).toBe(4);
  });

  it('separa por perfil: cambios, consultas y errores o denegados', async () => {
    const m = new MetricasService(bdMetricas() as never);
    m.registrarPeticion(5, 200, 'administrador', 'GET', '/a');
    m.registrarPeticion(5, 200, 'administrador', 'POST', '/b');
    m.registrarPeticion(5, 200, 'administrador', 'PATCH', '/c');
    m.registrarPeticion(5, 403, '', 'GET', '/d');
    const { privilegios } = await m.instantanea(60);
    expect(privilegios.porRol.find((r) => r.rol === 'administrador')).toMatchObject({ escrituras: 2, lecturas_sensibles: 1, errores: 0 });
    expect(privilegios.porRol.find((r) => r.rol === 'sin sesión')).toMatchObject({ errores: 1 });
    expect(privilegios.denegados).toBe(1);
  });

  it('un 403 a la consola de Sistema cuenta como intento a un área restringida; uno a otra ruta, no', async () => {
    const m = new MetricasService(bdMetricas() as never);
    m.registrarPeticion(5, 403, 'vendedor', 'GET', '/sistema/estado');
    m.registrarPeticion(5, 403, 'vendedor', 'GET', '/contabilidad/mayor');
    m.registrarPeticion(5, 401, '', 'GET', '/sistema/estado');
    const { privilegios } = await m.instantanea(60);
    expect(privilegios.intentosAreaRestringida).toBe(1);
    expect(privilegios.denegados).toBe(3);
  });

  it('los inicios salen de la bitácora de seguridad y del último acceso de las cuentas', async () => {
    const m = new MetricasService(bdMetricas() as never);
    const { inicios } = await m.instantanea(60);
    expect(inicios).toMatchObject({ correctos: 2, fallidos: 3, bloqueos: 1 });
  });

  it('entrega la misma forma que Conejo Blanco (lo que lee el panel)', async () => {
    const m = new MetricasService(bdMetricas() as never);
    const r = await m.instantanea(15);
    expect(r).toEqual(expect.objectContaining({ desde: expect.any(String), pasoMin: 1, serie: expect.any(Array), ahora: expect.any(Object), http: expect.any(Object), inicios: expect.any(Object), privilegios: expect.any(Object) }));
    expect(Object.keys(r.ahora)).toEqual(expect.arrayContaining(['cpu', 'cpus', 'cargaPromedio', 'ram', 'disco', 'swap', 'rttBdMs']));
    expect(Object.keys(r.serie[0])).toEqual(expect.arrayContaining(['t', 'cpu', 'ram', 'rtt', 'p95', 'req', 'e4', 'e5']));
  });

  it('limita la ventana y ajusta el paso del gráfico', async () => {
    const m = new MetricasService(bdMetricas() as never);
    expect((await m.instantanea(1)).ventanaMin).toBe(5);
    expect((await m.instantanea(99999)).ventanaMin).toBe(1440);
    expect((await m.instantanea(360)).pasoMin).toBe(5);
    expect((await m.instantanea(1440)).pasoMin).toBe(15);
  });

  it('percentil', () => {
    expect(percentil([], 95)).toBe(0);
    expect(percentil([1, 2, 3, 4, 100], 95)).toBe(100);
  });
});

describe('ConexionesService', () => {
  const ahora = Date.parse('2026-10-29T18:00:00Z');
  const hace = (min: number) => new Date(ahora - min * 60_000);
  const fila = (o: object) => ({ id: 'x', nombre: 'N', email: 'e@x.cr', rol: 'vendedor', activo: true, ultimo_acceso: null, ultima_actividad: null, ultima_ip: null, ultimo_dispositivo: null, ...o });

  it('en línea = actividad en los últimos 5 minutos; una cuenta desactivada nunca lo está', async () => {
    const s = new ConexionesService(bd([[/FROM usuarios/, [
      fila({ id: 'a', nombre: 'Ana', ultima_actividad: hace(2) }),
      fila({ id: 'b', nombre: 'Beto', ultima_actividad: hace(6) }),
      fila({ id: 'c', nombre: 'Cami', ultima_actividad: hace(1), activo: false }),
      fila({ id: 'd', nombre: 'Dani' }),
    ]]]) as never);
    const r = await s.listar(ahora);
    expect(r.enLinea).toBe(1);
    expect(r.total).toBe(3);
    expect(Object.fromEntries(r.cuentas.map((c) => [c.nombre, c.enLinea]))).toEqual({ Ana: true, Beto: false, Cami: false, Dani: false });
  });

  it('ordena: en línea primero, luego activas, luego la más reciente', async () => {
    const s = new ConexionesService(bd([[/FROM usuarios/, [
      fila({ nombre: 'Vieja', ultima_actividad: hace(600) }),
      fila({ nombre: 'Apagada', activo: false, ultima_actividad: hace(1) }),
      fila({ nombre: 'Conectada', ultima_actividad: hace(1) }),
      fila({ nombre: 'Reciente', ultima_actividad: hace(30) }),
    ]]]) as never);
    expect((await s.listar(ahora)).cuentas.map((c) => c.nombre)).toEqual(['Conectada', 'Reciente', 'Vieja', 'Apagada']);
  });

  it('describe el dispositivo y entrega las fechas como texto ISO', async () => {
    const s = new ConexionesService(bd([[/FROM usuarios/, [fila({ ultimo_acceso: hace(10), ultima_actividad: hace(1), ultimo_dispositivo: 'Mozilla/5.0 (Macintosh; Intel Mac OS X) AppleWebKit Chrome/120 Safari/537', ultima_ip: '::1' })]]]) as never);
    const [c] = (await s.listar(ahora)).cuentas;
    expect(c.dispositivo).toBe('Chrome en Mac');
    expect(c.ultimaActividad).toBe(hace(1).toISOString());
    expect(c.ultimoAcceso).toBe(hace(10).toISOString());
  });

  it('describirDispositivo', () => {
    expect(describirDispositivo(null)).toBe('');
    expect(describirDispositivo('Mozilla/5.0 (iPhone; CPU iPhone OS) Safari/604')).toBe('Safari en iPhone');
    expect(describirDispositivo('curl/8.0')).toBe('Navegador');
  });
});

describe('MonitorService', () => {
  function peticion(ruta: string, { estado = 200, metodo = 'GET', user }: { estado?: number; metodo?: string; user?: object } = {}) {
    const res = Object.assign(new EventEmitter(), { statusCode: estado });
    const req = { originalUrl: ruta, url: ruta, method: metodo, ip: '1.2.3.4', headers: { 'user-agent': 'UA' }, user };
    return { req, res };
  }
  function montar() {
    const metricas = { registrarPeticion: vi.fn() };
    const datos = { query: vi.fn(async () => []) };
    const monitor = new MonitorService(metricas as never, datos as never);
    const mw = monitor.middleware();
    const pasar = (p: ReturnType<typeof peticion>) => {
      const next = vi.fn();
      mw(p.req as never, p.res as never, next);
      p.res.emit('finish');
      return next;
    };
    return { metricas, datos, pasar };
  }

  it('deja pasar la petición y la cuenta al terminar la respuesta', () => {
    const { metricas, pasar } = montar();
    const next = pasar(peticion('/inventario?x=1', { user: { id: 'u1', rol: 'administrador' } }));
    expect(next).toHaveBeenCalledOnce();
    expect(metricas.registrarPeticion).toHaveBeenCalledWith(expect.any(Number), 200, 'administrador', 'GET', '/inventario');
  });

  it('no cuenta las consultas del propio panel ni OPTIONS ni /uploads ni /', () => {
    const { metricas, pasar } = montar();
    for (const r of ['/sistema/metricas?minutos=60', '/sistema/salud', '/sistema/conexiones', '/sistema/integridad/ejecutar', '/uploads/a.png', '/']) pasar(peticion(r, { user: { id: 'u1', rol: 'administrador' } }));
    pasar(peticion('/inventario', { metodo: 'OPTIONS' }));
    expect(metricas.registrarPeticion).not.toHaveBeenCalled();
  });

  it('las consultas RECHAZADAS al panel sí cuentan: son intentos de acceso a un área del sistema', () => {
    const { metricas, pasar } = montar();
    pasar(peticion('/sistema/salud', { estado: 403, user: { id: 'u9', rol: 'vendedor' } }));
    pasar(peticion('/sistema/metricas', { estado: 401 }));
    expect(metricas.registrarPeticion).toHaveBeenCalledTimes(2);
    expect(metricas.registrarPeticion).toHaveBeenCalledWith(expect.any(Number), 403, 'vendedor', 'GET', '/sistema/salud');
  });

  it('anota la presencia de la cuenta autenticada, una vez por minuto', () => {
    const { datos, pasar } = montar();
    const p = () => peticion('/inventario', { user: { id: 'u1', rol: 'administrador' } });
    pasar(p()); pasar(p()); pasar(p());
    expect(datos.query).toHaveBeenCalledTimes(1);
    expect(datos.query).toHaveBeenCalledWith(expect.stringContaining('ultima_actividad'), ['u1', '1.2.3.4', 'UA']);
  });

  it('no anota presencia sin sesión ni cuando el servidor falló (5xx)', () => {
    const { datos, pasar } = montar();
    pasar(peticion('/publico/catalogo'));
    pasar(peticion('/inventario', { estado: 500, user: { id: 'u2', rol: 'administrador' } }));
    expect(datos.query).not.toHaveBeenCalled();
  });

  it('si anotar la presencia falla, la petición no se ve afectada', async () => {
    const metricas = { registrarPeticion: vi.fn() };
    const datos = { query: vi.fn(() => Promise.reject(new Error('bd caída'))) };
    const mw = new MonitorService(metricas as never, datos as never).middleware();
    const p = peticion('/inventario', { user: { id: 'u3', rol: 'administrador' } });
    const next = vi.fn();
    mw(p.req as never, p.res as never, next);
    expect(() => p.res.emit('finish')).not.toThrow();
    await Promise.resolve();
    expect(next).toHaveBeenCalledOnce();
  });
});

describe('SaludService.verificarIntegridad', () => {
  const conc = (concepto: string, cuadra: boolean, informativo = false, diferencia = 0) => ({ concepto, cuadra, informativo, diferencia });

  it('todo cuadra: ok, y las conciliaciones informativas no cuentan como reglas', async () => {
    const s = new SaludService(bd([]) as never, { conciliaciones: async () => [conc('Caja', true), conc('Ventas', true), conc('Inventario', false, true, 50)] } as never);
    const r = await s.verificarIntegridad('manual');
    expect(r).toMatchObject({ ok: true, total: 2, fallas: [], origen: 'manual' });
  });

  it('una regla con diferencia es una falla con su título', async () => {
    const s = new SaludService(bd([]) as never, { conciliaciones: async () => [conc('Caja', true), conc('Ventas', false, false, 12.5)] } as never);
    const r = await s.verificarIntegridad('automática');
    expect(r.ok).toBe(false);
    expect(r.total).toBe(2);
    expect(r.fallas).toEqual([{ codigo: 'Ventas', titulo: 'Ventas: diferencia de 12.5', cantidadProblemas: 1 }]);
  });

  it('el reporte reutiliza la verificación reciente en vez de recalcularla', async () => {
    const conciliaciones = vi.fn(async () => [conc('Caja', true)]);
    const datos = bd([[/SHOW server_version/, [{ server_version: '15.3 (Debian)' }]], [/usuarios_activos/, [{ usuarios_activos: 4, asientos: 9 }]], [/DISTINCT usuario_id/, [{ usuarios: 2, escrituras: 7 }]]]);
    const s = new SaludService(datos as never, { conciliaciones } as never);
    const a = await s.reporte();
    await s.reporte();
    expect(conciliaciones).toHaveBeenCalledOnce();
    expect(a).toMatchObject({ baseDatos: { ok: true, version: 'PostgreSQL 15.3' }, cuentas: { usuarios_activos: 4, asientos: 9 }, actividad24h: { usuarios: 2, escrituras: 7 } });
    expect(a.integridad?.ok).toBe(true);
  });
});
