export type VentaMensual = {
  periodo: string; // "2026-10"
  ventas: number;
  costo: number;
  utilidad: number;
  facturas: number;
};

export type VentaSemanal = {
  periodo: string; // lunes de la semana, "2026-10-19"
  ventas: number;
};

export type ProductoVendido = { producto: string; unidades: number; total: number };
export type ClienteTop = { cliente: string; facturas: number; total: number };
export type CobroMetodo = { metodo: string; pagos: number; total: number };

export type Rango = { desde: string; hasta: string };

export type AntiguedadCxC = {
  tramos: { clave: string; etiqueta: string; monto: number; facturas: number }[];
  total: number;
  saldoMayor: number;
  cuadra: boolean;
};
