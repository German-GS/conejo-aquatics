import { api } from "@/lib/api";

// Enlaces del acuario: firma de liquidación (5 días) y portal de reposición (permanente).
// Los pedidos de reposición se gestionan en el tablero de pedidos.

export type EnlaceGenerado = { url: string; expiraEn?: string };

export const crearEnlaceLiquidacion = (ubicacionId: string, desde: string, hasta: string) =>
  api.post<EnlaceGenerado>(`/consignacion/ubicaciones/${ubicacionId}/liquidacion-enlace`, { desde, hasta });

export const crearEnlacePortal = (ubicacionId: string) =>
  api.post<EnlaceGenerado>(`/consignacion/ubicaciones/${ubicacionId}/portal-enlace`, {});

// Pedido de reposición armado a mano por Conejo: productos que se pueden enviar hoy y creación + enlace de entrega.
export type ProductoPedido = { itemId: string; nombre: string; codigo: string | null; disponible: number; enAcuario: number };

export const productosPedido = (ubicacionId: string) =>
  api.get<ProductoPedido[]>(`/consignacion/ubicaciones/${ubicacionId}/productos-pedido`);

export const crearPedidoReposicion = (ubicacionId: string, lineas: { itemId: string; cantidad: number }[], nota?: string) =>
  api.post<{ id: string; numero: number; url: string }>(`/consignacion/ubicaciones/${ubicacionId}/solicitudes`, { lineas, nota });

// Enlace de entrega de un pedido existente (el anterior deja de funcionar).
export const crearEnlaceEntrega = (solicitudId: string) =>
  api.post<EnlaceGenerado>(`/consignacion/solicitudes/${solicitudId}/enlace`, {});
