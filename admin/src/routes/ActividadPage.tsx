import { Fragment, useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronRight, Loader2, Search } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import {
  ACCION_LABELS,
  AREA_LABELS,
  GRUPOS_ACCION,
  tonoAccion,
  type PaginaActividad,
  type RegistroActividad,
} from "@/lib/actividad";

const AREAS = [
  { clave: "", label: "Todo" },
  { clave: "catalogo", label: "Catálogo" },
  { clave: "inventario", label: "Inventario" },
  { clave: "facturacion", label: "Facturación" },
  { clave: "clientes", label: "Clientes" },
  { clave: "usuarios", label: "Usuarios" },
  { clave: "seguridad", label: "Seguridad" },
  { clave: "sistema", label: "Sistema" },
] as const;

const TONO_CLASE = {
  rojo: "bg-red-50 text-red-600",
  verde: "bg-seafoam-50 text-seafoam-600",
  ambar: "bg-amber-50 text-amber-600",
  azul: "bg-ocean-700/10 text-ocean-700",
} as const;

function claveDia(iso: string): string {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Costa_Rica" });
}

function etiquetaDia(iso: string): string {
  const hoy = claveDia(new Date().toISOString());
  const ayer = claveDia(new Date(Date.now() - 86_400_000).toISOString());
  const dia = claveDia(iso);
  if (dia === hoy) return "Hoy";
  if (dia === ayer) return "Ayer";
  return new Date(iso).toLocaleDateString("es-CR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Costa_Rica",
  });
}

function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString("es-CR", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Costa_Rica",
  });
}

export default function ActividadPage() {
  const [registros, setRegistros] = useState<RegistroActividad[] | null>(null);
  const [hayMas, setHayMas] = useState(false);
  const [area, setArea] = useState<string>("");
  const [grupo, setGrupo] = useState("");
  const [usuarioId, setUsuarioId] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [busquedaAplicada, setBusquedaAplicada] = useState("");
  const [usuarios, setUsuarios] = useState<{ id: string; nombre: string }[]>([]);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [abierto, setAbierto] = useState<Set<string>>(new Set());

  const consulta = useCallback(
    (antes?: string) => {
      const p = new URLSearchParams({ limite: "50" });
      if (area) p.set("area", area);
      const acciones = GRUPOS_ACCION.find((g) => g.clave === grupo)?.acciones ?? [];
      if (acciones.length > 0) p.set("accion", acciones.join(","));
      if (usuarioId) p.set("usuarioId", usuarioId);
      if (busquedaAplicada) p.set("q", busquedaAplicada);
      if (antes) p.set("antes", antes);
      return api.get<PaginaActividad>(`/actividad?${p.toString()}`);
    },
    [area, grupo, usuarioId, busquedaAplicada],
  );

  useEffect(() => {
    api.get<{ id: string; nombre: string }[]>("/actividad/usuarios").then(setUsuarios).catch(() => {});
  }, []);

  // Búsqueda con pausa: espera a que se deje de escribir antes de consultar.
  useEffect(() => {
    const t = setTimeout(() => setBusquedaAplicada(busqueda.trim()), 350);
    return () => clearTimeout(t);
  }, [busqueda]);

  useEffect(() => {
    let activo = true;
    setRegistros(null);
    consulta()
      .then((r) => {
        if (!activo) return;
        setRegistros(r.registros);
        setHayMas(r.hayMas);
        setError(null);
      })
      .catch((err) => {
        if (activo) setError(err instanceof ApiError ? err.message : "No se pudo cargar la actividad.");
      });
    return () => {
      activo = false;
    };
  }, [consulta]);

  async function cargarMas() {
    if (!registros || registros.length === 0) return;
    setCargandoMas(true);
    try {
      const r = await consulta(registros[registros.length - 1].creadoEn);
      setRegistros([...registros, ...r.registros]);
      setHayMas(r.hayMas);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cargar más.");
    } finally {
      setCargandoMas(false);
    }
  }

  function alternar(id: string) {
    setAbierto((prev) => {
      const sig = new Set(prev);
      if (sig.has(id)) sig.delete(id);
      else sig.add(id);
      return sig;
    });
  }

  // Agrupa por día manteniendo el orden (más reciente primero).
  const grupos: { dia: string; etiqueta: string; items: RegistroActividad[] }[] = [];
  for (const r of registros ?? []) {
    const dia = claveDia(r.creadoEn);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.dia === dia) ultimo.items.push(r);
    else grupos.push({ dia, etiqueta: etiquetaDia(r.creadoEn), items: [r] });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-abyss-900">Actividad</h1>
        <p className="mt-1 text-sm text-abyss-900/55">
          Bitácora de lo que se hace en el sistema —catálogo, inventario, facturación, clientes,
          usuarios y seguridad—: quién lo hizo, cuándo y qué cambió. Solo la ve el administrador.
        </p>
      </div>

      <div className="space-y-3 rounded-2xl border border-abyss-900/5 bg-white p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/35" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por producto, persona o texto…"
            className="w-full rounded-xl border border-abyss-900/10 bg-white py-2.5 pl-9 pr-3 text-sm text-abyss-900 outline-none placeholder:text-abyss-900/35 focus:border-turquoise-500"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex max-w-full gap-1.5 overflow-x-auto rounded-full bg-mist-100 p-1">
            {AREAS.map((a) => (
              <button
                key={a.clave}
                onClick={() => setArea(a.clave)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                  area === a.clave ? "bg-white text-ocean-700 shadow-sm" : "text-abyss-900/55"
                }`}
              >
                {a.label}
              </button>
            ))}
          </div>
          <div className="relative min-w-0">
            <select
              aria-label="Tipo de acción"
              value={grupo}
              onChange={(e) => setGrupo(e.target.value)}
              className="appearance-none rounded-xl border border-abyss-900/10 bg-white py-2 pl-3 pr-9 text-sm text-abyss-900 outline-none focus:border-turquoise-500"
            >
              {GRUPOS_ACCION.map((g) => (
                <option key={g.clave} value={g.clave}>
                  {g.label}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/40" />
          </div>
          <div className="relative min-w-0">
            <select
              aria-label="Persona"
              value={usuarioId}
              onChange={(e) => setUsuarioId(e.target.value)}
              className="appearance-none rounded-xl border border-abyss-900/10 bg-white py-2 pl-3 pr-9 text-sm text-abyss-900 outline-none focus:border-turquoise-500"
            >
              <option value="">Todo el personal</option>
              {usuarios.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nombre}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/40" />
          </div>
        </div>
      </div>

      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>}

      {!registros ? (
        <p className="flex items-center justify-center gap-2 py-10 text-sm text-abyss-900/40">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
        </p>
      ) : registros.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-abyss-900/10 px-5 py-14 text-center text-sm text-abyss-900/45">
          {busquedaAplicada || area || grupo || usuarioId
            ? "Nada coincide con esos filtros."
            : "Todavía no hay actividad registrada. Aparecerá acá en cuanto alguien cree o modifique algo."}
        </p>
      ) : (
        <div className="space-y-6">
          {grupos.map((g) => (
            <div key={g.dia}>
              <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-abyss-900/45">
                {g.etiqueta}
              </h2>
              <div className="divide-y divide-abyss-900/5 overflow-hidden rounded-2xl border border-abyss-900/5 bg-white shadow-sm">
                {g.items.map((r) => {
                  const tiene = !!r.cambios?.length;
                  const expandido = abierto.has(r.id);
                  return (
                    <Fragment key={r.id}>
                      <div
                        className={`flex gap-3 px-4 py-3.5 ${tiene ? "cursor-pointer hover:bg-mist-50/60" : ""}`}
                        onClick={tiene ? () => alternar(r.id) : undefined}
                      >
                        <span
                          className={`mt-0.5 h-fit shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ${TONO_CLASE[tonoAccion(r.accion)]}`}
                        >
                          {ACCION_LABELS[r.accion] ?? r.accion}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-abyss-900">{r.descripcion}</p>
                          <p className="mt-0.5 text-xs text-abyss-900/45">
                            {r.usuarioNombre} · {hora(r.creadoEn)} ·{" "}
                            {AREA_LABELS[r.area] ?? r.area}
                            {r.ip && <span className="font-mono"> · IP {r.ip}</span>}
                          </p>
                        </div>
                        {tiene && (
                          <span className="mt-1 shrink-0 text-abyss-900/35">
                            {expandido ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </span>
                        )}
                      </div>
                      {tiene && expandido && (
                        <div className="bg-mist-50/60 px-4 py-3 sm:pl-[7.5rem]">
                          <table className="w-full text-xs">
                            <tbody>
                              {r.cambios!.map((c) => (
                                <tr key={c.campo}>
                                  <td className="py-1 pr-3 font-semibold text-abyss-900/60">{c.campo}</td>
                                  <td className="py-1 pr-2 text-abyss-900/45 line-through">
                                    {c.antes ?? "—"}
                                  </td>
                                  <td className="py-1 pr-2 text-abyss-900/30">→</td>
                                  <td className="py-1 font-medium text-abyss-900">{c.despues ?? "—"}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </Fragment>
                  );
                })}
              </div>
            </div>
          ))}

          {hayMas && (
            <div className="flex justify-center">
              <button
                onClick={cargarMas}
                disabled={cargandoMas}
                className="flex items-center gap-2 rounded-xl border border-abyss-900/10 bg-white px-5 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100 disabled:opacity-60"
              >
                {cargandoMas && <Loader2 className="h-4 w-4 animate-spin" />}
                Cargar más
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
