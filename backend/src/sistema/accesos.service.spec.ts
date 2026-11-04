import { hashSync } from 'bcrypt';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../auth/auth.service.js';
import { AccesosService } from './accesos.service.js';

describe('AccesosService', () => {
  const montar = (filas: unknown[] = [], conteos: unknown[] = []) => {
    const consultas: Array<{ sql: string; params: unknown[] }> = [];
    const bd = {
      query: vi.fn(async (sql: string, params: unknown[]) => {
        consultas.push({ sql, params });
        return /GROUP BY/.test(sql) ? conteos : filas;
      }),
    };
    return { servicio: new AccesosService(bd as never), consultas };
  };

  it('pide solo eventos de ingreso del área de seguridad y respeta el límite', async () => {
    const { servicio, consultas } = montar();
    await servicio.listar(25);
    expect(consultas[0].params).toEqual([['login_ok', 'login_fallido', 'intento_bloqueado', 'acceso_denegado'], 25]);
    expect(consultas[0].sql).toMatch(/r\.area = 'seguridad'/);
    expect(consultas[0].sql).toMatch(/ORDER BY r\.creado_en DESC LIMIT \$2/);
  });

  it('excluye la cuenta protegida: sus ingresos y los intentos contra ella, en la lista y en el resumen', async () => {
    const { servicio, consultas } = montar();
    await servicio.listar(10);
    for (const c of consultas) {
      expect(c.sql).toMatch(/u\.protegido IS NULL OR u\.protegido = false/);
      expect(c.sql).toMatch(/NOT EXISTS \(SELECT 1 FROM usuarios p WHERE p\.protegido AND p\.id = r\.entidad_id\)/);
    }
  });

  it('entrega la forma común (resultado, usuario, ip) y el resumen de 24 h', async () => {
    const { servicio } = montar(
      [
        { id: '2', creadoEn: new Date('2026-10-29T18:05:00Z'), accion: 'login_fallido', usuario: 'x@x.cr', ip: '9.9.9.9', detalle: 'Inicio de sesión fallido con «x@x.cr»: contraseña incorrecta.' },
        { id: '1', creadoEn: new Date('2026-10-29T18:00:00Z'), accion: 'login_ok', usuario: 'pablo@x.cr', ip: '1.1.1.1', detalle: 'Inicio de sesión de «pablo@x.cr».' },
      ],
      [{ accion: 'login_ok', n: 4 }, { accion: 'login_fallido', n: 2 }],
    );
    const r = await servicio.listar(50);
    expect(r.resumen24h).toEqual({ correctos: 4, fallidos: 2, bloqueos: 0, denegados: 0 });
    expect(r.eventos.map((e) => [e.resultado, e.usuario, e.ip])).toEqual([['fallido', 'x@x.cr', '9.9.9.9'], ['ok', 'pablo@x.cr', '1.1.1.1']]);
  });
});

describe('AuthService: anota el ingreso correcto', () => {
  const montar = (protegido: boolean) => {
    const usuario = { id: 'u1', nombre: 'Pablo', email: 'pablo@x.cr', rol: 'administrador', protegido, activo: true, tokenVersion: 0, passwordHash: hashSync('clave-segura-123', 4), permisos: [] };
    const usuarios = { buscarPorEmailConPermisos: vi.fn(async () => usuario), registrarAcceso: vi.fn(async () => undefined), permisosBaseDeRol: vi.fn(async () => []) };
    const actividad = { registrarSeguridad: vi.fn(async () => undefined) };
    const jwt = { signAsync: vi.fn(async () => 'token') };
    const servicio = new AuthService(usuarios as never, jwt as never, actividad as never, { get: () => undefined } as never);
    return { servicio, actividad };
  };

  it('para una cuenta normal deja un evento login_ok con su IP', async () => {
    const { servicio, actividad } = montar(false);
    await servicio.login('pablo@x.cr', 'clave-segura-123', '5.5.5.5');
    expect(actividad.registrarSeguridad).toHaveBeenCalledWith(expect.objectContaining({ accion: 'login_ok', area: 'seguridad', ip: '5.5.5.5', usuarioId: 'u1', descripcion: 'Inicio de sesión de «pablo@x.cr».' }));
  });

  it('para la cuenta protegida (administrador del sistema) NO deja ningún rastro visible', async () => {
    const { servicio, actividad } = montar(true);
    await servicio.login('pablo@x.cr', 'clave-segura-123', '5.5.5.5');
    expect(actividad.registrarSeguridad).not.toHaveBeenCalled();
  });

  it('un intento con la contraseña equivocada no cuenta como ingreso correcto', async () => {
    const { servicio, actividad } = montar(false);
    await expect(servicio.login('pablo@x.cr', 'mala', '5.5.5.5')).rejects.toThrow();
    expect(actividad.registrarSeguridad).not.toHaveBeenCalledWith(expect.objectContaining({ accion: 'login_ok' }));
  });
});
