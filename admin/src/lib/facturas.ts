export type EstadoCobroFactura = "por_cobrar" | "cobrada" | "anulada";

export type TipoVenta = "detalle" | "mayoreo";

export const TIPO_VENTA_LABELS: Record<TipoVenta, string> = {
  detalle: "Al detalle",
  mayoreo: "Al por mayor",
};

export type CondicionPago = "contado" | "credito";

export const CONDICION_PAGO_LABELS: Record<CondicionPago, string> = {
  contado: "Contado",
  credito: "Crédito",
};

export type MetodoPago = "efectivo" | "transferencia" | "sinpe" | "tarjeta" | "cheque";

export const METODOS_PAGO: MetodoPago[] = ["efectivo", "transferencia", "sinpe", "tarjeta", "cheque"];

export const METODO_PAGO_LABELS: Record<MetodoPago, string> = {
  efectivo: "Efectivo",
  transferencia: "Transferencia",
  sinpe: "SINPE Móvil",
  tarjeta: "Tarjeta",
  cheque: "Cheque",
};

export const ESTADO_COBRO_LABELS: Record<EstadoCobroFactura, string> = {
  por_cobrar: "Por cobrar",
  cobrada: "Cobrada",
  anulada: "Anulada",
};

export type FacturaLinea = {
  id: string;
  descripcion: string;
  cantidad: number;
  precioUnitario: string;
  // Descuento en ₡ ya restado del subtotal de la línea.
  descuento: string;
  cantidadDevuelta: number;
  esAjuste?: boolean;
  // Unidades regaladas por la promoción al por mayor (van a ₡0).
  esBonificacion?: boolean;
  costoBonificacion?: string;
  subtotal: string;
};

export type PagoFactura = {
  id: string;
  monto: string; // negativo = reembolso de una nota de crédito
  metodo: MetodoPago;
  fecha: string;
  referencia: string | null;
  recibido: string | null;
  anulado: boolean;
  comprobanteTipo: string | null;
};

export type NotaCreditoResumen = {
  id: string;
  numeroConsecutivo: number;
  fecha: string;
  motivo: string;
  total: string;
  reembolso: string;
};

export type NotaCredito = NotaCreditoResumen & {
  lineas: { id: string; descripcion: string; cantidad: number; subtotal: string }[];
};

export type PoliticaDescuento = { descuentoMaximoPct: number; sinLimite: boolean };

export type Factura = {
  id: string;
  numeroConsecutivo: number;
  // Desde qué ubicación salió la mercancía (null = facturas anteriores a las ubicaciones).
  ubicacion?: { id: string; nombre: string } | null;
  cliente: {
    id: string;
    nombre: string;
    email: string | null;
    telefono?: string | null;
    ubicacion?: string | null;
    tipoCliente: "detalle" | "mayorista" | "anonimo";
  };
  // «A nombre de» cuando se vende al cliente de mostrador.
  nombreCliente: string | null;
  creadoPor?: { id: string; nombre: string } | null;
  fechaEmision: string;
  fechaVencimiento: string | null;
  tipoVenta: TipoVenta;
  condicionPago: CondicionPago;
  diasCredito: number | null;
  lineas: FacturaLinea[];
  total: string;
  // Descuento sobre el total (además de los de cada línea).
  descuento: string;
  motivoDescuento: string | null;
  // Suma de las notas de crédito emitidas sobre la factura.
  devuelto: string;
  // Solo en la lista (GET /facturas): suma de los descuentos de línea.
  descuentoLineas?: number;
  // Solo en el detalle (GET /facturas/:id).
  pagos?: PagoFactura[];
  notasCredito?: NotaCreditoResumen[];
  // Venta pasada importada desde un archivo: sin inventario ni asientos.
  historica: boolean;
  nota: string | null;
  estadoCobro: EstadoCobroFactura;
  // Calculados por el backend desde los pagos (no son datos propios de la factura).
  pagado: number;
  saldo: number;
  diasParaVencer: number | null;
  vencida: boolean;
  creadoEn: string;
};

// Texto para "vence en…" / "vencida hace…".
export function textoVencimiento(dias: number | null): string {
  if (dias === null) return "";
  if (dias === 0) return "vence hoy";
  if (dias === 1) return "vence mañana";
  if (dias > 1) return `vence en ${dias} días`;
  return `vencida hace ${-dias} ${dias === -1 ? "día" : "días"}`;
}

export function numeroFactura(n: number): string {
  return String(n).padStart(6, "0");
}

export async function abrirPdfFactura(
  getBlob: (path: string) => Promise<Blob>,
  facturaId: string,
): Promise<void> {
  // window.open ANTES del await a propósito: los navegadores solo dejan
  // abrir una pestaña sin bloquearla como popup durante el mismo tick
  // del gesto de clic — si se llama después de esperar el fetch, ya se
  // perdió ese permiso y se bloquea en silencio.
  const ventana = window.open("", "_blank");
  const blob = await getBlob(`/facturas/${facturaId}/pdf`);
  const url = URL.createObjectURL(blob);
  if (ventana) {
    ventana.location.href = url;
  } else {
    window.open(url, "_blank");
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// Descuento total otorgado en la factura (líneas + total).
export function descuentoTotalFactura(
  f: Pick<Factura, "descuento"> & { lineas?: FacturaLinea[]; descuentoLineas?: number },
): number {
  // La lista trae el total de descuentos de línea ya sumado; el detalle trae las líneas.
  const lineas = f.descuentoLineas ?? (f.lineas ?? []).reduce((s, l) => s + Number(l.descuento ?? 0), 0);
  return Number(f.descuento) + lineas;
}

export async function abrirPdfNotaCredito(
  getBlob: (path: string) => Promise<Blob>,
  notaId: string,
): Promise<void> {
  const ventana = window.open("", "_blank");
  const blob = await getBlob(`/notas-credito/${notaId}/pdf`);
  const url = URL.createObjectURL(blob);
  if (ventana) ventana.location.href = url;
  else window.open(url, "_blank");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function descargarPdfFactura(
  getBlob: (path: string) => Promise<Blob>,
  facturaId: string,
  numero: number,
): Promise<void> {
  const blob = await getBlob(`/facturas/${facturaId}/pdf`);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `factura-${numeroFactura(numero)}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
