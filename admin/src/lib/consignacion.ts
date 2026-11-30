import { api } from "@/lib/api";

// Un acuario con mercancía de Conejo en consignación, con lo que ha vendido.
export type AcuarioConsignacion = {
  id: string;
  nombre: string;
  activa: boolean;
  direccion: string | null;
  porcentajeComision: string | null;
  unidadesLocal: number;
  ventasLocal: string;
  unidadesWeb: number;
  ventasWeb: string;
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

// Lo que cobra el acuario de comisión hasta hoy (sin liquidar): sus ventas × su porcentaje.
export function comisionAcumulada(a: AcuarioConsignacion): number {
  const pct = Number(a.porcentajeComision ?? 0);
  return ((Number(a.ventasLocal) + Number(a.ventasWeb)) * pct) / 100;
}
