import { describe, expect, it } from 'vitest';
import { aCsv, aFechaIso, rangoValido, valorDeCelda, type Columna } from './datos.util.js';

describe('rangoValido', () => {
  it('sin fechas: el último año hasta hoy', () => {
    expect(rangoValido(undefined, undefined, '2026-11-03')).toEqual({ desde: '2025-11-04', hasta: '2026-11-03' });
  });
  it('acepta fechas reales, corrige un rango al revés y rechaza fechas imposibles', () => {
    expect(rangoValido('2026-09-01', '2026-10-31', '2026-11-03')).toEqual({ desde: '2026-09-01', hasta: '2026-10-31' });
    expect(rangoValido('2026-10-31', '2026-09-01', '2026-11-03')).toEqual({ desde: '2026-09-01', hasta: '2026-10-31' });
    expect(rangoValido('2026-02-31', 'ayer', '2026-11-03')).toEqual({ desde: '2025-11-04', hasta: '2026-11-03' });
  });
  it('limita a 5 años', () => {
    expect(rangoValido('2000-01-01', '2026-11-03', '2026-11-03').desde).toBe('2021-11-04');
  });
});

describe('aFechaIso y valorDeCelda', () => {
  const c = (tipo: Columna['tipo']): Columna => ({ clave: 'x', titulo: 'X', tipo });
  it('fechas en AAAA-MM-DD, sea Date (hora local) o texto con hora', () => {
    expect(aFechaIso(new Date(2026, 9, 30))).toBe('2026-10-30');
    expect(aFechaIso('2026-10-30T00:00:00.000Z')).toBe('2026-10-30');
    expect(aFechaIso(null)).toBe('');
  });
  it('números con punto decimal y dos decimales; enteros sin decimales; vacíos como nulo', () => {
    expect(valorDeCelda(c('numero'), '1250000.5')).toBe(1250000.5);
    expect(valorDeCelda(c('numero'), '10.456')).toBe(10.46);
    expect(valorDeCelda(c('entero'), '7.9')).toBe(7);
    expect(valorDeCelda(c('texto'), null)).toBeNull();
    expect(valorDeCelda(c('texto'), '')).toBeNull();
  });
  it('booleanos desde lo que entrega Postgres', () => {
    for (const v of [true, 't', 'true', 1, '1']) expect(valorDeCelda(c('booleano'), v)).toBe(true);
    for (const v of [false, 'f', 'false', 0]) expect(valorDeCelda(c('booleano'), v)).toBe(false);
  });
});

describe('aCsv', () => {
  const cols: Columna[] = [
    { clave: 'numero_factura', titulo: 'Factura', tipo: 'entero' },
    { clave: 'fecha', titulo: 'Fecha', tipo: 'fecha' },
    { clave: 'cliente', titulo: 'Cliente', tipo: 'texto' },
    { clave: 'total', titulo: 'Total', tipo: 'numero' },
    { clave: 'historica', titulo: 'Histórica', tipo: 'booleano' },
  ];
  it('una sola fila de encabezados con las claves, y una fila por registro', () => {
    const csv = aCsv(cols, [{ numero_factura: 63, fecha: '2026-10-30', cliente: 'Ana', total: '55000.00', historica: true }]);
    expect(csv).toBe('﻿"numero_factura","fecha","cliente","total","historica"\r\n63,"2026-10-30","Ana",55000,1');
  });
  it('escapa comillas, deja vacíos los nulos y protege de fórmulas', () => {
    const csv = aCsv(cols, [{ numero_factura: 1, fecha: null, cliente: 'Café "Ñ"', total: null, historica: false }, { numero_factura: 2, fecha: '2026-01-01', cliente: '=SUMA(A1)', total: 5, historica: false }]);
    const lineas = csv.split('\r\n');
    expect(lineas[1]).toBe('1,,"Café ""Ñ""",,0');
    expect(lineas[2]).toBe('2,"2026-01-01","\'=SUMA(A1)",5,0');
  });
  it('sin filas deja solo los encabezados', () => {
    expect(aCsv(cols, []).split('\r\n')).toHaveLength(1);
  });
});
