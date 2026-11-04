import { describe, expect, it } from 'vitest';
import { colones, colonesExacto } from './formato.js';
import { numeroFactura, redondear } from './numero.js';

describe('numero', () => {
  it('redondea a 2 decimales', () => {
    expect(redondear(1.005 * 100)).toBe(100.5);
    expect(redondear(10.126)).toBe(10.13);
    expect(redondear(0.1 + 0.2)).toBe(0.3);
  });

  it('numera con ceros a la izquierda', () => {
    expect(numeroFactura(7)).toBe('000007');
    expect(numeroFactura(123456)).toBe('123456');
  });
});

describe('formato de colones', () => {
  it('colones redondea a enteros', () => {
    expect(colones(1500.4).replace(/\s/g, ' ')).toBe('₡1 500');
    expect(colones('2000')).toContain('₡2');
  });

  it('colonesExacto conserva céntimos y marca lo vacío', () => {
    expect(colonesExacto(null)).toBe('—');
    expect(colonesExacto('')).toBe('—');
    expect(colonesExacto(0)).toBe('₡0');
    expect(colonesExacto('10.5')).toContain('10,5');
  });
});
