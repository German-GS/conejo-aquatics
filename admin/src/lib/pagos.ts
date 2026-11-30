import type { MetodoPago } from "@/lib/facturas";

export type Pago = {
  id: string;
  monto: string;
  fecha: string;
  metodo: MetodoPago;
  referencia: string | null;
  anulado: boolean;
  // Tipo del comprobante adjunto (image/jpeg o application/pdf); null = sin comprobante.
  comprobanteTipo: string | null;
  creadoEn: string;
  factura: {
    id: string;
    numeroConsecutivo: number;
    total: string;
    cliente: { id: string; nombre: string };
  };
};

export const COMPROBANTE_MAX_MB = 8;
export const COMPROBANTE_ACEPTA = "image/jpeg,image/png,image/webp,application/pdf";

// Validación antes de subir (el servidor la repite): foto JPG/PNG/WebP o PDF, hasta 8 MB.
export function errorDeComprobante(archivo: File): string | null {
  if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(archivo.type)) {
    return "El comprobante tiene que ser una foto (JPG, PNG o WebP) o un PDF.";
  }
  if (archivo.size > COMPROBANTE_MAX_MB * 1024 * 1024) return `El comprobante pesa más de ${COMPROBANTE_MAX_MB} MB.`;
  return null;
}

// El comprobante es privado: se pide con sesión y se abre en otra pestaña.
export async function abrirComprobante(
  getBlob: (path: string) => Promise<Blob>,
  pagoId: string,
): Promise<void> {
  // window.open antes del await: si no, el navegador lo bloquea como ventana emergente.
  const ventana = window.open("", "_blank");
  try {
    const blob = await getBlob(`/pagos/${pagoId}/comprobante`);
    const url = URL.createObjectURL(blob);
    if (ventana) ventana.location.href = url;
    else window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (err) {
    ventana?.close();
    throw err;
  }
}
