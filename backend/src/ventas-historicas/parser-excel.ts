import ExcelJS from 'exceljs';

// Lectura del libro de ventas pasadas (hojas «Ventas», «Desgloses» y
// «Acuarios»). Es pura: no toca la base de datos, solo convierte el Excel
// en estructuras limpias y anota todo lo que no pudo leer con certeza.

export type VentaExcel = {
  tipo: 'mayor' | 'detalle';
  /** Número de bloque mensual dentro de la hoja (0 = el primero). */
  seccion: number;
  fila: number;
  clienteTexto: string;
  monto: number;
  /** YYYY-MM-DD ya corregida (o null si la fila no trae fecha). */
  fecha: string | null;
  /** Lo que decía el Excel, si hubo que corregirlo. */
  fechaOriginal: string | null;
  estado: string | null;
  /** Texto libre junto al estado (ej. «debe la mitad»). */
  nota: string | null;
};

export type LineaDesglose = {
  cantidad: number;
  producto: string;
  precio: number;
  /** Total de la línea según el Excel (puede diferir de cantidad × precio). */
  totalExcel: number | null;
};

export type DesgloseExcel = {
  titulo: string;
  columna: number;
  lineas: LineaDesglose[];
  sumaLineas: number;
  subtotalExcel: number | null;
  totalExcel: number | null;
};

export type ClienteExcel = {
  nombre: string;
  telefono: string | null;
  ubicacion: string | null;
  fila: number;
};

export type Aviso = { donde: string; mensaje: string };

export type LibroParseado = {
  ventas: VentaExcel[];
  /** Filas de la sección «Debe» (sin fecha): marcan ventas pendientes de cobro. */
  deudas: { clienteTexto: string; monto: number }[];
  desgloses: DesgloseExcel[];
  clientes: ClienteExcel[];
  avisos: Aviso[];
};

export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function compacto(texto: string): string {
  return normalizar(texto).replace(/ /g, '');
}

function valorCelda(celda: ExcelJS.Cell): unknown {
  const v = celda.value;
  if (v && typeof v === 'object' && !(v instanceof Date)) {
    if ('result' in v) return (v as { result: unknown }).result;
    if ('richText' in v) return (v as { richText: { text: string }[] }).richText.map((r) => r.text).join('');
    if ('text' in v) return (v as { text: unknown }).text;
  }
  return v;
}

const texto = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const numero = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const fechaISO = (v: unknown): string | null =>
  v instanceof Date && !Number.isNaN(v.getTime()) ? v.toISOString().slice(0, 10) : null;

function moda<T>(valores: T[]): T | null {
  const cuenta = new Map<T, number>();
  for (const v of valores) cuenta.set(v, (cuenta.get(v) ?? 0) + 1);
  let mejor: T | null = null;
  let n = 0;
  for (const [v, c] of cuenta) {
    if (c > n) {
      mejor = v;
      n = c;
    }
  }
  return mejor;
}

function hoja(libro: ExcelJS.Workbook, nombre: string): ExcelJS.Worksheet | undefined {
  return libro.worksheets.find((h) => normalizar(h.name) === normalizar(nombre));
}

function parsearVentas(ws: ExcelJS.Worksheet, avisos: Aviso[]) {
  type Cruda = Omit<VentaExcel, 'fecha' | 'fechaOriginal'> & { fecha: string | null };
  const crudas: Cruda[] = [];

  // Dos tablas lado a lado: «Ventas x Mayor» (A–D) y «Ventas x Detalle» (F–I).
  const bloques: { tipo: 'mayor' | 'detalle'; col: number }[] = [
    { tipo: 'mayor', col: 1 },
    { tipo: 'detalle', col: 6 },
  ];
  for (const { tipo, col } of bloques) {
    let seccion = -1;
    ws.eachRow((fila, n) => {
      const a = valorCelda(fila.getCell(col));
      const b = valorCelda(fila.getCell(col + 1));
      if (/^ventas x /i.test(texto(a))) {
        seccion += 1;
        return;
      }
      if (seccion < 0) return;
      const cliente = texto(b);
      if (!cliente || /^(total|cliente)$/i.test(cliente)) return;
      const monto = numero(valorCelda(fila.getCell(col + 2)));
      const estadoCrudo = texto(valorCelda(fila.getCell(col + 3)));
      // La anotación libre vive en la columna contigua, solo en la tabla de mayoreo
      // (en la de detalle esa columna ya es la tabla vecina).
      const notaCruda = tipo === 'mayor' ? texto(valorCelda(fila.getCell(col + 4))) : '';
      if (monto === null) {
        avisos.push({ donde: `Ventas fila ${n}`, mensaje: `«${cliente}» no tiene monto: se ignora.` });
        return;
      }
      crudas.push({
        tipo,
        seccion,
        fila: n,
        clienteTexto: cliente,
        monto,
        fecha: fechaISO(a),
        estado: estadoCrudo || null,
        nota: notaCruda || null,
      });
    });
  }

  // Sección «Debe»: filas sin ninguna fecha y con estado «debe» (no son ventas nuevas).
  const deudas: LibroParseado['deudas'] = [];
  const ventas: VentaExcel[] = [];
  const porSeccion = new Map<string, Cruda[]>();
  for (const c of crudas) {
    const k = `${c.tipo}:${c.seccion}`;
    porSeccion.set(k, [...(porSeccion.get(k) ?? []), c]);
  }
  const anioGlobal = moda(crudas.filter((c) => c.fecha).map((c) => c.fecha!.slice(0, 4)));
  for (const filas of porSeccion.values()) {
    const esDeuda = filas.every((f) => !f.fecha) && filas.some((f) => /debe/i.test(f.estado ?? ''));
    if (esDeuda) {
      for (const f of filas) {
        if (/debe/i.test(f.estado ?? '')) deudas.push({ clienteTexto: f.clienteTexto, monto: f.monto });
      }
      continue;
    }
    // Mes/año de la sección = el más frecuente entre sus fechas válidas; una
    // fecha con otro año pero el mes correcto es un error de captura (2003, 2011…).
    const conFecha = filas.filter((f) => f.fecha);
    const anio = anioGlobal;
    const mes = moda(conFecha.map((f) => f.fecha!.slice(5, 7)));
    for (const f of filas) {
      let fecha = f.fecha;
      let fechaOriginal: string | null = null;
      if (fecha && anio && mes && fecha.slice(0, 4) !== anio && fecha.slice(5, 7) === mes) {
        fechaOriginal = fecha;
        fecha = `${anio}${fecha.slice(4)}`;
        avisos.push({
          donde: `Ventas fila ${f.fila}`,
          mensaje: `La fecha ${fechaOriginal} de «${f.clienteTexto}» tiene el año fuera de lugar; se usó ${fecha} (mismo mes del bloque).`,
        });
      }
      ventas.push({ ...f, fecha, fechaOriginal });
    }
  }
  ventas.sort((x, y) => x.tipo.localeCompare(y.tipo) || x.fila - y.fila);
  return { ventas, deudas };
}

function parsearDesgloses(ws: ExcelJS.Worksheet, avisos: Aviso[]): DesgloseExcel[] {
  const resultado: DesgloseExcel[] = [];
  const columnas = Math.floor(ws.columnCount / 5) + 1;
  for (let b = 0; b < columnas; b++) {
    const c = b * 5 + 1; // columna «Cantidad» del bloque
    let actual: DesgloseExcel | null = null;
    const cerrar = () => {
      if (actual && (actual.lineas.length > 0 || actual.totalExcel)) resultado.push(actual);
      actual = null;
    };
    ws.eachRow((fila, n) => {
      const cant = valorCelda(fila.getCell(c));
      const prod = valorCelda(fila.getCell(c + 1));
      const precio = valorCelda(fila.getCell(c + 2));
      const total = valorCelda(fila.getCell(c + 3));

      // Fila de título: el nombre de la factura va en celdas combinadas (las
      // cuatro columnas devuelven el mismo texto) o solo en la primera.
      const esEco = (v: unknown) => v == null || v === cant;
      if (typeof cant === 'string' && cant.trim() && !/^cantidad$/i.test(cant.trim()) && esEco(prod) && esEco(precio) && esEco(total)) {
        cerrar();
        actual = { titulo: cant.trim(), columna: c, lineas: [], sumaLineas: 0, subtotalExcel: null, totalExcel: null };
        return;
      }
      if (!actual) return;

      const etiqueta = typeof precio === 'string' ? precio.trim().toLowerCase() : '';
      if (etiqueta === 'subtotal' || etiqueta === 'total') {
        const t = numero(total);
        if (etiqueta === 'subtotal') actual.subtotalExcel = t;
        else actual.totalExcel = t;
        return;
      }
      const nombre = texto(prod);
      const q = numero(cant);
      const p = numero(precio);
      if (q !== null && q > 0 && nombre && p !== null) {
        actual.lineas.push({ cantidad: q, producto: nombre, precio: p, totalExcel: numero(total) });
        actual.sumaLineas += q * p;
      } else if (nombre && q === null && !/^(total|producto)$/i.test(nombre) && !/total/i.test(nombre)) {
        avisos.push({ donde: `Desgloses «${actual.titulo}» fila ${n}`, mensaje: `«${nombre}» no trae cantidad/precio: se ignora.` });
      }
    });
    cerrar();
  }
  return resultado;
}

function formatearTelefono(v: unknown): string | null {
  const s = typeof v === 'number' ? String(v) : texto(v);
  if (!s) return null;
  const soloDigitos = s.replace(/\D/g, '');
  return soloDigitos.length === 8 ? `${soloDigitos.slice(0, 4)}-${soloDigitos.slice(4)}` : s;
}

function parsearClientes(ws: ExcelJS.Worksheet, avisos: Aviso[]): ClienteExcel[] {
  const clientes: ClienteExcel[] = [];
  ws.eachRow((fila, n) => {
    const nombre = texto(valorCelda(fila.getCell(1)));
    if (!nombre || /^(acuarios|nombre)$/i.test(nombre)) return;
    const telefono = formatearTelefono(valorCelda(fila.getCell(2)));
    if (telefono && telefono.replace(/\D/g, '').length !== 8) {
      avisos.push({ donde: `Acuarios fila ${n}`, mensaje: `El teléfono de «${nombre}» (${telefono}) no tiene 8 dígitos; se guardó tal cual.` });
    }
    clientes.push({
      nombre,
      telefono,
      ubicacion: texto(valorCelda(fila.getCell(3))) || null,
      fila: n,
    });
  });
  return clientes;
}

export async function parsearLibro(buffer: Buffer): Promise<LibroParseado> {
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  const wsVentas = hoja(libro, 'Ventas');
  const wsDesgloses = hoja(libro, 'Desgloses');
  const wsClientes = hoja(libro, 'Acuarios') ?? hoja(libro, 'Clientes');
  const faltan = [
    !wsVentas && 'Ventas',
    !wsDesgloses && 'Desgloses',
    !wsClientes && 'Acuarios (clientes)',
  ].filter(Boolean);
  if (faltan.length) throw new Error(`Al Excel le faltan las hojas: ${faltan.join(', ')}.`);

  const avisos: Aviso[] = [];
  const { ventas, deudas } = parsearVentas(wsVentas!, avisos);
  return {
    ventas,
    deudas,
    desgloses: parsearDesgloses(wsDesgloses!, avisos),
    clientes: parsearClientes(wsClientes!, avisos),
    avisos,
  };
}
