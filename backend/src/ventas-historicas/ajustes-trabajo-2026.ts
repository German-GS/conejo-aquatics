import type { OpcionesPlan } from './planificador.js';

// Correcciones confirmadas por el negocio para el Excel «Trabajo.xlsx» (ventas
// de abril a octubre de 2026). Las claves son las de cada venta (ver
// clavesOrigen en planificador.ts). Todo lo demás sale tal cual del Excel.
export const AJUSTES_TRABAJO_2026: Required<OpcionesPlan> = {
  alias: {},
  // Ventas que el Excel original trae sin fecha (confirmadas por el negocio).
  fechas: {
    'trabajo-xlsx|mayor|del tropico|56000|1': '2026-06-01',
    'trabajo-xlsx|mayor|rigo jimenez|55000|1': '2026-06-03',
    'trabajo-xlsx|mayor|happy koi|413700|1': '2026-06-06',
    'trabajo-xlsx|mayor|bioteca|20000|1': '2026-08-21',
  },
  // La venta de Cfarm del 30-sep (₡334 500) es UNA sola factura que se anotó
  // partida: el desglose «Cfarm 6» (₡178 500, ya con descuento) más estos
  // otros productos (₡156 000).
  // El Cachorro: el Excel antiguo decía ₡150 000 (lo que debe); la factura es de
  // ₡300 000 y se abonó la mitad. Con el Excel nuevo (₡300 000) esto no aplica.
  montos: { 'trabajo-xlsx|mayor|el cachorro|150000|1': 300000 },
  // Vence el viernes 6-nov-2026. Dago: sin fecha todavía.
  vencimientos: { 'trabajo-xlsx|mayor|el cachorro|300000|1': '2026-11-06' },
  desgloseManual: {
    'trabajo-xlsx|mayor|cfarm|334500|1': 'Cfarm 6',
    // Factura de ₡300 000 del 12-oct: lo que compró es el desglose «El Cachorro»
    // (12 T720F + 10 T730F, ₡431 000 con descuento a ₡301 700; se cobró ₡300 000).
    'trabajo-xlsx|mayor|el cachorro|300000|1': 'El Cachorro',
  },
  extras: {
    'trabajo-xlsx|mayor|cfarm|334500|1': [
      { cantidad: 3, producto: 'Brs súper Glue', precio: 22000 },
      { cantidad: 3, producto: 'Purple M', precio: 22000 },
      { cantidad: 3, producto: 'Benepets', precio: 8000 },
    ],
  },
};
