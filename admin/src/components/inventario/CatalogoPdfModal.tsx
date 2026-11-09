import { useEffect, useState } from "react";
import { ChevronDown, FileText, Loader2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { descargarBlob } from "@/lib/sistema";
import { inputClase } from "@/lib/estilos";
import { Modal } from "@/components/Modal";

type NodoCategoria = { id: string; nombre: string; hijos: NodoCategoria[] };

// Aplana el árbol de secciones con sangría: «Agua dulce», «  Peces»…
function aplanar(nodos: NodoCategoria[], nivel = 0): { id: string; etiqueta: string }[] {
  return nodos.flatMap((n) => [
    { id: n.id, etiqueta: `${"  ".repeat(nivel)}${n.nombre}` },
    ...aplanar(n.hijos, nivel + 1),
  ]);
}

// Catálogo en PDF para mandar a los clientes: foto, código y precio al detalle.
export function CatalogoPdfModal({ onClose }: { onClose: () => void }) {
  const [secciones, setSecciones] = useState<{ id: string; etiqueta: string }[]>([]);
  const [categoriaId, setCategoriaId] = useState("");
  const [conAgotados, setConAgotados] = useState(false);
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<NodoCategoria[]>("/publico/categorias")
      .then((arbol) => setSecciones(aplanar(arbol)))
      .catch(() => undefined); // sin secciones se puede igual descargar todo el catálogo
  }, []);

  async function descargar() {
    setGenerando(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (categoriaId) params.set("categoriaId", categoriaId);
      if (conAgotados) params.set("existencias", "todos");
      const blob = await api.getBlob(`/inventario/catalogo.pdf?${params}`);
      const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Costa_Rica" });
      descargarBlob(blob, `catalogo-conejo-aquatics-${hoy}.pdf`);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo generar el catálogo.");
    } finally {
      setGenerando(false);
    }
  }

  return (
    <Modal titulo="Catálogo en PDF" subtitulo="Para enviar a los clientes" icono={<FileText className="h-4 w-4" />} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-abyss-900/60">
          Lleva la foto, el código y el <strong>precio al detalle</strong> de cada producto, agrupados por sección. No
          incluye costos ni precios de mayoreo.
        </p>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Sección</label>
          <div className="relative">
            <select
              value={categoriaId}
              onChange={(e) => setCategoriaId(e.target.value)}
              className={`${inputClase} appearance-none pr-9`}
            >
              <option value="">Todo el catálogo</option>
              {secciones.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.etiqueta}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/35" />
          </div>
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 text-sm text-abyss-900/70">
          <input
            type="checkbox"
            checked={conAgotados}
            onChange={(e) => setConAgotados(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-turquoise-500"
          />
          <span>
            Incluir también los productos agotados
            <span className="block text-xs text-abyss-900/45">Salen marcados como «Agotado». Si no, solo los que hay en existencia.</span>
          </span>
        </label>

        {error && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>}

        <div className="flex gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-abyss-900/10 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={descargar}
            disabled={generando}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 py-2.5 text-sm font-semibold text-white disabled:opacity-70"
          >
            {generando && <Loader2 className="h-4 w-4 animate-spin" />}
            {generando ? "Generando…" : "Descargar PDF"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
