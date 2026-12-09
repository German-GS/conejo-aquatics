import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Check, ChevronDown, ImageOff, Loader2, Search } from "lucide-react";
import { api, ApiError, API_URL } from "@/lib/api";
import type { InventarioItem } from "@/lib/inventario";
import { aplanarArbol, type NodoCategoria } from "@/lib/categorias";
import { inputClase } from "@/lib/estilos";

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function idsDeLaRama(n: NodoCategoria): string[] {
  return [n.id, ...n.hijos.flatMap(idsDeLaRama)];
}
function buscarNodo(arbol: NodoCategoria[], id: string): NodoCategoria | undefined {
  for (const n of arbol) {
    if (n.id === id) return n;
    const h = buscarNodo(n.hijos, id);
    if (h) return h;
  }
  return undefined;
}

// Desplegable con el mismo alto y bordes que los demás campos (el nativo se ve más bajo y plano).
function Selector({ className = "", children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className={`relative ${className}`}>
      <select
        {...props}
        className="h-11 w-full appearance-none truncate rounded-xl border border-abyss-900/10 bg-mist-50 pl-3.5 pr-10 text-sm text-abyss-900 outline-none focus:border-turquoise-500 focus:bg-white focus:ring-2 focus:ring-turquoise-500/20 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/40" />
    </div>
  );
}

// Miniatura del producto para reconocerlo de un vistazo (si no tiene foto o no carga, un icono).
function Miniatura({ item }: { item: InventarioItem }) {
  const [rota, setRota] = useState(false);
  return (
    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-mist-50 ring-1 ring-abyss-900/5">
      {item.imagenUrl && !rota ? (
        <img src={`${API_URL}${item.imagenUrl}`} alt="" loading="lazy" onError={() => setRota(true)} className="h-full w-full object-cover" />
      ) : (
        <ImageOff className="h-5 w-5 text-abyss-900/25" />
      )}
    </div>
  );
}

// Reclasificar el catálogo en bloque: se buscan y marcan productos y, a todos a la vez, se cambia su sección
// principal o se agregan / quitan otras secciones donde también deben aparecer.
export default function ReclasificarPage() {
  const [arbol, setArbol] = useState<NodoCategoria[] | null>(null);
  const [items, setItems] = useState<InventarioItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [aplicando, setAplicando] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState(""); // "" todo · "sin" sin clasificar · id de sección
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());
  const [principal, setPrincipal] = useState("");
  const [agregar, setAgregar] = useState("");
  const [quitar, setQuitar] = useState("");
  const [marca, setMarca] = useState(""); // "" sin cambio · "__ninguna" quitar marca · id
  const [marcas, setMarcas] = useState<{ id: string; nombre: string }[]>([]);

  async function cargar() {
    try {
      const [cats, prods] = await Promise.all([
        api.get<NodoCategoria[]>("/categorias"),
        api.get<InventarioItem[]>("/inventario/catalogo"),
      ]);
      setArbol(cats);
      setItems(prods);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cargar el catálogo.");
    }
  }
  useEffect(() => {
    void cargar();
    api.get<{ id: string; nombre: string }[]>("/marcas").then(setMarcas).catch(() => setMarcas([]));
  }, []);

  const opciones = useMemo(() => (arbol ? aplanarArbol(arbol) : []), [arbol]);

  const visibles = useMemo(() => {
    if (!items) return [];
    const q = normalizar(busqueda.trim());
    const rama = filtro && filtro !== "sin" && arbol ? new Set(idsDeLaRama(buscarNodo(arbol, filtro) ?? { id: "", nombre: "", slug: "", orden: 0, hijos: [] })) : null;
    return items
      .filter((i) => {
        if (filtro === "sin" && (i.categoria || (i.categoriasExtra?.length ?? 0) > 0)) return false;
        if (rama && !(i.categoria && rama.has(i.categoria.id)) && !i.categoriasExtra?.some((c) => rama.has(c.id))) return false;
        if (!q) return true;
        return normalizar(`${i.nombre} ${i.codigo ?? ""} ${i.categoria?.nombre ?? ""}`).includes(q);
      })
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" }));
  }, [items, busqueda, filtro, arbol]);

  const todosMarcados = visibles.length > 0 && visibles.every((i) => seleccion.has(i.id));
  function alternarTodos() {
    setSeleccion((s) => {
      const n = new Set(s);
      if (todosMarcados) visibles.forEach((i) => n.delete(i.id));
      else visibles.forEach((i) => n.add(i.id));
      return n;
    });
  }
  function alternar(id: string) {
    setSeleccion((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  // Secciones extra que tienen los productos marcados (para ofrecer «quitar de…»).
  const extrasDeSeleccion = useMemo(() => {
    const m = new Map<string, string>();
    for (const i of items ?? []) if (seleccion.has(i.id)) for (const c of i.categoriasExtra ?? []) m.set(c.id, c.nombre);
    return [...m];
  }, [items, seleccion]);

  const nombreSeccion = (id: string) => opciones.find((o) => o.id === id)?.etiqueta.replace(/^[— ]+/, "") ?? "";
  const hayCambios = !!principal || !!agregar || !!quitar || !!marca;
  const ocultos = useMemo(() => {
    const v = new Set(visibles.map((i) => i.id));
    return [...seleccion].filter((id) => !v.has(id)).length;
  }, [seleccion, visibles]);

  function soltarOcultos() {
    const v = new Set(visibles.map((i) => i.id));
    setSeleccion((s) => new Set([...s].filter((id) => v.has(id))));
  }

  // Un solo botón: aplica a la vez todo lo que se eligió en los tres campos.
  async function guardar() {
    const cuerpo: { categoriaId?: string | null; marcaId?: string | null; agregar?: string[]; quitar?: string[] } = {};
    if (principal) cuerpo.categoriaId = principal === "__ninguna" ? null : principal;
    if (marca) cuerpo.marcaId = marca === "__ninguna" ? null : marca;
    if (agregar) cuerpo.agregar = [agregar];
    if (quitar) cuerpo.quitar = [quitar];
    const cambios = [
      principal && `sección principal → ${principal === "__ninguna" ? "Sin clasificar" : nombreSeccion(principal)}`,
      marca && `marca → ${marca === "__ninguna" ? "Sin marca" : (marcas.find((m) => m.id === marca)?.nombre ?? "")}`,
      agregar && `agregada «${nombreSeccion(agregar)}»`,
      quitar && `quitada «${extrasDeSeleccion.find(([id]) => id === quitar)?.[1] ?? ""}»`,
    ].filter(Boolean);
    setAplicando(true);
    setError(null);
    setAviso(null);
    try {
      const r = await api.patch<{ actualizados: number }>("/inventario/clasificar", { itemIds: [...seleccion], ...cuerpo });
      await cargar();
      setAviso(`Guardado: ${cambios.join(" · ")} en ${r.actualizados} producto${r.actualizados === 1 ? "" : "s"}.`);
      setPrincipal("");
      setAgregar("");
      setQuitar("");
      setMarca("");
      setSeleccion(new Set());
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo reclasificar.");
    } finally {
      setAplicando(false);
    }
  }

  const n = seleccion.size;
  const boton =
    "rounded-xl bg-ocean-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-ocean-800 disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <div className="space-y-5">
      <div>
        <Link to="/catalogo" className="mb-2 inline-flex items-center gap-1.5 text-sm font-medium text-abyss-900/55 hover:text-ocean-700">
          <ArrowLeft className="h-4 w-4" /> Volver al catálogo
        </Link>
        <h1 className="font-display text-2xl font-bold text-abyss-900">Reclasificar catálogo</h1>
        <p className="mt-1 max-w-3xl text-sm text-abyss-900/55">
          Marcá los productos y, a todos a la vez, cambiá su sección principal o agregales otras secciones donde también
          deben aparecer (por ejemplo, un filtro en «Equipo» y en «Agua Salada»). Se refleja en la tienda en línea.
        </p>
      </div>

      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>}
      {aviso && (
        <p className="flex items-center gap-2 rounded-xl bg-seafoam-50 px-4 py-3 text-sm font-medium text-seafoam-600">
          <Check className="h-4 w-4" /> {aviso}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[240px] flex-1 sm:max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/35" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar producto…"
            aria-label="Buscar producto"
            className={`${inputClase} !h-11 !pl-10`}
          />
        </div>
        <Selector value={filtro} onChange={(e) => setFiltro(e.target.value)} aria-label="Ver" className="w-full sm:w-72">
          <option value="">Ver todo el catálogo</option>
          <option value="sin">Solo sin clasificar</option>
          {opciones.map((o) => (
            <option key={o.id} value={o.id}>
              En: {o.etiqueta}
            </option>
          ))}
        </Selector>
        {items && (
          <span className="text-sm text-abyss-900/50">
            {visibles.length} de {items.length} · {n} marcado{n === 1 ? "" : "s"}
          </span>
        )}
      </div>

      {/* Barra de acciones: aparece al marcar productos y se queda visible al bajar. */}
      <div
        className={`sticky top-2 z-10 rounded-2xl border bg-white p-4 shadow-sm transition-colors ${
          n > 0 ? "border-ocean-700/30" : "border-abyss-900/5 opacity-70"
        }`}
      >
        <p className="mb-3 text-sm font-semibold text-abyss-900">
          {n > 0 ? `${n} producto${n === 1 ? "" : "s"} marcado${n === 1 ? "" : "s"}` : "Marcá uno o más productos para aplicar cambios"}
        </p>
        {ocultos > 0 && (
          <p className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-700">
            {ocultos} de los marcados no se ven con la búsqueda o filtro actual y también recibirían el cambio.
            <button onClick={soltarOcultos} className="font-semibold underline">Desmarcar los que no se ven</button>
          </p>
        )}
        <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-4">
          <Selector value={principal} onChange={(e) => setPrincipal(e.target.value)} disabled={n === 0} aria-label="Sección principal">
            <option value="">Cambiar sección principal a…</option>
            <option value="__ninguna">(Sin clasificar)</option>
            {opciones.map((o) => (
              <option key={o.id} value={o.id}>
                {o.etiqueta}
              </option>
            ))}
          </Selector>
          <Selector value={agregar} onChange={(e) => setAgregar(e.target.value)} disabled={n === 0} aria-label="Agregar a otra sección">
            <option value="">También agregar a…</option>
            {opciones.map((o) => (
              <option key={o.id} value={o.id}>
                {o.etiqueta}
              </option>
            ))}
          </Selector>
          <Selector value={marca} onChange={(e) => setMarca(e.target.value)} disabled={n === 0} aria-label="Marca">
            <option value="">Asignar marca…</option>
            <option value="__ninguna">(Sin marca)</option>
            {marcas.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nombre}
              </option>
            ))}
          </Selector>
          <Selector value={quitar} onChange={(e) => setQuitar(e.target.value)} disabled={n === 0 || extrasDeSeleccion.length === 0} aria-label="Quitar de una sección">
            <option value="">{extrasDeSeleccion.length === 0 ? "Sin secciones extra que quitar" : "Quitar de la sección…"}</option>
            {extrasDeSeleccion.map(([id, nombre]) => (
              <option key={id} value={id}>
                {nombre}
              </option>
            ))}
          </Selector>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button disabled={n === 0 || !hayCambios || aplicando} onClick={guardar} className={boton}>
            {aplicando ? (
              <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Guardando…</span>
            ) : (
              `Guardar cambios en ${n} producto${n === 1 ? "" : "s"}`
            )}
          </button>
          <span className="text-xs text-abyss-900/50">
            {n === 0 ? "Marcá productos en la tabla." : !hayCambios ? "Elegí al menos un cambio arriba y pulsá Guardar." : "Se aplican todos los cambios elegidos a la vez."}
          </span>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-abyss-900/5 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-abyss-900/5 bg-mist-50/60 text-xs font-semibold uppercase tracking-wide text-abyss-900/45">
              <tr>
                <th className="w-12 px-5 py-3">
                  <input type="checkbox" checked={todosMarcados} onChange={alternarTodos} aria-label="Marcar todos los visibles" className="h-4 w-4 accent-ocean-700" />
                </th>
                <th className="px-3 py-3">Producto</th>
                <th className="px-3 py-3">Marca</th>
                <th className="px-3 py-3">Sección principal</th>
                <th className="px-3 py-3">También aparece en</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-abyss-900/5">
              {visibles.map((i) => (
                <tr key={i.id} onClick={() => alternar(i.id)} className={`cursor-pointer transition-colors hover:bg-mist-50/60 ${seleccion.has(i.id) ? "bg-ocean-700/5" : ""}`}>
                  <td className="px-5 py-3">
                    <input type="checkbox" checked={seleccion.has(i.id)} onChange={() => alternar(i.id)} onClick={(e) => e.stopPropagation()} aria-label={`Marcar ${i.nombre}`} className="h-4 w-4 accent-ocean-700" />
                  </td>
                  <td className="px-3 py-2.5 font-medium text-abyss-900">
                    <div className="flex items-center gap-3">
                      <Miniatura item={i} />
                      <div className="min-w-0">
                        {i.nombre}
                        {i.codigo && <span className="block text-xs font-normal text-abyss-900/40">{i.codigo}</span>}
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-abyss-900/65">{i.marca?.nombre ?? <span className="text-abyss-900/30">—</span>}</td>
                  <td className="px-3 py-3 text-abyss-900/65">{i.categoria?.nombre ?? <span className="text-abyss-900/30">Sin clasificar</span>}</td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap gap-1">
                      {(i.categoriasExtra ?? []).map((c) => (
                        <span key={c.id} className="rounded-full bg-ocean-700/10 px-2 py-0.5 text-xs font-semibold text-ocean-700">
                          {c.nombre}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {items && visibles.length === 0 && <p className="px-5 py-12 text-center text-sm text-abyss-900/45">Ningún producto coincide.</p>}
        {!items && !error && <p className="px-5 py-12 text-center text-sm text-abyss-900/45">Cargando…</p>}
      </div>
    </div>
  );
}
