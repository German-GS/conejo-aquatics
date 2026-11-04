import {
  compacto,
  normalizar,
  type DesgloseExcel,
  type LibroParseado,
  type VentaExcel,
} from './parser-excel.js';

// Convierte lo leído del Excel en un plan de importación: qué clientes se
// crean, qué facturas (con qué líneas) y qué quedó con problemas. Es puro:
// recibe una foto de lo que ya hay en la base y no escribe nada.

export type CoincidenciaProducto = 'exacta' | 'aproximada' | 'alias' | 'ninguna' | 'ambigua';

export type LineaPlan = {
  descripcion: string;
  itemId: string | null;
  itemNombre: string | null;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
  esAjuste: boolean;
  coincidencia: CoincidenciaProducto | null;
};

export type FacturaPlan = {
  origenClave: string;
  tipo: 'mayor' | 'detalle';
  filaExcel: number;
  fecha: string;
  fechaOriginal: string | null;
  clienteClave: string;
  clienteNombre: string;
  clienteTextoExcel: string;
  total: number;
  descuento: number;
  estado: 'cobrada' | 'por_cobrar';
  /** Abonos ya recibidos de una venta que queda por cobrar (fecha = la de la venta si el Excel no dice otra). */
  abonos: { monto: number; fecha: string; nota: string }[];
  fechaVencimiento: string | null;
  desglose: string | null;
  lineas: LineaPlan[];
  nota: string | null;
  avisos: string[];
  yaImportada: boolean;
};

export type ClientePlan = {
  clave: string;
  nombre: string;
  telefono: string | null;
  ubicacion: string | null;
  tipo: 'mayorista' | 'detalle';
  /** 'hoja' = viene de la hoja de clientes; 'ventas' = aparece solo en ventas. */
  origen: 'hoja' | 'ventas' | 'generico';
  existenteId: string | null;
};

export type ProblemaPlan = { donde: string; mensaje: string; gravedad: 'error' | 'aviso' };

export type Plan = {
  clientes: ClientePlan[];
  facturas: FacturaPlan[];
  problemas: ProblemaPlan[];
  desglosesSinVenta: { titulo: string; total: number | null }[];
  productosSinEmparejar: { producto: string; veces: number; unidades: number }[];
  /** Ventas que no se importan porque falta un dato imprescindible (la fecha). */
  omitidas: { origenClave: string; filaExcel: number; cliente: string; monto: number; motivo: string }[];
};

export type FotoBase = {
  clientes: { id: string; nombre: string; telefono: string | null }[];
  items: { id: string; codigo: string | null; nombre: string }[];
  clavesFacturas: Set<string>;
};

export type OpcionesPlan = {
  /** Fechas aportadas a mano para ventas que no la traen: { origenClave: 'YYYY-MM-DD' }. */
  fechas?: Record<string, string>;
  /** Equivalencias manuales: texto del Excel (normalizado) → código del inventario. */
  alias?: Record<string, string>;
  /** Fuerza qué desglose corresponde a una venta: { origenClave: 'título del desglose' }. */
  desgloseManual?: Record<string, string>;
  /** Corrige el monto de una venta (clave calculada con el monto original): { origenClave: nuevoMonto }. */
  montos?: Record<string, number>;
  /** Fecha de vencimiento de una venta por cobrar: { origenClave: 'YYYY-MM-DD' }. */
  vencimientos?: Record<string, string>;
  /** Líneas que faltan en el desglose (la factura venía partida en el Excel): { origenClave: [...] }. */
  extras?: Record<string, { cantidad: number; producto: string; precio: number }[]>;
};

export const CLIENTE_DETALLE_GENERICO = 'Cliente anónimo (ventas al detalle)';

// Aparecen en la tabla de detalle pero son clientes que compran al por mayor
// (Diego hace mantenimientos y por volumen se le vende a precio de mayoreo).
const MAYORISTAS_EN_DETALLE = new Set(['diego']);
const TOLERANCIA_MONTO = 0.02;

// ---- Clientes ----

// Nombres como aparecen en las ventas → nombre canónico de la hoja de clientes.
const ALIAS_CLIENTE: Record<string, string> = {
  'gf union': 'goldfish union',
  rigo: 'rigo jimenez',
};

export function claveCliente(texto: string): string {
  let t = normalizar(texto)
    .split(' ')
    .filter((p) => !/^\d+$/.test(p))
    .join(' ');
  t = t.replace(/^acuarios? /, '');
  return ALIAS_CLIENTE[t] ?? t;
}

function nombreBonito(texto: string): string {
  const chicas = new Set(['de', 'del', 'la', 'el', 'los', 'las']);
  return texto
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((p, i) => (i > 0 && chicas.has(p.toLowerCase()) ? p.toLowerCase() : p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()))
    .join(' ');
}

// ---- Productos ----

const ALIAS_PRODUCTO_BASE: Record<string, string> = {
  // Typos evidentes y equivalencias sin duda razonable.
  'skimmer qq3': 'QQ3',
  qq3: 'QQ3',
  'skimmer qq1': 'QQ1',
  qq1: 'QQ1',
  'mini qq': 'MINI QQ',
  'bubble magus mini qq': 'MINI QQ',
  'dosificadora jebao 2 4': 'JEBAO 2.4',
  'turkey balster l': 'TURKEY BLASTER L',
  'turkey balster s': 'TURKEY BLASTER S',
  'mantis doble quarentine': 'CUARENTENA DOBLE',
  'pecera t730f': 'T730F',
  'pecera t720f': 'T720F',
  '240f': 'T240',
  '630f': 'T630',
  'manguera de color': 'MANGUERAS DE COLOR',
  'cachadores de gambas': 'Cachador de Gambas',
  'cachadores de gamba': 'Cachador de Gambas',
  'tapas c02 casero': 'TAPAS CO2 CASERO',
  troncos: 'TRONCO',
  casas: 'CASA',
  'carbon 1kg': 'CARBON 1000',
  'carbon 1000gramos': 'CARBON 1000',
  'alimentador automatico': 'ALIMENTADOR',
  alimentadores: 'ALIMENTADOR',
};

function tokensOrdenados(t: string): string {
  return normalizar(t).split(' ').sort().join(' ');
}

type IndiceItem = { id: string; nombre: string; codigoC: string; nombreC: string; tokens: string; codigo: string | null };

function indexar(items: FotoBase['items']): IndiceItem[] {
  return items.map((i) => ({
    id: i.id,
    nombre: i.nombre,
    codigo: i.codigo,
    codigoC: i.codigo ? compacto(i.codigo) : '',
    nombreC: compacto(i.nombre),
    tokens: tokensOrdenados(i.nombre),
  }));
}

export function emparejarProducto(
  textoExcel: string,
  indice: IndiceItem[],
  alias: Record<string, string>,
): { item: IndiceItem | null; coincidencia: CoincidenciaProducto } {
  const norm = normalizar(textoExcel);
  const c = compacto(textoExcel);
  if (!c) return { item: null, coincidencia: 'ninguna' };

  const codigoAlias = alias[norm];
  if (codigoAlias) {
    const it = indice.find((i) => i.codigoC === compacto(codigoAlias));
    if (it) return { item: it, coincidencia: 'alias' };
  }
  const exactos = indice.filter((i) => i.codigoC === c || i.nombreC === c || i.tokens === tokensOrdenados(textoExcel));
  if (exactos.length === 1) return { item: exactos[0], coincidencia: 'exacta' };
  if (exactos.length > 1) return { item: null, coincidencia: 'ambigua' };

  // Aproximada: el texto del Excel está contenido en el nombre del ítem
  // ("mantis rubicon" en "Mantis MANTIS RUBICON"), o es el código + "F"
  // (T630F ↔ T630). Solo si el candidato es único.
  if (c.length >= 4) {
    const conteniendo = indice.filter((i) => i.nombreC.includes(c) || (i.codigoC.length >= 4 && c === `${i.codigoC}f`));
    if (conteniendo.length === 1) return { item: conteniendo[0], coincidencia: 'aproximada' };
    if (conteniendo.length > 1) return { item: null, coincidencia: 'ambigua' };
  }
  return { item: null, coincidencia: 'ninguna' };
}

// ---- Cruce ventas ↔ desgloses ----

// El título del desglose puede traer errores de captura («Cfarrm cFARM 3»,
// «C farm 2»): se acepta que una clave contenga a la otra.
function mismoCliente(d: DesgloseExcel, clienteTexto: string): boolean {
  const a = compacto(claveCliente(clienteTexto));
  const b = compacto(claveCliente(d.titulo));
  return a === b || (a.length >= 4 && b.includes(a)) || (b.length >= 4 && a.includes(b));
}

type Candidato = { venta: VentaExcel; desglose: DesgloseExcel; diff: number; base: number };

function cruzar(
  ventas: VentaExcel[],
  desgloses: DesgloseExcel[],
  manual: Map<VentaExcel, DesgloseExcel>,
): Map<VentaExcel, { d: DesgloseExcel; diff: number }> {
  const candidatos: Candidato[] = [];
  const desglosesManuales = new Set(manual.values());
  for (const v of ventas) {
    if (v.tipo !== 'mayor' || manual.has(v)) continue;
    for (const d of desgloses) {
      if (desglosesManuales.has(d) || !mismoCliente(d, v.clienteTexto)) continue;
      // El monto vendido puede coincidir con el total (con descuento), con el
      // subtotal (sin descuento) o con la suma de las líneas.
      const bases = [d.totalExcel, d.subtotalExcel, d.sumaLineas].filter((x): x is number => x != null && x > 0);
      const mejor = bases.map((b) => ({ b, diff: Math.abs(v.monto - b) })).sort((x, y) => x.diff - y.diff)[0];
      if (!mejor) continue;
      if (mejor.diff / v.monto <= TOLERANCIA_MONTO) {
        candidatos.push({ venta: v, desglose: d, diff: mejor.diff, base: mejor.b });
      }
    }
  }
  // Asignación uno a uno: primero las diferencias más chicas.
  candidatos.sort((a, b) => a.diff - b.diff);
  const usadasV = new Set<VentaExcel>();
  const usadosD = new Set<DesgloseExcel>();
  const resultado = new Map<VentaExcel, { d: DesgloseExcel; diff: number }>();
  for (const [v, d] of manual) resultado.set(v, { d, diff: 0 });
  for (const c of candidatos) {
    if (usadasV.has(c.venta) || usadosD.has(c.desglose)) continue;
    usadasV.add(c.venta);
    usadosD.add(c.desglose);
    resultado.set(c.venta, { d: c.desglose, diff: c.diff });
  }
  return resultado;
}

// ---- Plan ----

// Clave estable de cada venta: tipo, cliente, monto y número de orden entre las
// iguales. No incluye la fecha, así una fecha agregada después no la cambia.
function clavesOrigen(ventas: VentaExcel[]): Map<VentaExcel, string> {
  const contador = new Map<string, number>();
  const claves = new Map<VentaExcel, string>();
  for (const original of ventas) {
    const mayorista = original.tipo === 'detalle' && MAYORISTAS_EN_DETALLE.has(claveCliente(original.clienteTexto));
    const tipo = mayorista ? 'mayor' : original.tipo;
    const quien = tipo === 'mayor' ? claveCliente(original.clienteTexto) : normalizar(original.clienteTexto);
    const base = `trabajo-xlsx|${tipo}|${quien}|${original.monto}`;
    const n = (contador.get(base) ?? 0) + 1;
    contador.set(base, n);
    claves.set(original, `${base}|${n}`);
  }
  return claves;
}

export function construirPlan(libroOriginal: LibroParseado, base: FotoBase, opciones: OpcionesPlan = {}): Plan {
  // Correcciones de monto: se aplican antes de calcular claves y cruces.
  const clavesOriginales = clavesOrigen(libroOriginal.ventas);
  const libro: LibroParseado = {
    ...libroOriginal,
    ventas: libroOriginal.ventas.map((v) => {
      const nuevo = opciones.montos?.[clavesOriginales.get(v)!];
      return nuevo != null ? { ...v, monto: nuevo } : v;
    }),
  };
  const problemas: ProblemaPlan[] = libro.avisos.map((a) => ({ donde: a.donde, mensaje: a.mensaje, gravedad: 'aviso' as const }));
  const indice = indexar(base.items);
  const alias = { ...ALIAS_PRODUCTO_BASE, ...(opciones.alias ?? {}) };
  const claves = clavesOrigen(libro.ventas);
  const manual = new Map<VentaExcel, DesgloseExcel>();
  for (const v of libro.ventas) {
    const titulo = opciones.desgloseManual?.[claves.get(v)!];
    const d = titulo ? libro.desgloses.find((x) => normalizar(x.titulo) === normalizar(titulo)) : undefined;
    if (titulo && !d) problemas.push({ donde: `Ventas fila ${v.fila}`, mensaje: `No existe el desglose «${titulo}» indicado a mano.`, gravedad: 'error' });
    if (d) manual.set(v, d);
  }
  const cruce = cruzar(libro.ventas, libro.desgloses, manual);
  const usados = new Set([...cruce.values()].map((x) => x.d));

  // Clientes: la hoja + los que solo aparecen en ventas + el genérico de detalle.
  const clientes = new Map<string, ClientePlan>();
  const porTelefono = new Map(base.clientes.filter((c) => c.telefono).map((c) => [c.telefono!.replace(/\D/g, ''), c.id]));
  const porClave = new Map(base.clientes.map((c) => [claveCliente(c.nombre), c.id]));
  const nuevoCliente = (p: Omit<ClientePlan, 'existenteId'>): ClientePlan => ({
    ...p,
    existenteId: porClave.get(p.clave) ?? (p.telefono ? porTelefono.get(p.telefono.replace(/\D/g, '')) : undefined) ?? null,
  });
  for (const c of libro.clientes) {
    const clave = claveCliente(c.nombre);
    if (clientes.has(clave)) {
      problemas.push({ donde: `Acuarios fila ${c.fila}`, mensaje: `«${c.nombre}» está repetido en la hoja de clientes.`, gravedad: 'aviso' });
      continue;
    }
    clientes.set(clave, nuevoCliente({ clave, nombre: nombreBonito(c.nombre), telefono: c.telefono, ubicacion: c.ubicacion, tipo: 'mayorista', origen: 'hoja' }));
  }
  const asegurarCliente = (texto: string, confirmado = false): ClientePlan => {
    const clave = claveCliente(texto);
    let c = clientes.get(clave);
    if (!c) {
      c = nuevoCliente({ clave, nombre: nombreBonito(claveCliente(texto)), telefono: null, ubicacion: null, tipo: 'mayorista', origen: 'ventas' });
      clientes.set(clave, c);
      if (!confirmado) problemas.push({
        donde: 'Clientes',
        mensaje: `«${texto.trim()}» vende al por mayor pero no está en la hoja de clientes: se crea como «${c.nombre}» (revisar).`,
        gravedad: 'aviso',
      });
    }
    return c;
  };
  const genericoClave = claveCliente(CLIENTE_DETALLE_GENERICO);

  // Facturas
  const facturas: FacturaPlan[] = [];
  const omitidas: Plan['omitidas'] = [];
  const sinEmparejar = new Map<string, { producto: string; veces: number; unidades: number }>();

  // Por cobrar: la fila dice «debe» (en su estado, o en la sección «Debe» del
  // Excel antiguo). Si la anotación dice «la mitad», la otra mitad ya se pagó.
  const porCobrar = new Map<VentaExcel, number>(); // venta → monto ya abonado
  for (const v of libro.ventas) {
    if (!/debe/i.test(v.estado ?? '')) continue;
    porCobrar.set(v, /mitad/i.test(v.nota ?? '') ? Math.round(v.monto / 2) : 0);
  }
  for (const d of libro.deudas) {
    const candidatas = libro.ventas
      .filter((v) => v.tipo === 'mayor' && claveCliente(v.clienteTexto) === claveCliente(d.clienteTexto) && v.monto >= d.monto)
      .sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? ''));
    if (candidatas.length === 0) {
      problemas.push({ donde: 'Sección «Debe»', mensaje: `«${d.clienteTexto}» debe ₡${d.monto.toLocaleString('es-CR')} pero no hay una venta que lo cubra; no se marcó nada.`, gravedad: 'aviso' });
    } else {
      porCobrar.set(candidatas[0], candidatas[0].monto - d.monto);
      if (candidatas.length > 1) {
        problemas.push({ donde: 'Sección «Debe»', mensaje: `«${d.clienteTexto}» debe ₡${d.monto.toLocaleString('es-CR')} y hay ${candidatas.length} ventas posibles; se tomó la más reciente (${candidatas[0].fecha}).`, gravedad: 'aviso' });
      }
    }
  }

  const abonoDe = (v: VentaExcel, fecha: string): FacturaPlan['abonos'] => {
    const abonado = porCobrar.get(v) ?? 0;
    if (abonado <= 0) return [];
    return [{ monto: abonado, fecha, nota: 'Abono previo según el Excel y el administrador, sin recibo; la fecha real no consta (se usó la de la venta).' }];
  };

  for (const original of libro.ventas) {
    // Diego (y similares) está en la tabla de detalle pero se vende al por mayor.
    const mayoristaEnDetalle = original.tipo === 'detalle' && MAYORISTAS_EN_DETALLE.has(claveCliente(original.clienteTexto));
    const v: VentaExcel = mayoristaEnDetalle ? { ...original, tipo: 'mayor' } : original;
    const origenClave = claves.get(original)!;
    const donde = `Ventas fila ${v.fila}`;

    const fecha = v.fecha ?? opciones.fechas?.[origenClave] ?? null;
    if (!fecha) {
      omitidas.push({ origenClave, filaExcel: v.fila, cliente: v.clienteTexto, monto: v.monto, motivo: 'La venta no tiene fecha en el Excel.' });
      problemas.push({ donde, mensaje: `«${v.clienteTexto}» (₡${v.monto.toLocaleString('es-CR')}) no tiene fecha: no se importa hasta que se indique (clave ${origenClave}).`, gravedad: 'error' });
      continue;
    }

    const cliente = v.tipo === 'mayor' ? asegurarCliente(v.clienteTexto, mayoristaEnDetalle) : (clientes.get(genericoClave) ?? (() => {
      const g = nuevoCliente({ clave: genericoClave, nombre: CLIENTE_DETALLE_GENERICO, telefono: null, ubicacion: null, tipo: 'detalle', origen: 'generico' });
      clientes.set(genericoClave, g);
      return g;
    })());

    const avisos: string[] = [];
    if (v.fechaOriginal) avisos.push(`Fecha corregida: el Excel decía ${v.fechaOriginal}.`);
    const cruceV = cruce.get(v);
    let lineas: LineaPlan[] = [];
    let descuento = 0;

    const extras = opciones.extras?.[origenClave] ?? [];
    if (cruceV || extras.length > 0) {
      const d = cruceV?.d;
      if (extras.length > 0) avisos.push(`Se agregaron ${extras.length} líneas a mano al desglose (la factura venía partida en el Excel).`);
      for (const l of [...(d?.lineas ?? []), ...extras.map((e) => ({ ...e, totalExcel: null as number | null }))]) {
        const m = emparejarProducto(l.producto, indice, alias);
        if (!m.item) {
          const k = normalizar(l.producto);
          const e = sinEmparejar.get(k) ?? { producto: l.producto.trim(), veces: 0, unidades: 0 };
          e.veces += 1;
          e.unidades += l.cantidad;
          sinEmparejar.set(k, e);
        }
        lineas.push({
          descripcion: l.producto.trim().replace(/\s+/g, ' ').slice(0, 200),
          itemId: m.item?.id ?? null,
          itemNombre: m.item?.nombre ?? null,
          cantidad: l.cantidad,
          precioUnitario: l.precio,
          subtotal: Math.round(l.cantidad * l.precio * 100) / 100,
          esAjuste: false,
          coincidencia: m.coincidencia,
        });
        if (l.totalExcel != null && Math.abs(l.totalExcel - l.cantidad * l.precio) > 0.5) {
          avisos.push(`«${l.producto.trim()}»: el Excel dice total ${l.totalExcel} pero ${l.cantidad} × ${l.precio} = ${l.cantidad * l.precio}.`);
        }
      }
      const suma = lineas.reduce((s, l) => s + l.subtotal, 0);
      if (suma > v.monto) {
        descuento = Math.round((suma - v.monto) * 100) / 100;
      } else if (suma < v.monto) {
        const falta = Math.round((v.monto - suma) * 100) / 100;
        lineas.push({ descripcion: 'Diferencia sin desglose', itemId: null, itemNombre: null, cantidad: 1, precioUnitario: falta, subtotal: falta, esAjuste: true, coincidencia: null });
        avisos.push(`El desglose suma ₡${suma.toLocaleString('es-CR')} y la venta fue ₡${v.monto.toLocaleString('es-CR')}: se agregó una línea de diferencia por ₡${falta.toLocaleString('es-CR')}.`);
      }
      const ref = d ? (d.totalExcel ?? d.subtotalExcel ?? d.sumaLineas) : 0;
      if (d && cruceV && cruceV.diff > 0) {
        avisos.push(`El monto de la hoja Ventas (₡${v.monto.toLocaleString('es-CR')}) no coincide con el desglose «${d.titulo.trim()}» (₡${ref.toLocaleString('es-CR')}): se respetó el monto de Ventas.`);
      }
    } else {
      const etiqueta = v.tipo === 'mayor' ? 'Venta al por mayor (sin desglose)' : 'Venta al detalle (sin desglose)';
      lineas = [{ descripcion: etiqueta, itemId: null, itemNombre: null, cantidad: 1, precioUnitario: v.monto, subtotal: v.monto, esAjuste: true, coincidencia: null }];
      if (v.tipo === 'mayor') avisos.push('No se encontró un desglose que cuadre con esta venta: queda como una sola línea.');
    }

    facturas.push({
      origenClave,
      tipo: v.tipo,
      filaExcel: v.fila,
      fecha,
      fechaOriginal: v.fechaOriginal,
      clienteClave: cliente.clave,
      clienteNombre: cliente.nombre,
      clienteTextoExcel: v.clienteTexto.trim(),
      total: v.monto,
      descuento,
      estado: porCobrar.has(original) ? 'por_cobrar' : 'cobrada',
      abonos: abonoDe(original, fecha),
      fechaVencimiento: opciones.vencimientos?.[origenClave] ?? null,
      desglose: cruceV ? cruceV.d.titulo.trim() : extras.length ? 'líneas agregadas a mano' : null,
      lineas,
      nota: v.tipo === 'detalle' || mayoristaEnDetalle ? `Cliente en el Excel: ${v.clienteTexto.trim()}` : null,
      avisos,
      yaImportada: base.clavesFacturas.has(origenClave),
    });
  }

  facturas.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.filaExcel - b.filaExcel);
  const desglosesSinVenta = libro.desgloses.filter((d) => !usados.has(d)).map((d) => ({ titulo: d.titulo.trim(), total: d.totalExcel }));
  for (const d of desglosesSinVenta) {
    problemas.push({ donde: `Desgloses «${d.titulo}»`, mensaje: 'Tiene productos pero ninguna venta cuadra con él: no se importa.', gravedad: 'aviso' });
  }

  return {
    clientes: [...clientes.values()],
    facturas,
    problemas,
    desglosesSinVenta,
    productosSinEmparejar: [...sinEmparejar.values()].sort((a, b) => b.unidades - a.unidades),
    omitidas,
  };
}

export function resumenPlan(plan: Plan) {
  const nuevas = plan.facturas.filter((f) => !f.yaImportada);
  const lineasProducto = nuevas.flatMap((f) => f.lineas).filter((l) => !l.esAjuste);
  return {
    clientesNuevos: plan.clientes.filter((c) => !c.existenteId).length,
    clientesExistentes: plan.clientes.filter((c) => c.existenteId).length,
    facturasNuevas: nuevas.length,
    facturasYaImportadas: plan.facturas.length - nuevas.length,
    facturasOmitidas: plan.omitidas.length,
    totalNuevo: nuevas.reduce((s, f) => s + f.total, 0),
    lineasProducto: lineasProducto.length,
    lineasEmparejadas: lineasProducto.filter((l) => l.itemId).length,
    lineasAproximadas: lineasProducto.filter((l) => l.coincidencia === 'aproximada').length,
    lineasSinEmparejar: lineasProducto.filter((l) => !l.itemId).length,
    facturasSinDesglose: nuevas.filter((f) => !f.desglose).length,
    porCobrar: nuevas.filter((f) => f.estado === 'por_cobrar').length,
  };
}
