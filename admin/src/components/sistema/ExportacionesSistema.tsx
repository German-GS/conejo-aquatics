import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { descargarBlob } from "@/lib/sistema";

function hoy(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Costa_Rica" });
}
function haceDias(n: number): string {
  return new Date(Date.now() - n * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Costa_Rica" });
}

export function ExportacionesSistema() {
  const [desde, setDesde] = useState(haceDias(29));
  const [hasta, setHasta] = useState(hoy());
  const [bajando, setBajando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function exportar(ruta: "actividad" | "libro-diario", nombre: string) {
    setBajando(ruta);
    setError(null);
    try {
      const blob = await api.getBlob(`/sistema/exportar/${ruta}?desde=${desde}&hasta=${hasta}`);
      descargarBlob(blob, `${nombre}-${desde}_a_${hasta}.csv`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo exportar.");
    } finally {
      setBajando(null);
    }
  }

  const inputClase =
    "rounded-xl border border-abyss-900/10 bg-mist-50 px-3 py-2 text-sm outline-none focus:border-turquoise-500 focus:bg-white";

  return (
    <div className="space-y-5">
      <p className="text-sm text-abyss-900/55">
        Copias de respaldo y de auditoría en CSV (se abren en Excel). Cada exportación queda anotada
        en la bitácora.
      </p>
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-abyss-900/5 bg-white p-5 shadow-sm">
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-abyss-900/45">Desde</label>
          <input type="date" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} className={inputClase} />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-abyss-900/45">Hasta</label>
          <input type="date" value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} className={inputClase} />
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {[
          { ruta: "actividad" as const, titulo: "Bitácora de actividad", texto: "Quién hizo qué y cuándo: catálogo, inventario, facturación, clientes, usuarios, seguridad y sistema.", nombre: "actividad" },
          { ruta: "libro-diario" as const, titulo: "Libro diario", texto: "Todos los asientos del período, una línea por cuenta, con su debe y haber.", nombre: "libro-diario" },
        ].map((e) => (
          <div key={e.ruta} className="rounded-2xl border border-abyss-900/5 bg-white p-5 shadow-sm">
            <h3 className="font-display text-base font-bold text-abyss-900">{e.titulo}</h3>
            <p className="mt-1 text-sm text-abyss-900/55">{e.texto}</p>
            <button
              onClick={() => exportar(e.ruta, e.nombre)}
              disabled={!!bajando}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-ocean-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-ocean-600 disabled:opacity-60"
            >
              {bajando === e.ruta ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              Descargar CSV
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
