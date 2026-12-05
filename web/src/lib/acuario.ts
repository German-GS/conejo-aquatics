import { API_URL } from "./api";

// Enlaces del acuario (firma de liquidación y portal de reposición). Sin sesión: el token es la llave.

export type EstadoLiquidacionPublica = "pendiente" | "firmada" | "vencida" | "revocada";
export type EtapaSolicitudPublica =
  | "recibido"
  | "preparacion"
  | "listo_envio"
  | "en_camino"
  | "enviado"
  | "confirmado"
  | "cancelado";

export type LiquidacionPublica = {
  estado: EstadoLiquidacionPublica;
  expiraEn: string;
  firmadoEn: string | null;
  firmante: { nombre: string | null; cedula: string | null } | null;
  codigo: string | null;
  ubicacion: { nombre: string; direccion: string | null };
  desde: string | null;
  hasta: string;
  saldoCierre: { porCobrar: string; porPagar: string; neto: number };
};

export type LineaSolicitudPublica = {
  itemId: string;
  nombre: string;
  pedida: number;
  enviada: number | null;
  recibida: number | null;
};

export type SolicitudPublica = {
  id: string;
  numero: number;
  etapa: EtapaSolicitudPublica;
  etapaEn: string;
  creadoEn: string;
  enviadaEn: string | null;
  recibidaEn: string | null;
  nota: string | null;
  lineas: LineaSolicitudPublica[];
  firmante: { nombre: string; cedula: string | null } | null;
  observacionRecepcion: string | null;
};

export type PortalAcuario = {
  acuario: { nombre: string; direccion: string | null };
  productos: { itemId: string; nombre: string; codigo: string | null; disponible: number; enAcuario: number }[];
  solicitudes: SolicitudPublica[];
};

export class ErrorAcuario extends Error {}

async function pedir<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    cache: "no-store",
    ...init,
    headers: { "Content-Type": "application/json" },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const mensaje = data?.message;
    throw new ErrorAcuario(Array.isArray(mensaje) ? String(mensaje[0]) : (mensaje ?? "No se pudo completar. Intentá de nuevo."));
  }
  return data as T;
}

const enviar = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

export const liquidacionAcuario = (token: string) => pedir<LiquidacionPublica>(`/publico/acuario/liquidacion/${token}`);

export const urlPdfLiquidacion = (token: string) => `${API_URL}/publico/acuario/liquidacion/${token}/pdf`;

export const firmarLiquidacion = (
  token: string,
  datos: { nombre: string; cedula: string; firma: string; observacion?: string },
) => pedir<{ firmadoEn: string; codigo: string }>(`/publico/acuario/liquidacion/${token}/firmar`, enviar(datos));

export const portalAcuario = (token: string) => pedir<PortalAcuario>(`/publico/acuario/portal/${token}`);

export const pedirReposicion = (token: string, datos: { lineas: { itemId: string; cantidad: number }[]; nota?: string }) =>
  pedir<{ id: string; numero: number; etapa: EtapaSolicitudPublica }>(`/publico/acuario/portal/${token}/solicitudes`, enviar(datos));

export const confirmarRecepcion = (
  token: string,
  solicitudId: string,
  datos: { lineas: { itemId: string; recibida: number }[]; nombre: string; cedula: string; firma: string; observacion?: string },
) => pedir<SolicitudPublica>(`/publico/acuario/portal/${token}/solicitudes/${solicitudId}/recibir`, enviar(datos));

export type EntregaAcuario = {
  acuario: { nombre: string; direccion: string | null };
  solicitud: SolicitudPublica;
};

type DatosRecepcion = { lineas: { itemId: string; recibida: number }[]; nombre: string; cedula: string; firma: string; observacion?: string };

export const entregaAcuario = (token: string) => pedir<EntregaAcuario>(`/publico/acuario/entrega/${token}`);

export const confirmarEntrega = (token: string, datos: DatosRecepcion) =>
  pedir<SolicitudPublica>(`/publico/acuario/entrega/${token}/recibir`, enviar(datos));

// Comprobante de envío de productos (una factura): el cliente confirma lo que recibió y firma.
export type LineaEnvioPublica = {
  lineaId: string;
  descripcion: string;
  cantidad: number;
  precioUnitario: string;
  subtotal: string;
  esBonificacion: boolean;
  esAjuste: boolean;
  descuento: string;
};

export type EnvioPublico = {
  estado: "pendiente" | "recibido";
  documento: {
    numeroFactura: string;
    fechaEmision: string;
    cliente: { nombre: string; telefono: string | null; direccion: string | null };
    condicionPago: "contado" | "credito";
    diasCredito: number | null;
    fechaVencimiento: string | null;
    lineas: LineaEnvioPublica[];
    descuento: string;
    total: string;
    nota: string | null;
  };
  recibidoEn: string | null;
  firmante: { nombre: string; cedula: string | null } | null;
  observacion: string | null;
  recibidas: { lineaId: string; recibida: number }[] | null;
  codigo: string;
};

export const envioPublico = (token: string) => pedir<EnvioPublico>(`/publico/envio/${token}`);

export const urlPdfEnvio = (token: string) => `${API_URL}/publico/envio/${token}/pdf`;

export const confirmarEnvio = (
  token: string,
  datos: { lineas: { lineaId: string; recibida: number }[]; nombre: string; cedula: string; firma: string; observacion?: string },
) => pedir<{ recibidoEn: string; codigo: string }>(`/publico/envio/${token}/recibir`, enviar(datos));

export function fechaTexto(valor: string | null): string {
  if (!valor) return "";
  // Las fechas de día (AAAA-MM-DD) se leen en UTC para que no se corran.
  const soloDia = /^\d{4}-\d{2}-\d{2}$/.test(valor);
  return new Date(valor).toLocaleDateString("es-CR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    ...(soloDia ? { timeZone: "UTC" } : { timeZone: "America/Costa_Rica" }),
  });
}
