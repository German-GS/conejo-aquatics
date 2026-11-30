import { api } from "@/lib/api";

// Un acuario con mercancía de Conejo en consignación, con sus saldos.
export type AcuarioConsignacion = {
  id: string;
  nombre: string;
  activa: boolean;
  direccion: string | null;
  unidadesLocal: number;
  // Ventas directas en su local, valoradas al precio para el acuario.
  ventasLocal: string;
  unidadesWeb: number;
  ventasWeb: string;
  // Positivo: el acuario nos debe. Negativo: le debemos (o nos pagó de más).
  porCobrar: string;
  porPagar: string;
  enExistencia: number;
  valorExistencia: string;
};

// Venta registrada por el acuario en su local (la factura la emite el acuario).
export type VentaConsignacion = {
  id: string;
  cantidad: number;
  precioUnitario: string;
  total: string;
  fechaVenta: string;
  facturaAcuario: string | null;
  anulada: boolean;
  creadoEn: string;
  ubicacionId: string;
  ubicacionNombre: string;
  itemId: string;
  itemNombre: string;
  itemCodigo: string | null;
  creadoPorNombre: string | null;
};

export const resumenConsignacion = () => api.get<AcuarioConsignacion[]>("/consignacion/resumen");
export const ventasConsignacion = () => api.get<VentaConsignacion[]>("/consignacion/ventas");
export const registrarCobroAcuario = (ubicacionId: string, monto: number) =>
  api.post(`/consignacion/ubicaciones/${ubicacionId}/cobro`, { monto });
export const registrarPagoAcuario = (ubicacionId: string, monto: number) =>
  api.post(`/consignacion/ubicaciones/${ubicacionId}/pago`, { monto });

export type LineaConteo = {
  itemId: string;
  nombre: string;
  codigo: string | null;
  enSistema: number;
  recibido: number;
  vendidoWeb: number;
  vendidoLocal: number;
  precioAcuario: string | null;
};

export type ConteoAcuario = {
  ubicacion: { id: string; nombre: string };
  lineas: LineaConteo[];
  porCobrar: string;
  porPagar: string;
};

export const conteoAcuario = (ubicacionId: string) =>
  api.get<ConteoAcuario>(`/consignacion/ubicaciones/${ubicacionId}/conteo`);
export const aplicarConteoAcuario = (ubicacionId: string, lineas: { itemId: string; contado: number }[]) =>
  api.post(`/consignacion/ubicaciones/${ubicacionId}/conteo`, { lineas });
export const compensarAcuario = (ubicacionId: string) =>
  api.post<{ compensado: number }>(`/consignacion/ubicaciones/${ubicacionId}/compensar`, {});
