import type { CondicionPago, TipoVenta } from "@/lib/facturas";

type ResumenTipo = {
  facturas: number;
  ventas: number;
  costo: number;
  utilidad: number;
  margen: number;
  unidades: number;
  ticket: number;
  porcentaje: number;
};

export type Agrupar = "dia" | "semana" | "mes";

export type InformeVentas = {
  desde: string;
  hasta: string;
  agrupar: Agrupar;
  resumen: {
    ventas: number;
    facturas: number;
    ticketPromedio: number;
    costo: number;
    utilidad: number;
    margen: number;
    cobrado: number;
    porCobrar: number;
    historicas: { facturas: number; ventas: number };
    descuentos: { monto: number; facturas: number };
    // Notas de crédito emitidas en el período (ya restadas de las ventas).
    devoluciones: number;
    // Unidades regaladas por promociones al por mayor y su costo (ya incluido en el costo de ventas).
    bonificaciones: { unidades: number; costo: number };
  };
  porTipo: Record<TipoVenta, ResumenTipo>;
  porCondicion: { condicion: CondicionPago; facturas: number; ventas: number }[];
  serie: { periodo: string; detalle: number; mayoreo: number }[];
  productos: {
    producto: string;
    unidades: number;
    unidadesDetalle: number;
    unidadesMayoreo: number;
    ventas: number;
    ventasDetalle: number;
    ventasMayoreo: number;
  }[];
  clientes: { cliente: string; tipo: TipoVenta; facturas: number; ventas: number }[];
  facturas: {
    numero: number;
    fecha: string;
    cliente: string;
    tipo: TipoVenta;
    condicion: CondicionPago;
    total: number;
    estado: string;
  }[];
  facturasTruncadas: boolean;
  cuadre: { ventasMayor: number; ventasFacturas: number; cuadra: boolean };
};
