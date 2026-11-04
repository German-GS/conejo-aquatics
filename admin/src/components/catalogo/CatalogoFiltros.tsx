import { BadgeDollarSign, Camera, ChevronDown, Search, Star, X } from "lucide-react";
import { TIPOS_ITEM, TIPO_ITEM_LABELS } from "@/lib/inventario";
import {
  FILTROS_INICIALES,
  ORDEN_LABELS,
  hayFiltrosActivos,
  type FiltrosCatalogo,
  type Orden,
} from "@/lib/catalogo-filtros";

const selectClase =
  "w-full appearance-none rounded-xl border border-abyss-900/10 bg-white py-2 pl-3 pr-9 text-sm text-abyss-900 outline-none focus:border-turquoise-500";

function Select<T extends string>({
  valor,
  onChange,
  opciones,
  etiqueta,
}: {
  valor: T;
  onChange: (v: T) => void;
  opciones: { valor: T; label: string }[];
  etiqueta: string;
}) {
  return (
    <div className="relative min-w-0">
      <select
        aria-label={etiqueta}
        value={valor}
        onChange={(e) => onChange(e.target.value as T)}
        className={selectClase}
      >
        {opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/40" />
    </div>
  );
}

export function CatalogoFiltros({
  filtros,
  onChange,
  total,
  mostrados,
}: {
  filtros: FiltrosCatalogo;
  onChange: (f: FiltrosCatalogo) => void;
  total: number;
  mostrados: number;
}) {
  const set = <K extends keyof FiltrosCatalogo>(k: K, v: FiltrosCatalogo[K]) =>
    onChange({ ...filtros, [k]: v });
  const activos = hayFiltrosActivos(filtros);

  return (
    <div className="space-y-3 rounded-2xl border border-abyss-900/5 bg-white p-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/35" />
        <input
          type="search"
          value={filtros.busqueda}
          onChange={(e) => set("busqueda", e.target.value)}
          placeholder="Buscar producto o código…"
          className="w-full rounded-xl border border-abyss-900/10 bg-white py-2.5 pl-9 pr-9 text-sm text-abyss-900 outline-none placeholder:text-abyss-900/35 focus:border-turquoise-500 [&::-webkit-search-cancel-button]:appearance-none"
        />
        {filtros.busqueda && (
          <button
            onClick={() => set("busqueda", "")}
            aria-label="Borrar búsqueda"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-abyss-900/40 hover:bg-mist-100 hover:text-abyss-900"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-6">
        <Select
          etiqueta="Tipo"
          valor={filtros.tipo}
          onChange={(v) => set("tipo", v)}
          opciones={[
            { valor: "todos", label: "Todos los tipos" },
            ...TIPOS_ITEM.map((t) => ({ valor: t, label: TIPO_ITEM_LABELS[t] })),
          ]}
        />
        <Select
          etiqueta="Disponibilidad"
          valor={filtros.disponibilidad}
          onChange={(v) => set("disponibilidad", v)}
          opciones={[
            { valor: "todos", label: "Con y sin stock" },
            { valor: "con_stock", label: "Solo con stock" },
            { valor: "sin_stock", label: "Solo sin stock" },
          ]}
        />
        <Select
          etiqueta="Ordenar por"
          valor={filtros.orden}
          onChange={(v) => set("orden", v)}
          opciones={(Object.keys(ORDEN_LABELS) as Orden[]).map((o) => ({
            valor: o,
            label: ORDEN_LABELS[o],
          }))}
        />
        <button
          onClick={() => set("soloDestacados", !filtros.soloDestacados)}
          aria-pressed={filtros.soloDestacados}
          className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-medium transition-colors ${
            filtros.soloDestacados
              ? "border-amber-300 bg-amber-50 text-amber-700"
              : "border-abyss-900/10 text-abyss-900/60 hover:bg-mist-50"
          }`}
        >
          <Star className="h-4 w-4" fill={filtros.soloDestacados ? "currentColor" : "none"} />
          Destacados
        </button>
        <button
          onClick={() => set("sinFoto", !filtros.sinFoto)}
          aria-pressed={filtros.sinFoto}
          title="Productos sin foto, o cuya foto se perdió"
          className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-medium transition-colors ${
            filtros.sinFoto
              ? "border-ocean-700/30 bg-ocean-700/10 text-ocean-700"
              : "border-abyss-900/10 text-abyss-900/60 hover:bg-mist-50"
          }`}
        >
          <Camera className="h-4 w-4" />
          Sin foto
        </button>
        <button
          onClick={() => set("precioProvisional", !filtros.precioProvisional)}
          aria-pressed={filtros.precioProvisional}
          title="Productos con el mayoreo igual al detalle (el mayoreo debe ser menor): por corregir"
          className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-medium transition-colors ${
            filtros.precioProvisional
              ? "border-amber-300 bg-amber-50 text-amber-700"
              : "border-abyss-900/10 text-abyss-900/60 hover:bg-mist-50"
          }`}
        >
          <BadgeDollarSign className="h-4 w-4" />
          Detalle = mayoreo
        </button>
      </div>

      <div className="flex items-center justify-between px-1 text-xs text-abyss-900/50">
        <span>
          {mostrados === total
            ? `${total} producto${total === 1 ? "" : "s"}`
            : `${mostrados} de ${total} productos`}
        </span>
        {activos && (
          <button
            onClick={() => onChange({ ...FILTROS_INICIALES, orden: filtros.orden })}
            className="font-semibold text-ocean-700 hover:underline"
          >
            Limpiar filtros
          </button>
        )}
      </div>
    </div>
  );
}
