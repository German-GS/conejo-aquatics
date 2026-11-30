import { useRef, useState } from "react";
import { Loader2, Paperclip, Trash2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { COMPROBANTE_ACEPTA, abrirComprobante, errorDeComprobante } from "@/lib/pagos";

// Ver / adjuntar / cambiar / quitar el comprobante de un pago ya registrado.
export function ComprobanteBoton({
  pagoId,
  tipo,
  puedeEditar,
  onCambio,
}: {
  pagoId: string;
  tipo: string | null;
  puedeEditar: boolean;
  onCambio: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accion(fn: () => Promise<unknown>, mensaje: string) {
    setOcupado(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : mensaje);
    } finally {
      setOcupado(false);
    }
  }

  function subir(f: File | undefined) {
    if (!f) return;
    const problema = errorDeComprobante(f);
    if (problema) return setError(problema);
    void accion(async () => {
      await api.upload(`/pagos/${pagoId}/comprobante`, f);
      onCambio();
    }, "No se pudo subir el comprobante.");
    if (input.current) input.current.value = "";
  }

  const boton = "flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-semibold";
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <input ref={input} type="file" accept={COMPROBANTE_ACEPTA} className="hidden" onChange={(e) => subir(e.target.files?.[0])} />
      {tipo ? (
        <>
          <button
            type="button"
            disabled={ocupado}
            onClick={() => accion(() => abrirComprobante(api.getBlob, pagoId), "No se pudo abrir el comprobante.")}
            className={`${boton} bg-seafoam-50 text-seafoam-600 hover:bg-seafoam-100`}
          >
            {ocupado ? <Loader2 className="h-3 w-3 animate-spin" /> : <Paperclip className="h-3 w-3" />}
            Comprobante
          </button>
          {puedeEditar && (
            <>
              <button type="button" disabled={ocupado} onClick={() => input.current?.click()} className={`${boton} text-abyss-900/50 hover:bg-mist-100`}>
                Cambiar
              </button>
              <button
                type="button"
                disabled={ocupado}
                title="Quitar el comprobante"
                onClick={() =>
                  accion(async () => {
                    await api.delete(`/pagos/${pagoId}/comprobante`);
                    onCambio();
                  }, "No se pudo quitar el comprobante.")
                }
                className="rounded-lg p-1 text-abyss-900/35 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </>
      ) : (
        puedeEditar && (
          <button type="button" disabled={ocupado} onClick={() => input.current?.click()} className={`${boton} text-ocean-700 hover:bg-mist-100`}>
            {ocupado ? <Loader2 className="h-3 w-3 animate-spin" /> : <Paperclip className="h-3 w-3" />}
            Adjuntar comprobante
          </button>
        )
      )}
      {error && <span className="w-full text-xs font-medium text-red-600">{error}</span>}
    </span>
  );
}
