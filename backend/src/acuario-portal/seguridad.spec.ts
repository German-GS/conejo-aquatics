import { describe, expect, it } from 'vitest';
import {
  codigoVerificacion,
  estadoLiquidacion,
  firmaDesdeDataUrl,
  generarToken,
  hashDocumento,
  hashToken,
  tokenValido,
} from './seguridad.js';

const PNG_MINIMO = 'data:image/png;base64,' + Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]).toString('base64');

describe('tokens del acuario', () => {
  it('genera tokens de 43 caracteres que pasan el formato', () => {
    const { token } = generarToken();
    expect(token).toHaveLength(43);
    expect(tokenValido(token)).toBe(true);
  });

  it('guarda solo el hash, no el token', () => {
    const { token, hash } = generarToken();
    expect(hash).not.toBe(token);
    expect(hash).toBe(hashToken(token));
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('rechaza formatos raros antes de tocar la base', () => {
    expect(tokenValido('corto')).toBe(false);
    expect(tokenValido('../../etc/passwd')).toBe(false);
    expect(tokenValido('a'.repeat(43) + '?x=1')).toBe(false);
  });

  it('dos tokens nunca salen iguales', () => {
    expect(generarToken().token).not.toBe(generarToken().token);
  });
});

describe('estado de la liquidación', () => {
  const ahora = new Date('2026-12-10T12:00:00Z');
  const enDias = (d: number) => new Date(ahora.getTime() + d * 86_400_000);

  it('pendiente mientras no venza ni se firme', () => {
    expect(estadoLiquidacion({ revocadoEn: null, firmadoEn: null, expiraEn: enDias(5) }, ahora)).toBe('pendiente');
  });

  it('vencida cuando pasa la fecha de expiración', () => {
    expect(estadoLiquidacion({ revocadoEn: null, firmadoEn: null, expiraEn: enDias(-1) }, ahora)).toBe('vencida');
  });

  it('firmada gana sobre vencida (firmó a tiempo)', () => {
    expect(estadoLiquidacion({ revocadoEn: null, firmadoEn: enDias(-2), expiraEn: enDias(-1) }, ahora)).toBe('firmada');
  });

  it('revocada gana sobre todo', () => {
    expect(estadoLiquidacion({ revocadoEn: enDias(-3), firmadoEn: enDias(-2), expiraEn: enDias(5) }, ahora)).toBe('revocada');
  });
});

describe('firma dibujada', () => {
  it('acepta PNG en base64 y devuelve los bytes', () => {
    const bytes = firmaDesdeDataUrl(PNG_MINIMO);
    expect(bytes[0]).toBe(0x89);
  });

  it('rechaza otros formatos', () => {
    expect(() => firmaDesdeDataUrl('data:image/jpeg;base64,AAAA')).toThrow(/Dibujá la firma/);
    expect(() => firmaDesdeDataUrl('texto cualquiera')).toThrow(/Dibujá la firma/);
  });

  it('rechaza firmas vacías y demasiado grandes', () => {
    expect(() => firmaDesdeDataUrl('data:image/png;base64,')).toThrow(/Dibujá la firma/);
    const grande = 'data:image/png;base64,' + Buffer.alloc(200_001, 1).toString('base64');
    expect(() => firmaDesdeDataUrl(grande)).toThrow(/demasiado grande/);
  });
});

describe('documento congelado', () => {
  it('el mismo contenido da el mismo hash y cambiar un monto lo cambia', () => {
    const datos = { hasta: '2026-12-10', saldoCierre: { neto: 1500 } };
    expect(hashDocumento(datos)).toBe(hashDocumento({ hasta: '2026-12-10', saldoCierre: { neto: 1500 } }));
    expect(hashDocumento(datos)).not.toBe(hashDocumento({ hasta: '2026-12-10', saldoCierre: { neto: 1501 } }));
  });

  it('el código de verificación usa 12 caracteres en bloques de 4', () => {
    expect(codigoVerificacion('abcdef0123456789' + '0'.repeat(48))).toBe('ABCD-EF01-2345');
  });
});
