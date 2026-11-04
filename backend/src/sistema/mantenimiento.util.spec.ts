import { describe, expect, it } from 'vitest';
import { esRutaDeIngreso, mensajeValido } from './mantenimiento.util.js';

describe('mensajeValido', () => {
  it('acepta un texto y lo recorta', () => {
    expect(mensajeValido('  Volvemos a las 6 pm  ')).toBe('Volvemos a las 6 pm');
  });
  it('rechaza vacío, no texto y demasiado largo', () => {
    for (const mal of ['', '   ', 5, null, undefined, 'a'.repeat(301)]) expect(() => mensajeValido(mal)).toThrow();
  });
});

describe('esRutaDeIngreso', () => {
  const patron = /^\/auth\/(login|passkey\/login)/;
  it('reconoce las rutas de ingreso, con o sin consulta', () => {
    expect(esRutaDeIngreso('/auth/login', patron)).toBe(true);
    expect(esRutaDeIngreso('/auth/login?x=1', patron)).toBe(true);
    expect(esRutaDeIngreso('/auth/passkey/login/verify', patron)).toBe(true);
  });
  it('no confunde el resto del sitio ni la entrada del portal', () => {
    for (const r of ['/auth/portal', '/vehiculos', '/', '/auth/profile']) expect(esRutaDeIngreso(r, patron)).toBe(false);
  });
});
