import { readFileSync } from 'node:fs';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aCsv } from './datos.util.js';
import { CONJUNTOS, DatosService } from './datos.service.js';

// Prueba contra una base de datos de verdad (la local de desarrollo). Si no hay una disponible, se omite.
function entorno(): Record<string, string> {
  try {
    return Object.fromEntries(readFileSync('.env', 'utf8').split('\n').filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
  } catch {
    return {};
  }
}

let ds: DataSource | null = null;
let servicio: DatosService;

beforeAll(async () => {
  const env = { ...entorno(), ...process.env } as Record<string, string>;
  if (!env.DB_HOST || !/(dev|test|local)/i.test(env.DB_DATABASE ?? '')) return; // nunca contra una base que no sea de desarrollo
  try {
    ds = new DataSource({ type: 'postgres', host: env.DB_HOST, port: Number(env.DB_PORT), username: env.DB_USERNAME, password: env.DB_PASSWORD, database: env.DB_DATABASE });
    await ds.initialize();
    servicio = new DatosService(ds);
  } catch {
    ds = null;
  }
});
afterAll(async () => { await ds?.destroy(); });

describe('Tablas de datos contra la base local', () => {
  for (const c of CONJUNTOS) {
    it(`${c.id}: la consulta corre y devuelve exactamente las columnas declaradas`, async (ctx) => {
      if (!ds) return ctx.skip();
      const v = await servicio.vista(c.id, '2020-01-01', '2030-01-01');
      expect(v).not.toBeNull();
      for (const fila of v!.filas.slice(0, 20)) expect(Object.keys(fila)).toEqual(c.columnas.map((x) => x.clave));
      const { filas } = await servicio.todasLasFilas(c, '2020-01-01', '2030-01-01');
      const csv = aCsv(c.columnas, filas);
      expect(csv.split('\r\n')).toHaveLength(filas.length + 1);
    });
  }

  it('las facturas cuadran con las líneas (subtotal de líneas − descuento = total) y el saldo no pasa del total', async (ctx) => {
    if (!ds) return ctx.skip();
    const v = await servicio.vista('facturas', '2020-01-01', '2030-01-01');
    for (const f of v!.filas) {
      expect(Number(f.subtotal) - Number(f.descuento)).toBeCloseTo(Number(f.total), 2);
      expect(Number(f.saldo)).toBeLessThanOrEqual(Number(f.total) + 0.001);
    }
  });

  it('la tabla de líneas suma lo mismo que la de facturas (sin anuladas)', async (ctx) => {
    if (!ds) return ctx.skip();
    const lineas = (await servicio.todasLasFilas(CONJUNTOS.find((c) => c.id === 'lineas')!, '2020-01-01', '2030-01-01')).filas;
    const facturas = (await servicio.todasLasFilas(CONJUNTOS.find((c) => c.id === 'facturas')!, '2020-01-01', '2030-01-01')).filas;
    const sumaLineas = lineas.filter((l) => !l.anulada).reduce((a, l) => a + Number(l.subtotal_linea), 0);
    const sumaFacturas = facturas.filter((f) => !f.anulada).reduce((a, f) => a + Number(f.subtotal), 0);
    expect(sumaLineas).toBeCloseTo(sumaFacturas, 2);
  });

  it('el paquete de Excel trae una hoja por tabla más «Leeme»', async (ctx) => {
    if (!ds) return ctx.skip();
    const { buffer } = await servicio.paqueteExcel('2020-01-01', '2030-01-01');
    expect(buffer.subarray(0, 2).toString()).toBe('PK');
    const ExcelJS = (await import('exceljs')).default;
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(buffer as unknown as ArrayBuffer);
    expect(libro.worksheets.map((h) => h.name)).toEqual(['Leeme', ...CONJUNTOS.map((c) => c.id.slice(0, 31))]);
  });
});
