import { describe, expect, it, vi } from 'vitest';
import { ActividadService } from '../actividad/actividad.service.js';
import { UsuariosService } from '../usuarios/usuarios.service.js';
import { ConexionesService } from './conexiones.service.js';

// La cuenta protegida (administrador del sistema que usa el Panel Conejo) no debe verse en ninguna lista
// de personas: los demás administradores no la ven, ni en Personal ni en el filtro de la bitácora.

describe('invisibilidad de la cuenta protegida', () => {
  it('«Conexiones» la excluye desde la consulta', async () => {
    const consultas: string[] = [];
    const bd = { query: vi.fn(async (sql: string) => { consultas.push(sql); return []; }) };
    await new ConexionesService(bd as never).listar();
    expect(consultas[0]).toMatch(/WHERE NOT protegido/);
  });

  it('la lista de usuarios (Personal) solo pide cuentas no protegidas', async () => {
    const repo = { find: vi.fn(async () => []) };
    await new UsuariosService(repo as never, {} as never, {} as never, {} as never).listar();
    expect(repo.find).toHaveBeenCalledWith(expect.objectContaining({ where: { protegido: false } }));
  });

  it('el filtro de usuarios de la bitácora no incluye a la cuenta protegida', async () => {
    const llamadas: string[] = [];
    const qb: Record<string, unknown> = {};
    for (const m of ['leftJoin', 'select', 'addSelect', 'where', 'andWhere', 'groupBy', 'orderBy']) {
      qb[m] = (...a: unknown[]) => { llamadas.push(`${m}:${a.join(',')}`); return qb; };
    }
    qb.getRawMany = async () => [];
    const repo = { createQueryBuilder: () => qb };
    await new ActividadService(repo as never, {} as never).usuarios();
    expect(llamadas.join(' | ')).toContain('leftJoin:r.usuario,u');
    expect(llamadas.join(' | ')).toContain('(u.protegido IS NULL OR u.protegido = false)');
  });
});
