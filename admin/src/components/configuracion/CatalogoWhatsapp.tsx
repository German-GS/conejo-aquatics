import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, MessageCircle } from "lucide-react";
import { api, ApiError } from "@/lib/api";

type Estado = {
  url: string;
  total: number;
  publicados: number;
  sinFoto: number;
  sinPrecio: number;
  agotados: number;
};

// Dirección que se le da a Meta (Commerce Manager) para que arme el catálogo de
// WhatsApp Business con los productos de la tienda, y se actualice sola.
export function CatalogoWhatsapp() {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    api
      .get<Estado>("/publico/catalogo-whatsapp/estado")
      .then(setEstado)
      .catch((err) => setError(err instanceof ApiError ? err.message : "No se pudo cargar el estado."));
  }, []);

  async function copiar() {
    if (!estado) return;
    try {
      await navigator.clipboard.writeText(estado.url);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setError("No se pudo copiar: seleccioná la dirección y copiala a mano.");
    }
  }

  return (
    <div>
      <div className="mb-4">
        <h3 className="flex items-center gap-2 font-display text-base font-bold text-abyss-900">
          <MessageCircle className="h-4 w-4 text-seafoam-600" />
          Catálogo de WhatsApp
        </h3>
        <p className="text-sm text-abyss-900/55">
          Los productos de la tienda para mostrarlos en WhatsApp Business. Meta lee esta lista sola cada cierto tiempo,
          así que lo que cambies en el inventario (precios, existencias, fotos) llega al catálogo sin cargarlo dos veces.
        </p>
      </div>

      {error && <p className="mb-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>}

      <div className="space-y-5 rounded-2xl border border-abyss-900/5 bg-white p-5 shadow-sm">
        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Dirección de la lista de productos</label>
          <div className="flex gap-2">
            <input
              readOnly
              value={estado?.url ?? "Cargando…"}
              onFocus={(e) => e.currentTarget.select()}
              className="min-w-0 flex-1 rounded-xl border border-abyss-900/10 bg-mist-50 px-3.5 py-2.5 font-mono text-xs text-abyss-900/70 outline-none"
            />
            <button
              onClick={copiar}
              disabled={!estado}
              className="flex shrink-0 items-center gap-1.5 rounded-xl bg-ocean-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {copiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copiado ? "Copiada" : "Copiar"}
            </button>
          </div>
        </div>

        {estado && (
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-seafoam-50 px-4 py-3">
              <p className="text-xs font-medium text-seafoam-600">Se publican</p>
              <p className="font-display text-xl font-bold text-abyss-900">{estado.publicados}</p>
              <p className="text-xs text-abyss-900/50">
                de {estado.total} productos{estado.agotados > 0 && ` · ${estado.agotados} agotados (salen como agotado)`}
              </p>
            </div>
            <div className={`rounded-xl px-4 py-3 ${estado.sinFoto > 0 ? "bg-amber-50" : "bg-mist-50"}`}>
              <p className="text-xs font-medium text-amber-700">Sin foto: no entran</p>
              <p className="font-display text-xl font-bold text-abyss-900">{estado.sinFoto}</p>
              <p className="text-xs text-abyss-900/50">Meta exige foto. Subila desde Inventario y entran solos.</p>
            </div>
            <div className="rounded-xl bg-mist-50 px-4 py-3">
              <p className="text-xs font-medium text-abyss-900/60">Sin precio: no entran</p>
              <p className="font-display text-xl font-bold text-abyss-900">{estado.sinPrecio}</p>
              <p className="text-xs text-abyss-900/50">Solo se muestra el precio de detalle.</p>
            </div>
          </div>
        )}

        <div className="rounded-xl bg-mist-50/70 p-4 text-sm text-abyss-900/65">
          <p className="mb-2 font-semibold text-abyss-900">Cómo conectarlo (una sola vez)</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>
              Entrá a{" "}
              <a
                href="https://business.facebook.com/commerce"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-0.5 font-semibold text-ocean-700 hover:underline"
              >
                Commerce Manager <ExternalLink className="h-3 w-3" />
              </a>{" "}
              con la cuenta de Meta del negocio.
            </li>
            <li>Creá un catálogo de tipo «Comercio electrónico» (o usá el que ya tengan).</li>
            <li>
              En <strong>Productos → Fuentes de datos → Lista de datos</strong>, elegí «Usar un enlace» y pegá la
              dirección de arriba. Programá la actualización (por ejemplo cada hora).
            </li>
            <li>
              En <strong>Configuración → Canales de ventas</strong>, conectá el catálogo a la cuenta de WhatsApp Business.
            </li>
          </ol>
          <p className="mt-2 text-xs text-abyss-900/50">
            El catálogo muestra los productos; el cliente pide por chat y el pedido se factura como siempre. Los nombres de
            los menús de Meta pueden variar un poco.
          </p>
        </div>
      </div>
    </div>
  );
}
