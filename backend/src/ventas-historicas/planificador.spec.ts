import { describe, expect, it } from 'vitest';
import type { LibroParseado } from './parser-excel.js';
import { claveCliente, construirPlan, emparejarProducto, type FotoBase } from './planificador.js';

const base = (extra: Partial<FotoBase> = {}): FotoBase => ({
  clientes: [],
  items: [
    { id: 'i1', codigo: 'T730F', nombre: 'Sebo T730F' },
    { id: 'i2', codigo: 'RODI V1', nombre: 'Mantis RODI V1' },
  ],
  clavesFacturas: new Set(),
  ...extra,
});

const libro = (parcial: Partial<LibroParseado>): LibroParseado => ({
  ventas: [],
  deudas: [],
  desgloses: [],
  clientes: [{ nombre: 'Cfarm', telefono: '8313-6569', ubicacion: 'paraiso', fila: 3 }],
  avisos: [],
  ...parcial,
});

const venta = (o: Partial<LibroParseado['ventas'][number]>): LibroParseado['ventas'][number] => ({
  tipo: 'mayor',
  seccion: 0,
  fila: 4,
  clienteTexto: 'Cfarm 4',
  monto: 161000,
  fecha: '2026-06-23',
  fechaOriginal: null,
  estado: null,
  nota: null,
  ...o,
});

describe('claveCliente', () => {
  it('ignora números, "acuario(s)" y usa alias', () => {
    expect(claveCliente('Acuarios del Tropico 1')).toBe('del tropico');
    expect(claveCliente('GF Union 2')).toBe('goldfish union');
    expect(claveCliente(' Rigo ')).toBe('rigo jimenez');
  });
});

describe('construirPlan', () => {
  const desglose = {
    titulo: 'Cfarm 4',
    columna: 6,
    lineas: [
      { cantidad: 1, producto: 'Rodi V1', precio: 100000, totalExcel: 100000 },
      { cantidad: 2, producto: 'algo raro', precio: 65000, totalExcel: 130000 },
    ],
    sumaLineas: 230000,
    subtotalExcel: 230000,
    totalExcel: 161000,
  };

  it('cruza la venta con su desglose por monto y reparte el descuento', () => {
    const plan = construirPlan(libro({ ventas: [venta({ clienteTexto: 'cfarm 3' })], desgloses: [desglose] }), base());
    const f = plan.facturas[0];
    expect(f.desglose).toBe('Cfarm 4');
    expect(f.total).toBe(161000);
    expect(f.descuento).toBe(69000);
    expect(f.lineas.map((l) => l.itemId)).toEqual(['i2', null]);
    expect(plan.productosSinEmparejar[0].producto).toBe('algo raro');
    expect(plan.clientes.find((c) => c.clave === 'cfarm')?.telefono).toBe('8313-6569');
  });

  it('una venta sin desglose queda como una línea de ajuste (no cuenta como producto)', () => {
    const plan = construirPlan(libro({ ventas: [venta({ tipo: 'detalle', clienteTexto: 'sal', monto: 25000 })] }), base());
    expect(plan.facturas[0].lineas).toHaveLength(1);
    expect(plan.facturas[0].lineas[0].esAjuste).toBe(true);
    expect(plan.facturas[0].clienteNombre).toContain('detalle');
    expect(plan.facturas[0].nota).toContain('sal');
  });

  it('omite ventas sin fecha salvo que se aporte; marca deudas; detecta ya importadas', () => {
    const v = venta({ fecha: null });
    const sinFecha = construirPlan(libro({ ventas: [v] }), base());
    expect(sinFecha.facturas).toHaveLength(0);
    expect(sinFecha.omitidas).toHaveLength(1);
    const clave = sinFecha.omitidas[0].origenClave;
    const conFecha = construirPlan(libro({ ventas: [v], deudas: [{ clienteTexto: 'Cfarm', monto: 161000 }] }), base({ clavesFacturas: new Set([clave]) }), {
      fechas: { [clave]: '2026-06-30' },
    });
    expect(conFecha.facturas[0].fecha).toBe('2026-06-30');
    expect(conFecha.facturas[0].estado).toBe('por_cobrar');
    expect(conFecha.facturas[0].yaImportada).toBe(true);
  });

  it('no duplica clientes que ya existen', () => {
    const plan = construirPlan(libro({}), base({ clientes: [{ id: 'c1', nombre: 'Cfarm', telefono: null }] }));
    expect(plan.clientes[0].existenteId).toBe('c1');
  });
});

describe('emparejarProducto', () => {
  const idx = [
    { id: 'a', nombre: 'Sebo T630', codigo: 'T630', codigoC: 't630', nombreC: 'sebot630', tokens: '' },
    { id: 'b', nombre: 'Mantis MANTIS RUBICON', codigo: 'MANTIS RUBICON', codigoC: 'mantisrubicon', nombreC: 'mantismantisrubicon', tokens: '' },
  ];
  it('exacta por código, aproximada por nombre contenido o sufijo F', () => {
    expect(emparejarProducto('T630', idx, {}).coincidencia).toBe('exacta');
    expect(emparejarProducto('T630F', idx, {}).coincidencia).toBe('aproximada');
    expect(emparejarProducto('Mantis Rubicon', idx, {}).item?.id).toBe('b');
    expect(emparejarProducto('cosa inexistente', idx, {}).item).toBeNull();
  });
});

describe('desglose manual y extras', () => {
  it('une un desglose forzado con líneas extra en una sola factura', () => {
    const d = { titulo: 'Cfarm 6', columna: 1, lineas: [{ cantidad: 1, producto: 'EOW-5', precio: 35000, totalExcel: 35000 }], sumaLineas: 35000, subtotalExcel: 35000, totalExcel: 24500 };
    const v = venta({ clienteTexto: 'cfarm', monto: 100000 });
    const clave = 'trabajo-xlsx|mayor|cfarm|100000|1';
    const plan = construirPlan(libro({ ventas: [v], desgloses: [d] }), base(), {
      desgloseManual: { [clave]: 'Cfarm 6' },
      extras: { [clave]: [{ cantidad: 3, producto: 'Glue', precio: 22000 }] },
    });
    const f = plan.facturas[0];
    expect(f.lineas).toHaveLength(2);
    expect(f.descuento).toBe(1000); // 35 000 + 66 000 − 100 000
    expect(plan.desglosesSinVenta).toHaveLength(0);
  });
});
