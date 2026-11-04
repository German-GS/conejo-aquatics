export type ProductoMasVendido = {
  producto: string;
  itemId: string | null;
  codigo: string | null;
  unidades: number;
  monto: number;
  facturas: number;
  rangoCantidad: number;
  rangoMonto: number;
};

export type MasVendidos = {
  historicas: { facturas: number; total: number; desde: string | null; hasta: string | null };
  productos: ProductoMasVendido[];
};

export type ResumenPrevisualizacion = {
  clientesNuevos: number;
  clientesExistentes: number;
  facturasNuevas: number;
  facturasYaImportadas: number;
  facturasOmitidas: number;
  totalNuevo: number;
  lineasProducto: number;
  lineasEmparejadas: number;
  lineasAproximadas: number;
  lineasSinEmparejar: number;
  facturasSinDesglose: number;
  porCobrar: number;
};

export type Previsualizacion = {
  resumen: ResumenPrevisualizacion;
  plan: {
    problemas: { donde: string; mensaje: string; gravedad: "error" | "aviso" }[];
    productosSinEmparejar: { producto: string; veces: number; unidades: number }[];
    omitidas: { origenClave: string; filaExcel: number; cliente: string; monto: number; motivo: string }[];
  };
};

export type ResumenAplicacion = {
  clientesCreados: number;
  clientesYaExistian: number;
  facturasCreadas: number;
  facturasYaImportadas: number;
  facturasOmitidas: number;
  total: number;
};

// Cuántos productos llevan la insignia «Más vendido».
export const TOP_MAS_VENDIDOS = 10;
