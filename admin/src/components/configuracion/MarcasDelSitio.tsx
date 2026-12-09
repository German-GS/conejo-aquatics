import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, Pencil, Plus, Sparkles, Trash2, X } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { InventarioItem } from "@/lib/inventario";
import { inputClase } from "@/lib/estilos";
import { ConfirmDialog } from "@/components/ConfirmDialog";

export type Marca = { id: string; nombre: string; slug: string; productos: number };

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

// Catálogo de marcas: se crean aquí, se asignan a los productos (uno a uno o en bloque desde Reclasificar)
// y la tienda en línea las ofrece como filtro.
export function MarcasDelSitio() {
  const { tienePermiso } = useAuth();
  const puedeGestionar = tienePermiso("catalogo.gestionar");
  const [marcas, setMarcas] = useState<Marca[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [nueva, setNueva] = useState("");
  const [creando, setCreando] = useState(false);
  const [editando, setEditando] = useState<{ id: string; nombre: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [eliminar, setEliminar] = useState<Marca | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const [sugerencias, setSugerencias] = useState<Sugerencia[] | null>(null);

  async function cargar() {
    try {
      setMarcas(await api.get<Marca[]>("/marcas"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudieron cargar las marcas.");
    }
  }
  useEffect(() => {
    void cargar();
  }, []);

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    if (!nueva.trim()) return;
    setCreando(true);
    setError(null);
    try {
      await api.post("/marcas", { nombre: nueva });
      setNueva("");
      setAviso("Marca creada.");
      await cargar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo crear la marca.");
    } finally {
      setCreando(false);
    }
  }

  async function renombrar() {
    if (!editando) return;
    setGuardando(true);
    setError(null);
    try {
      await api.patch(`/marcas/${editando.id}`, { nombre: editando.nombre });
      setEditando(null);
      setAviso("Marca renombrada.");
      await cargar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo renombrar.");
    } finally {
      setGuardando(false);
    }
  }

  async function confirmarEliminar() {
    if (!eliminar) return;
    setEliminando(true);
    try {
      await api.delete(`/marcas/${eliminar.id}`);
      setEliminar(null);
      setAviso("Marca eliminada.");
      await cargar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo eliminar.");
      setEliminar(null);
    } finally {
      setEliminando(false);
    }
  }

  async function abrirSugerencias() {
    setError(null);
    try {
      const items = await api.get<InventarioItem[]>("/inventario/catalogo");
      setSugerencias(calcularSugerencias(items, marcas ?? []));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo revisar el catálogo.");
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-abyss-900">Marcas</h3>
          <p className="max-w-xl text-sm text-abyss-900/55">
            Catálogo de marcas (Jebao, Mantis, Aquaforest…). Cada producto puede tener una; en la tienda en línea los clientes pueden filtrar por marca.
            Se asignan en el detalle del producto o en bloque desde Catálogo → Reclasificar.
          </p>
        </div>
        {puedeGestionar && (
          <button
            onClick={abrirSugerencias}
            className="inline-flex items-center gap-2 rounded-xl bg-turquoise-50 px-3.5 py-2 text-sm font-semibold text-ocean-700 hover:bg-turquoise-100"
          >
            <Sparkles className="h-4 w-4" /> Sugerir desde los nombres
          </button>
        )}
      </div>

      {error && <p className="mb-3 rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-600">{error}</p>}
      {aviso && (
        <p className="mb-3 flex items-center gap-2 rounded-xl bg-seafoam-50 px-4 py-2.5 text-sm font-medium text-seafoam-600">
          <Check className="h-4 w-4" /> {aviso}
        </p>
      )}

      {puedeGestionar && (
        <form onSubmit={crear} className="mb-4 flex max-w-md gap-2">
          <input value={nueva} onChange={(e) => setNueva(e.target.value)} placeholder="Nueva marca (ej. Jebao)" aria-label="Nueva marca" className={inputClase} />
          <button
            disabled={creando || !nueva.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-ocean-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-ocean-800 disabled:opacity-40"
          >
            {creando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Agregar
          </button>
        </form>
      )}

      {!marcas && !error && <p className="text-sm text-abyss-900/45">Cargando…</p>}
      {marcas && marcas.length === 0 && <p className="rounded-xl bg-mist-50 px-4 py-6 text-center text-sm text-abyss-900/50">Todavía no hay marcas.</p>}
      {marcas && marcas.length > 0 && (
        <ul className="divide-y divide-abyss-900/5 overflow-hidden rounded-2xl border border-abyss-900/5 bg-white">
          {marcas.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-4 py-2.5">
              {editando?.id === m.id ? (
                <form
                  className="flex flex-1 items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void renombrar();
                  }}
                >
                  <input autoFocus value={editando.nombre} onChange={(e) => setEditando({ id: m.id, nombre: e.target.value })} className={inputClase} aria-label="Nombre de la marca" />
                  <button disabled={guardando || !editando.nombre.trim()} className="rounded-lg bg-ocean-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40">
                    Guardar
                  </button>
                  <button type="button" onClick={() => setEditando(null)} aria-label="Cancelar" className="rounded-lg p-2 text-abyss-900/45 hover:bg-mist-100">
                    <X className="h-4 w-4" />
                  </button>
                </form>
              ) : (
                <>
                  <span className="flex-1 text-sm font-medium text-abyss-900">{m.nombre}</span>
                  <span className="text-xs text-abyss-900/45">
                    {m.productos} producto{m.productos === 1 ? "" : "s"}
                  </span>
                  {puedeGestionar && (
                    <>
                      <button onClick={() => setEditando({ id: m.id, nombre: m.nombre })} aria-label={`Renombrar ${m.nombre}`} className="rounded-lg p-1.5 text-abyss-900/40 hover:bg-mist-100 hover:text-ocean-700">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button onClick={() => setEliminar(m)} aria-label={`Eliminar ${m.nombre}`} className="rounded-lg p-1.5 text-abyss-900/40 hover:bg-red-50 hover:text-red-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {eliminar && (
        <ConfirmDialog
          title={`Eliminar «${eliminar.nombre}»`}
          message={
            eliminar.productos > 0
              ? `Los ${eliminar.productos} productos de esta marca quedan sin marca. No se borra ningún producto.`
              : "La marca no tiene productos."
          }
          loading={eliminando}
          onConfirm={confirmarEliminar}
          onCancel={() => setEliminar(null)}
        />
      )}

      {sugerencias && (
        <SugerenciasModal
          sugerencias={sugerencias}
          onClose={() => setSugerencias(null)}
          onListo={async (texto) => {
            setSugerencias(null);
            setAviso(texto);
            await cargar();
          }}
        />
      )}
    </div>
  );
}

type Sugerencia = { nombre: string; existeId: string | null; itemIds: string[] };

// Propone marcas a partir de la primera palabra del nombre de los productos sin marca (muchos vienen del Excel como
// «Jebao CBF-4000»). Cuenta como marca si se repite en 2 o más productos o ya existe en el catálogo de marcas.
function calcularSugerencias(items: InventarioItem[], marcas: Marca[]): Sugerencia[] {
  const existentes = new Map(marcas.map((m) => [normalizar(m.nombre), m.id]));
  const grupos = new Map<string, { nombre: string; ids: string[] }>();
  for (const it of items) {
    if (it.marca) continue;
    const palabra = it.nombre.trim().split(/\s+/)[0] ?? "";
    if (palabra.length < 3 || /^\d/.test(palabra)) continue;
    const clave = normalizar(palabra);
    const g = grupos.get(clave) ?? { nombre: palabra, ids: [] };
    g.ids.push(it.id);
    grupos.set(clave, g);
  }
  return [...grupos.entries()]
    .filter(([clave, g]) => g.ids.length >= 2 || existentes.has(clave))
    .map(([clave, g]) => ({ nombre: g.nombre, existeId: existentes.get(clave) ?? null, itemIds: g.ids }))
    .sort((a, b) => b.itemIds.length - a.itemIds.length);
}

function SugerenciasModal({
  sugerencias,
  onClose,
  onListo,
}: {
  sugerencias: Sugerencia[];
  onClose: () => void;
  onListo: (texto: string) => void | Promise<void>;
}) {
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [nombres, setNombres] = useState<Record<string, string>>(() => Object.fromEntries(sugerencias.map((s) => [s.nombre, s.nombre])));
  const [aplicando, setAplicando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const total = useMemo(() => sugerencias.filter((s) => marcadas.has(s.nombre)).reduce((n, s) => n + s.itemIds.length, 0), [sugerencias, marcadas]);

  async function aplicar() {
    setAplicando(true);
    setError(null);
    let hechas = 0;
    try {
      for (const s of sugerencias.filter((x) => marcadas.has(x.nombre))) {
        const marcaId = s.existeId ?? (await api.post<{ id: string }>("/marcas", { nombre: nombres[s.nombre] || s.nombre })).id;
        await api.patch("/inventario/clasificar", { itemIds: s.itemIds, marcaId });
        hechas += s.itemIds.length;
      }
      await onListo(`Listo: ${hechas} producto${hechas === 1 ? "" : "s"} con marca asignada.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo completar.");
      setAplicando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-abyss-950/40 px-4">
      <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl bg-white p-6 shadow-2xl">
        <h3 className="font-display text-lg font-bold text-abyss-900">Marcas sugeridas</h3>
        <p className="mt-1 text-sm text-abyss-900/55">
          Salen de la primera palabra del nombre de productos que aún no tienen marca. Marca las correctas (puedes corregir el nombre) y se crean y asignan de una vez.
        </p>
        {sugerencias.length === 0 ? (
          <p className="my-8 text-center text-sm text-abyss-900/50">No encontré marcas nuevas para sugerir.</p>
        ) : (
          <ul className="my-4 flex-1 space-y-1 overflow-y-auto">
            {sugerencias.map((s) => (
              <li key={s.nombre} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-mist-50">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-ocean-700"
                  checked={marcadas.has(s.nombre)}
                  onChange={() =>
                    setMarcadas((m) => {
                      const n = new Set(m);
                      if (n.has(s.nombre)) n.delete(s.nombre);
                      else n.add(s.nombre);
                      return n;
                    })
                  }
                />
                {s.existeId ? (
                  <span className="flex-1 text-sm font-medium text-abyss-900">
                    {s.nombre} <span className="text-xs font-normal text-abyss-900/40">(ya existe)</span>
                  </span>
                ) : (
                  <input
                    value={nombres[s.nombre]}
                    onChange={(e) => setNombres((n) => ({ ...n, [s.nombre]: e.target.value }))}
                    aria-label={`Nombre de la marca ${s.nombre}`}
                    className="min-w-0 flex-1 rounded-lg border border-abyss-900/10 px-2.5 py-1 text-sm"
                  />
                )}
                <span className="text-xs text-abyss-900/45">{s.itemIds.length} productos</span>
              </li>
            ))}
          </ul>
        )}
        {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button onClick={onClose} disabled={aplicando} className="rounded-xl px-4 py-2.5 text-sm font-medium text-abyss-900/60 hover:bg-mist-100">
            Cancelar
          </button>
          <button
            onClick={aplicar}
            disabled={aplicando || marcadas.size === 0}
            className="rounded-xl bg-ocean-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-ocean-800 disabled:opacity-40"
          >
            {aplicando ? "Aplicando…" : `Crear y asignar (${total} productos)`}
          </button>
        </div>
      </div>
    </div>
  );
}
