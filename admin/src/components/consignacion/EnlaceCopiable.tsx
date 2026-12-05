import { useState } from "react";
import { Check, Copy } from "lucide-react";

// Muestra un enlace con botón para copiarlo.
export function EnlaceCopiable({ url, nota, expiraEn }: { url: string; nota?: string; expiraEn?: string }) {
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    await navigator.clipboard.writeText(url);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  }

  return (
    <div className="space-y-2 rounded-xl bg-mist-50 p-3.5">
      <div className="flex items-center gap-2">
        <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 rounded-lg border border-abyss-900/10 bg-white px-3 py-2 font-mono text-xs" />
        <button
          type="button"
          onClick={copiar}
          className="flex shrink-0 items-center gap-1.5 rounded-lg bg-ocean-700 px-3 py-2 text-xs font-semibold text-white"
        >
          {copiado ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copiado ? "Copiado" : "Copiar"}
        </button>
      </div>
      {expiraEn && (
        <p className="text-xs text-abyss-900/60">Vence el {new Date(expiraEn).toLocaleString("es-CR", { timeZone: "America/Costa_Rica", dateStyle: "medium", timeStyle: "short" })}.</p>
      )}
      {nota && <p className="text-xs text-abyss-900/60">{nota}</p>}
    </div>
  );
}
