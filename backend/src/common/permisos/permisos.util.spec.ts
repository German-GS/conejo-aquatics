import { describe, expect, it } from 'vitest';
import { Permiso } from '../enums/permiso.enum.js';
import { Rol } from '../enums/rol.enum.js';
import { permisosEfectivos } from './permisos.util.js';

describe('permisosEfectivos', () => {
  it('el Administrador siempre tiene todos, aunque le pasen ajustes', () => {
    const p = permisosEfectivos(Rol.ADMINISTRADOR, [{ permiso: Permiso.INFORMES_VER, concedido: false }]);
    expect(p.size).toBe(Object.values(Permiso).length);
  });

  it('sin ajustes usa los de fábrica del perfil', () => {
    const p = permisosEfectivos(Rol.VENDEDOR);
    expect(p.has(Permiso.FACTURACION_GESTIONAR)).toBe(true);
    expect(p.has(Permiso.INVENTARIO_ELIMINAR)).toBe(false);
  });

  it('el perfil ajustado reemplaza al de fábrica y los ajustes por persona van encima', () => {
    const perfil = [Permiso.INFORMES_VER];
    const p = permisosEfectivos(Rol.VENDEDOR, [{ permiso: Permiso.POS_VENDER, concedido: true }], perfil);
    expect([...p].sort()).toEqual([Permiso.INFORMES_VER, Permiso.POS_VENDER].sort());
    const sin = permisosEfectivos(Rol.VENDEDOR, [{ permiso: Permiso.INFORMES_VER, concedido: false }], perfil);
    expect(sin.size).toBe(0);
  });
});
