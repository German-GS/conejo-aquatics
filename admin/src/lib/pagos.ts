import type { MetodoPago } from "@/lib/facturas";

export type Pago = {
  id: string;
  monto: string;
  fecha: string;
  metodo: MetodoPago;
  referencia: string | null;
  anulado: boolean;
  creadoEn: string;
  factura: {
    id: string;
    numeroConsecutivo: number;
    total: string;
    cliente: { id: string; nombre: string };
  };
};
