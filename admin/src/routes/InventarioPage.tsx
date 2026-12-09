import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowDown, ArrowUp, ArrowUpDown, Award, BookOpen, Boxes, Download, Eye, FileSpreadsheet, Loader2, MapPin, Pencil, Plus, Search, Star, Trash2, X } from "lucide-react";
import { api, ApiError, API_URL } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatColones } from "@/lib/format";
import { descargarBlob } from "@/lib/sistema";
import {
  TIPO_ITEM_LABELS,
  UMBRAL_STOCK_BAJO,
  coincideFiltro,
  type FiltroInventario,
  type InventarioItem,
} from "@/lib/inventario";
import { ItemFormModal } from "@/components/inventario/ItemFormModal";
import { DetalleItemDrawer } from "@/components/inventario/DetalleItemDrawer";
import { ImportarExcelModal } from "@/components/inventario/ImportarExcelModal";
import { CatalogoPdfModal } from "@/components/inventario/CatalogoPdfModal";
import { UbicacionesModal } from "@/components/inventario/UbicacionesModal";
import { useUbicaciones } from "@/lib/ubicaciones";
import { inputClase } from "@/lib/estilos";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { TOP_MAS_VENDIDOS, type MasVendidos } from "@/lib/ventas-historicas";

const FILTROS: { clave: FiltroInventario; label: string }[] = [
  { clave: "todos", label: "Todos" },
  { clave: "stock-bajo", label: `Stock bajo (1–${UMBRAL_STOCK_BAJO})` },
  { clave: "sin-stock", label: "Sin stock" },
  { clave: "animales", label: "Animales vivos" },
];

type CampoOrden = "nombre" | "categoria" | "precioDetalle" | "precioMayoreo" | "stock";
const POR_PAGINA = 50;

// Para buscar sin importar mayúsculas ni tildes («peceras» encuentra «Pecerás»).
const normalizar = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default function InventarioPage() {
  const { tienePermiso } = useAuth();
  const puedeCrear = tienePermiso("inventario.crear");
  const puedeEditar = tienePermiso("inventario.editar");
  const puedeEliminar = tienePermiso("inventario.eliminar");

  // El filtro vive en la URL (?filtro=stock-bajo): así se puede llegar directo
  // desde las tarjetas del inicio y el botón "atrás" lo respeta.
  const [params, setParams] = useSearchParams();
  const filtroParam = params.get("filtro");
  const filtro: FiltroInventario = FILTROS.some((f) => f.clave === filtroParam)
    ? (filtroParam as FiltroInventario)
    : "todos";
  function elegirFiltro(f: FiltroInventario) {
    setParams(f === "todos" ? {} : { filtro: f }, { replace: true });
  }

  const [busqueda, setBusqueda] = useState("");
  const [categoriaFiltro, setCategoriaFiltro] = useState("");
  // null = orden por defecto (A–Z; en «stock bajo», el de menos stock primero).
  const [orden, setOrden] = useState<{ campo: CampoOrden; asc: boolean } | null>(null);
  const [limite, setLimite] = useState(POR_PAGINA);
  const [items, setItems] = useState<InventarioItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [importarAbierto, setImportarAbierto] = useState(false);
  const [itemDetalle, setItemDetalle] = useState<InventarioItem | null>(null);
  const [itemEditar, setItemEditar] = useState<InventarioItem | null>(null);
  const [itemEliminar, setItemEliminar] = useState<InventarioItem | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const [errorEliminar, setErrorEliminar] = useState<string | null>(null);

  // Los más vendidos según las ventas históricas (ver Ventas históricas).
  const [masVendidos, setMasVendidos] = useState<Map<string, number>>(new Map());
  useEffect(() => {
    api
      .get<MasVendidos>("/ventas-historicas/mas-vendidos?alcance=todas&limite=200")
      .then((d) =>
        setMasVendidos(
          new Map(
            d.productos
              .filter((p) => p.itemId && p.rangoCantidad <= TOP_MAS_VENDIDOS)
              .map((p) => [p.itemId as string, p.rangoCantidad]),
          ),
        ),
      )
      .catch(() => undefined); // sin permiso de informes o sin datos: simplemente no hay insignias
  }, []);

  const [descargando, setDescargando] = useState(false);
  const [catalogoAbierto, setCatalogoAbierto] = useState(false);
  const [ubicacionesAbierto, setUbicacionesAbierto] = useState(false);
  const { ubicaciones, recargar: recargarUbicaciones } = useUbicaciones();

  async function descargarExcel() {
    setDescargando(true);
    setError(null);
    try {
      const blob = await api.getBlob("/inventario/exportar.xlsx");
      descargarBlob(blob, `inventario-${new Date().toLocaleDateString("en-CA", { timeZone: "America/Costa_Rica" })}.xlsx`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo descargar el inventario.");
    } finally {
      setDescargando(false);
    }
  }

  async function cargar() {
    try {
      const data = await api.get<InventarioItem[]>("/inventario");
      setItems(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cargar el inventario.");
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  // /inventario?abrir=<id>: abre directo el detalle de ese producto (lo usa la búsqueda).
  // /inventario?editar=<id>: abre directo el formulario para corregirlo (o el detalle si no se puede editar).
  const abrirId = params.get("abrir");
  const editarId = params.get("editar");
  useEffect(() => {
    const id = editarId ?? abrirId;
    if (!id || !items) return;
    const encontrado = items.find((i) => i.id === id);
    if (encontrado) {
      if (editarId && puedeEditar) setItemEditar(encontrado);
      else setItemDetalle(encontrado);
    }
    const resto = new URLSearchParams(params);
    resto.delete("abrir");
    resto.delete("editar");
    setParams(resto, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abrirId, editarId, items]);

  const conteos = useMemo(
    () =>
      Object.fromEntries(
        FILTROS.map((f) => [f.clave, items?.filter((i) => coincideFiltro(i, f.clave)).length ?? 0]),
      ) as Record<FiltroInventario, number>,
    [items],
  );

  const categorias = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const i of items ?? []) if (i.categoria) mapa.set(i.categoria.id, i.categoria.nombre);
    return [...mapa].sort((x, y) => x[1].localeCompare(y[1], "es"));
  }, [items]);

  function ordenarPor(campo: CampoOrden) {
    setOrden((o) => (o?.campo === campo ? { campo, asc: !o.asc } : { campo, asc: true }));
  }

  // Filtro de pestaña + búsqueda (nombre, código, categoría) + categoría, y luego el orden elegido.
  const visibles = useMemo(() => {
    if (!items) return null;
    const q = normalizar(busqueda.trim());
    const lista = items.filter(
      (i) =>
        coincideFiltro(i, filtro) &&
        (!categoriaFiltro || i.categoria?.id === categoriaFiltro) &&
        (!q || normalizar(`${i.nombre} ${i.codigo ?? ""} ${i.categoria?.nombre ?? ""}`).includes(q)),
    );
    const efectivo = orden ?? (filtro === "stock-bajo" ? { campo: "stock" as const, asc: true } : { campo: "nombre" as const, asc: true });
    const valor = (i: InventarioItem): string | number =>
      efectivo.campo === "categoria"
        ? (i.categoria?.nombre ?? "")
        : efectivo.campo === "precioDetalle" || efectivo.campo === "precioMayoreo"
          ? Number(i[efectivo.campo])
          : i[efectivo.campo];
    return [...lista].sort((x, y) => {
      const a = valor(x);
      const b = valor(y);
      const r = typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), "es", { sensitivity: "base", numeric: true });
      return (efectivo.asc ? r : -r) || x.nombre.localeCompare(y.nombre, "es", { sensitivity: "base" });
    });
  }, [items, filtro, busqueda, categoriaFiltro, orden]);

  // Al cambiar búsqueda, filtro u orden se vuelve a la primera tanda.
  useEffect(() => setLimite(POR_PAGINA), [busqueda, filtro, categoriaFiltro, orden]);

  async function confirmarEliminar() {
    if (!itemEliminar) return;
    setEliminando(true);
    setErrorEliminar(null);
    try {
      await api.delete(`/inventario/${itemEliminar.id}`);
      setItemEliminar(null);
      cargar();
    } catch (err) {
      setErrorEliminar(
        err instanceof ApiError ? err.message : "No se pudo eliminar el ítem.",
      );
    } finally {
      setEliminando(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-abyss-900">
            Inventario
          </h1>
          <p className="mt-1 text-sm text-abyss-900/55">
            Animales vivos y mercancía general, con precio de detalle y mayoreo.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setUbicacionesAbierto(true)}
            className="flex items-center gap-2 rounded-xl border border-abyss-900/10 px-4 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100"
          >
            <MapPin className="h-4 w-4" />
            Ubicaciones
          </button>
          <button
            onClick={descargarExcel}
            disabled={descargando}
            className="flex items-center gap-2 rounded-xl border border-abyss-900/10 px-4 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100 disabled:opacity-60"
          >
            {descargando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Descargar Excel
          </button>
          <button
            onClick={() => setCatalogoAbierto(true)}
            className="flex items-center gap-2 rounded-xl border border-abyss-900/10 px-4 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100"
          >
            <BookOpen className="h-4 w-4" />
            Catálogo PDF
          </button>
          {puedeCrear && (
            <button
              onClick={() => setImportarAbierto(true)}
              className="flex items-center gap-2 rounded-xl border border-abyss-900/10 px-4 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Importar desde Excel
            </button>
          )}
          {puedeCrear && (
            <button
              onClick={() => setModalAbierto(true)}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-turquoise-500/20"
            >
              <Plus className="h-4 w-4" />
              Agregar
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {FILTROS.map((f) => (
          <button
            key={f.clave}
            onClick={() => elegirFiltro(f.clave)}
            aria-pressed={filtro === f.clave}
            className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
              filtro === f.clave
                ? "bg-ocean-700 text-white"
                : "bg-white text-abyss-900/60 ring-1 ring-abyss-900/10 hover:bg-mist-100"
            }`}
          >
            {f.label}
            {items && (
              <span
                className={`rounded-full px-2 py-0.5 text-xs ${
                  filtro === f.clave ? "bg-white/20" : "bg-mist-100 text-abyss-900/50"
                }`}
              >
                {conteos[f.clave]}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[240px] flex-1 sm:max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/35" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre, código o categoría…"
            aria-label="Buscar en el inventario"
            className={`${inputClase} !pl-10 !pr-9`}
          />
          {busqueda && (
            <button
              type="button"
              aria-label="Limpiar búsqueda"
              onClick={() => setBusqueda("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-abyss-900/40 hover:bg-mist-100"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <select
          value={categoriaFiltro}
          onChange={(e) => setCategoriaFiltro(e.target.value)}
          aria-label="Filtrar por categoría"
          className={`${inputClase} !w-auto`}
        >
          <option value="">Todas las categorías</option>
          {categorias.map(([id, nombre]) => (
            <option key={id} value={id}>
              {nombre}
            </option>
          ))}
        </select>
        {items && visibles && (
          <span className="text-sm text-abyss-900/50">
            {visibles.length === items.length ? `${items.length} productos` : `${visibles.length} de ${items.length}`}
          </span>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-abyss-900/5 bg-white shadow-sm">
        <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-abyss-900/5 bg-mist-50/60 text-xs font-semibold uppercase tracking-wide text-abyss-900/45">
            <tr>
              <th className="px-5 py-3">
                <EncabezadoOrden label="Nombre" campo="nombre" orden={orden} onClick={ordenarPor} />
              </th>
              <th className="px-5 py-3">
                <EncabezadoOrden label="Categoría" campo="categoria" orden={orden} onClick={ordenarPor} />
              </th>
              <th className="px-5 py-3">Tipo</th>
              <th className="px-5 py-3">
                <EncabezadoOrden label="Precio detalle" campo="precioDetalle" orden={orden} onClick={ordenarPor} />
              </th>
              <th className="px-5 py-3">
                <EncabezadoOrden label="Precio mayoreo" campo="precioMayoreo" orden={orden} onClick={ordenarPor} />
              </th>
              <th className="px-5 py-3">
                <EncabezadoOrden label="Stock" campo="stock" orden={orden} onClick={ordenarPor} />
              </th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-abyss-900/5">
            {visibles?.slice(0, limite).map((item) => (
              <tr key={item.id} className="transition-colors hover:bg-mist-50/60">
                <td className="flex items-center gap-2.5 px-5 py-3.5 font-medium text-abyss-900">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-mist-100 text-abyss-900/40">
                    {item.imagenUrl ? (
                      <img
                        src={`${API_URL}${item.imagenUrl}`}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Boxes className="h-4 w-4" />
                    )}
                  </span>
                  <span>
                    {item.nombre}
                    {item.promoLleve && item.promoRegalo ? (
                      <span
                        title="Promoción al por mayor: por cada tanda que lleve, regalan unidades"
                        className="ml-1.5 rounded-full bg-seafoam-50 px-2 py-0.5 text-[10px] font-semibold text-seafoam-600"
                      >
                        Mayoreo {item.promoLleve}+{item.promoRegalo}
                      </span>
                    ) : null}
                    {item.codigo && (
                      <span className="block text-xs font-normal text-abyss-900/40">
                        {item.codigo}
                      </span>
                    )}
                  </span>
                  {masVendidos.has(item.id) && (
                    <span
                      title={`Más vendido (puesto ${masVendidos.get(item.id)} por cantidad)`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-600"
                    >
                      <Award className="h-3 w-3" /> Más vendido #{masVendidos.get(item.id)}
                    </span>
                  )}
                  {item.destacado && (
                    <Star className="h-3.5 w-3.5 shrink-0 text-amber-400" fill="currentColor" />
                  )}
                </td>
                <td className="px-5 py-3.5 text-abyss-900/55">
                  {item.categoria?.nombre ?? (
                    <span className="text-abyss-900/30">Sin clasificar</span>
                  )}
                </td>
                <td className="px-5 py-3.5">
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                      item.tipo === "animal_vivo"
                        ? "bg-seafoam-500/10 text-seafoam-600"
                        : "bg-ocean-700/10 text-ocean-700"
                    }`}
                  >
                    {TIPO_ITEM_LABELS[item.tipo]}
                  </span>
                </td>
                <td className="px-5 py-3.5 text-abyss-900/70">
                  {formatColones(Number(item.precioDetalle))}
                </td>
                <td className="px-5 py-3.5 text-abyss-900/70">
                  {item.ventaMayoreo === false ? <span className="text-abyss-900/30">No aplica</span> : formatColones(Number(item.precioMayoreo))}
                </td>
                <td className="px-5 py-3.5">
                  <span
                    className={`font-semibold ${
                      item.stock === 0 ? "text-red-500" : "text-abyss-900/80"
                    }`}
                  >
                    {item.stock}
                    {item.unidadMedida !== "unidad" && (
                      <span className="ml-1 font-normal text-abyss-900/40">
                        {item.unidadMedida}
                      </span>
                    )}
                  </span>
                </td>
                <td className="px-5 py-3.5">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      onClick={() => setItemDetalle(item)}
                      title="Ver detalle"
                      className="rounded-lg p-1.5 text-abyss-900/40 hover:bg-mist-100 hover:text-ocean-700"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                    {puedeEditar && (
                      <button
                        onClick={() => setItemEditar(item)}
                        title="Editar"
                        className="rounded-lg p-1.5 text-abyss-900/40 hover:bg-mist-100 hover:text-ocean-700"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    )}
                    {puedeEliminar && (
                      <button
                        onClick={() => setItemEliminar(item)}
                        title="Eliminar"
                        className="rounded-lg p-1.5 text-abyss-900/40 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>

        {visibles && visibles.length > limite && (
          <div className="flex items-center justify-center gap-3 border-t border-abyss-900/5 px-5 py-4 text-sm">
            <span className="text-abyss-900/50">
              Mostrando {limite} de {visibles.length}
            </span>
            <button
              onClick={() => setLimite((l) => l + POR_PAGINA)}
              className="rounded-xl border border-abyss-900/10 px-4 py-2 font-semibold text-abyss-900/70 hover:bg-mist-100"
            >
              Mostrar {Math.min(POR_PAGINA, visibles.length - limite)} más
            </button>
            <button onClick={() => setLimite(visibles.length)} className="font-semibold text-ocean-700 hover:underline">
              Mostrar todos
            </button>
          </div>
        )}

        {items?.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-5 py-14 text-center">
            <Boxes className="h-8 w-8 text-abyss-900/20" />
            <p className="text-sm text-abyss-900/45">
              Todavía no hay nada en el inventario.
            </p>
          </div>
        )}

        {items && items.length > 0 && visibles?.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-5 py-14 text-center">
            <Boxes className="h-8 w-8 text-abyss-900/20" />
            <p className="text-sm text-abyss-900/45">
              {filtro === "stock-bajo"
                ? "Ningún producto tiene stock bajo. 🎉"
                : busqueda || categoriaFiltro
                  ? "Ningún producto coincide con tu búsqueda."
                  : "Ningún producto coincide con este filtro."}
            </p>
            <button
              onClick={() => {
                elegirFiltro("todos");
                setBusqueda("");
                setCategoriaFiltro("");
              }}
              className="text-sm font-semibold text-ocean-700 hover:underline"
            >
              Ver todo el inventario
            </button>
          </div>
        )}

        {!puedeEliminar && items && items.length > 0 && (
          <p className="border-t border-abyss-900/5 bg-mist-50/60 px-5 py-2.5 text-xs text-abyss-900/40">
            No tenés permiso para eliminar ítems del inventario — pedile a un
            administrador que te lo autorice si lo necesitás.
          </p>
        )}
      </div>

      {modalAbierto && (
        <ItemFormModal
          onClose={() => setModalAbierto(false)}
          onSaved={() => {
            setModalAbierto(false);
            cargar();
          }}
        />
      )}

      {catalogoAbierto && <CatalogoPdfModal onClose={() => setCatalogoAbierto(false)} />}
      {ubicacionesAbierto && ubicaciones && (
        <UbicacionesModal
          ubicaciones={ubicaciones}
          puedeEditar={puedeEditar}
          onClose={() => setUbicacionesAbierto(false)}
          onChanged={recargarUbicaciones}
        />
      )}

      {importarAbierto && (
        <ImportarExcelModal
          onClose={() => setImportarAbierto(false)}
          onImportado={() => {
            setImportarAbierto(false);
            cargar();
          }}
        />
      )}

      {itemEditar && (
        <ItemFormModal
          item={itemEditar}
          onClose={() => setItemEditar(null)}
          onSaved={() => {
            setItemEditar(null);
            cargar();
          }}
        />
      )}

      {itemEliminar && (
        <ConfirmDialog
          title={`¿Eliminar "${itemEliminar.nombre}"?`}
          message="Esta acción no se puede deshacer."
          confirmLabel="Eliminar ítem"
          loading={eliminando}
          error={errorEliminar}
          onConfirm={confirmarEliminar}
          onCancel={() => {
            setItemEliminar(null);
            setErrorEliminar(null);
          }}
        />
      )}

      {itemDetalle && (
        <DetalleItemDrawer
          item={itemDetalle}
          onClose={() => setItemDetalle(null)}
          onChanged={cargar}
        />
      )}
    </div>
  );
}

// Título de columna que ordena al pulsarlo: primer clic A–Z (o menor a mayor), segundo clic al revés.
function EncabezadoOrden({
  label,
  campo,
  orden,
  onClick,
}: {
  label: string;
  campo: CampoOrden;
  orden: { campo: CampoOrden; asc: boolean } | null;
  onClick: (c: CampoOrden) => void;
}) {
  const activo = (orden?.campo ?? "nombre") === campo;
  const asc = orden ? orden.asc : true;
  const Icono = !activo ? ArrowUpDown : asc ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={() => onClick(campo)}
      className={`flex items-center gap-1 uppercase tracking-wide hover:text-ocean-700 ${activo ? "text-ocean-700" : ""}`}
    >
      {label}
      <Icono className="h-3 w-3" />
    </button>
  );
}
