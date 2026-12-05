import { api } from "@/lib/api";

// Tablero de pedidos: pedidos de la tienda en línea y reposiciones de acuarios, con su etapa.

export type TipoPedido = "web" | "acuario";

export type Etapa = "recibido" | "preparacion" | "listo_envio" | "en_camino" | "enviado" | "confirmado" | "cancelado";

export const ETAPA_TEXTO: Record<Etapa, string> = {
  recibido: "Recibido",
  preparacion: "En preparación",
  listo_envio: "Listo para enviar",
  en_camino: "En camino",
  enviado: "Enviado",
  confirmado: "Recibido y firmado",
  cancelado: "Cancelado",
};

export const ETAPA_COLOR: Record<Etapa, string> = {
  recibido: "bg-amber-50 text-amber-700 ring-amber-200",
  preparacion: "bg-mist-100 text-abyss-900/70 ring-abyss-900/10",
  listo_envio: "bg-turquoise-500/15 text-ocean-700 ring-turquoise-500/30",
  en_camino: "bg-ocean-700/10 text-ocean-800 ring-ocean-700/20",
  enviado: "bg-seafoam-50 text-seafoam-600 ring-seafoam-500/30",
  confirmado: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  cancelado: "bg-red-50 text-red-600 ring-red-200",
};

export type TarjetaPedido = {
  tipo: TipoPedido;
  id: string;
  referencia: string;
  cliente: string;
  contacto: { telefono: string; email: string | null } | null;
  ubicacionId: string;
  ubicacion: string;
  unidades: number;
  total: string | null;
  etapa: Etapa;
  creadoEn: string;
  etapaEn: string;
  horasEnEtapa: number;
};

export type ColumnaTablero = { etapa: Etapa; texto: string; pedidos: TarjetaPedido[] };

export type DetallePedido = {
  tipo: TipoPedido;
  id: string;
  referencia: string;
  cliente: string;
  contacto: { telefono: string; email: string | null } | null;
  ubicacion: { id: string; nombre: string; direccion: string | null };
  etapa: Etapa;
  estadoTexto: string;
  etapaEn: string;
  creadoEn: string;
  nota: string | null;
  total: string | null;
  lineas: { itemId: string; nombre: string; cantidad: number; enviada: number | null; recibida: number | null; subtotal: string | null }[];
  factura: { id: string; numero: number } | null;
  firma: { nombre: string; cedula: string | null; fecha: string; observacion: string | null } | null;
  puedeRemito: boolean;
  eventos: { etapaAnterior: string | null; etapaNueva: string; nota: string | null; usuarioNombre: string | null; creadoEn: string }[];
  acciones: {
    siguiente: Etapa | null;
    siguienteTexto: string | null;
    puedeCancelar: boolean;
    puedeEntregar: boolean;
    requiereCantidades: boolean;
    esperaFirma: boolean;
  };
};

export type Alerta = {
  clave: string;
  nivel: "alta" | "media";
  titulo: string;
  detalle: string;
  ruta: string;
};

export const tablero = (filtro: { tipo?: TipoPedido; ubicacionId?: string }) => {
  const params = new URLSearchParams();
  if (filtro.tipo) params.set("tipo", filtro.tipo);
  if (filtro.ubicacionId) params.set("ubicacionId", filtro.ubicacionId);
  const query = params.toString() ? `?${params.toString()}` : "";
  return api.get<{ columnas: ColumnaTablero[] }>(`/seguimiento/tablero${query}`);
};

export const detallePedido = (tipo: TipoPedido, id: string) => api.get<DetallePedido>(`/seguimiento/pedidos/${tipo}/${id}`);

export const avanzarPedido = (
  tipo: TipoPedido,
  id: string,
  body: { etapa: Etapa; nota?: string; lineas?: { itemId: string; cantidad: number }[] },
) => api.post(`/seguimiento/pedidos/${tipo}/${id}/avanzar`, body);

export const cancelarPedido = (tipo: TipoPedido, id: string) => api.post(`/seguimiento/pedidos/${tipo}/${id}/cancelar`, {});

export const alertasDashboard = () => api.get<Alerta[]>("/seguimiento/alertas");

export const abrirRemito = (id: string) => api.getBlob(`/seguimiento/pedidos/acuario/${id}/remito.pdf`);

export function formatFechaHora(iso: string): string {
  return new Date(iso).toLocaleString("es-CR", {
    timeZone: "America/Costa_Rica",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Horas en etapa → texto corto para las tarjetas.
export function tiempoEnEtapa(horas: number): string {
  if (horas < 1) return "recién";
  if (horas < 48) return `${horas} h`;
  return `${Math.floor(horas / 24)} días`;
}
