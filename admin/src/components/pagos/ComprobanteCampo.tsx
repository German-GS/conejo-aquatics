import { useRef, useState } from "react";
import { FileText, Paperclip, X } from "lucide-react";
import { COMPROBANTE_ACEPTA, COMPROBANTE_MAX_MB, errorDeComprobante } from "@/lib/pagos";

// Campo para elegir la foto o el PDF del comprobante de pago. Solo escoge el archivo: quien lo usa lo
// sube cuando el pago ya existe (así queda ligado a ese pago y a su factura).
export function ComprobanteCampo({
  archivo,
  onChange,
  etiqueta = "Comprobante de pago (opcional)",
}: {
  archivo: File | null;
  onChange: (archivo: File | null) => void;
  etiqueta?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  function elegir(f: File | undefined) {
    if (!f) return;
    const problema = errorDeComprobante(f);
    setError(problema);
    if (!problema) onChange(f);
    if (input.current) input.current.value = "";
  }

  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">{etiqueta}</label>
      <input ref={input} type="file" accept={COMPROBANTE_ACEPTA} className="hidden" onChange={(e) => elegir(e.target.files?.[0])} />
      {archivo ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-abyss-900/10 bg-white px-3 py-2 text-sm">
          <FileText className="h-4 w-4 shrink-0 text-ocean-700" />
          <span className="min-w-0 flex-1 truncate text-abyss-900/80">{archivo.name}</span>
          <span className="shrink-0 text-xs text-abyss-900/40">{archivo.size < 1024 * 1024 ? `${Math.max(1, Math.round(archivo.size / 1024))} KB` : `${(archivo.size / 1024 / 1024).toFixed(1)} MB`}</span>
          <button
            type="button"
            onClick={() => onChange(null)}
            title="Quitar el archivo"
            className="rounded-full p-1 text-abyss-900/40 hover:bg-mist-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-abyss-900/20 bg-mist-50 px-3 py-2.5 text-sm font-medium text-abyss-900/60 hover:bg-white"
        >
          <Paperclip className="h-4 w-4" />
          Foto o PDF · hasta {COMPROBANTE_MAX_MB} MB
        </button>
      )}
      {error && <p className="mt-1.5 text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}
