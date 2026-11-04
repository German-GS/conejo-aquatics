import { fechaHoyCostaRica, sumarDias } from '../common/util/fecha.js';

// Tablas «ordenadas» para llevar los datos a Power BI, Excel u otra herramienta: una tabla por tema, una fila por
// registro, una sola fila de encabezados, fechas como AAAA-MM-DD y números sin símbolos ni separador de miles.

export type TipoColumna = 'texto' | 'entero' | 'numero' | 'fecha' | 'booleano';

export interface Columna {
  clave: string; // nombre técnico estable (minúsculas con guion bajo): es el encabezado del archivo
  titulo: string; // nombre legible, para la pantalla
  tipo: TipoColumna;
}

export type Fila = Record<string, unknown>;

export interface RangoFechas {
  desde: string;
  hasta: string;
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const esFechaReal = (f: string) => FECHA.test(f) && !Number.isNaN(Date.parse(`${f}T00:00:00Z`)) && new Date(`${f}T00:00:00Z`).toISOString().slice(0, 10) === f;

// Sin fechas: el último año. Un rango al revés se corrige; el máximo es de 5 años.
export function rangoValido(desde?: string, hasta?: string, hoy = fechaHoyCostaRica()): RangoFechas {
  let h = hasta && esFechaReal(hasta) ? hasta : hoy;
  let d = desde && esFechaReal(desde) ? desde : sumarDias(h, -364);
  if (d > h) [d, h] = [h, d];
  const minimo = sumarDias(h, -365 * 5);
  if (d < minimo) d = minimo;
  return { desde: d, hasta: h };
}

// Fecha de la base de datos (Date o texto) → «AAAA-MM-DD». Las fechas sin hora (tipo `date`) llegan a las 00:00 locales.
export function aFechaIso(v: unknown): string {
  if (v === null || v === undefined || v === '') return '';
  if (v instanceof Date) {
    const y = v.getFullYear();
    const m = String(v.getMonth() + 1).padStart(2, '0');
    const d = String(v.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(v).slice(0, 10);
}

// El valor ya listo para escribirse en un archivo: números como números (punto decimal), booleanos como 1/0 en el
// CSV, fechas en AAAA-MM-DD.
export function valorDeCelda(c: Columna, v: unknown): string | number | boolean | null {
  if (v === null || v === undefined || v === '') return null;
  switch (c.tipo) {
    case 'entero': return Math.trunc(Number(v));
    case 'numero': return Math.round(Number(v) * 100) / 100;
    case 'fecha': return aFechaIso(v);
    case 'booleano': return v === true || v === 't' || v === 'true' || v === 1 || v === '1';
    default: return String(v);
  }
}

const escapar = (s: string) => `"${s.replace(/"/g, '""')}"`;

// CSV listo para abrir en Excel y Power BI: con marca UTF-8 (BOM) para las tildes, saltos de línea CRLF y texto
// entre comillas. Un texto que empieza con = + - @ lleva un apóstrofo delante para que Excel no lo tome por fórmula.
export function aCsv(columnas: Columna[], filas: Fila[]): string {
  const encabezado = columnas.map((c) => escapar(c.clave)).join(',');
  const cuerpo = filas.map((f) =>
    columnas
      .map((c) => {
        const v = valorDeCelda(c, f[c.clave]);
        if (v === null) return '';
        if (typeof v === 'boolean') return v ? '1' : '0';
        if (typeof v === 'number') return String(v);
        return escapar(/^[=+\-@]/.test(v) ? `'${v}` : v);
      })
      .join(','),
  );
  return '﻿' + [encabezado, ...cuerpo].join('\r\n');
}
