// "anonimo" es el cliente de mostrador: lo crea el sistema, no se edita ni se elige al crear.
export type TipoCliente = "detalle" | "mayorista" | "anonimo";

export type Cliente = {
  id: string;
  nombre: string;
  email: string | null;
  telefono?: string | null;
  ubicacion?: string | null;
  tipoCliente: TipoCliente;
  activo: boolean;
  // Solo mayoristas: autorizado para tener un acuario en consignación.
  consignacionHabilitada: boolean;
  creadoEn: string;
};

export const TIPO_CLIENTE_LABELS: Record<TipoCliente, string> = {
  detalle: "Detalle",
  mayorista: "Mayorista",
  anonimo: "Mostrador",
};
