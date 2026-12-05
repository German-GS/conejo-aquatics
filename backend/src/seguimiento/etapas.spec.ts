import { describe, expect, it } from 'vitest';
import { esActiva, esEtapa, siguienteEtapa, validarAvance } from './etapas.js';

describe('secuencia de etapas', () => {
  it('avanza en orden: recibido → preparación → listo → en camino → enviado', () => {
    expect(siguienteEtapa('recibido')).toBe('preparacion');
    expect(siguienteEtapa('preparacion')).toBe('listo_envio');
    expect(siguienteEtapa('listo_envio')).toBe('en_camino');
    expect(siguienteEtapa('en_camino')).toBe('enviado');
  });

  it('el último paso (recibido firmado o entregado) no lo marca el tablero', () => {
    expect(siguienteEtapa('enviado')).toBeNull();
    expect(siguienteEtapa('confirmado')).toBeNull();
    expect(siguienteEtapa('cancelado')).toBeNull();
  });

  it('solo las etapas intermedias están activas', () => {
    expect(esActiva('recibido')).toBe(true);
    expect(esActiva('enviado')).toBe(true);
    expect(esActiva('confirmado')).toBe(false);
    expect(esActiva('cancelado')).toBe(false);
  });
});

describe('validarAvance', () => {
  it('acepta solo el paso siguiente', () => {
    expect(() => validarAvance('recibido', 'preparacion')).not.toThrow();
    expect(() => validarAvance('listo_envio', 'en_camino')).not.toThrow();
  });

  it('no permite saltar pasos ni retroceder', () => {
    expect(() => validarAvance('recibido', 'listo_envio')).toThrow(/solo se puede pasar a «En preparación»/);
    expect(() => validarAvance('en_camino', 'listo_envio')).toThrow();
    expect(() => validarAvance('enviado', 'en_camino')).toThrow();
  });

  it('no deja marcar recibido firmado ni cancelar desde el tablero', () => {
    expect(() => validarAvance('enviado', 'confirmado')).toThrow();
    expect(() => validarAvance('recibido', 'cancelado')).toThrow();
  });

  it('un pedido cerrado no se mueve', () => {
    expect(() => validarAvance('confirmado', 'enviado')).toThrow(/ya no se puede avanzar/);
    expect(() => validarAvance('cancelado', 'recibido')).toThrow(/ya no se puede avanzar/);
  });
});

describe('esEtapa', () => {
  it('reconoce solo etapas válidas', () => {
    expect(esEtapa('en_camino')).toBe(true);
    expect(esEtapa('entregado')).toBe(false);
    expect(esEtapa('')).toBe(false);
  });
});
