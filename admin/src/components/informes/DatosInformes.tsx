import { useEffect, useMemo, useState } from "react";
import { Download, FileSpreadsheet, Loader2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { descargarBlob } from "@/lib/sistema";
import type { ColumnaDatos, ConjuntoDatos, VistaDatos } from "@/lib/datos-informes";

function hoy(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Costa_Rica" });
}
function haceDias(n: number): string {
  return new Date(Date.now() - n * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Costa_Rica" });
}

const PRESETS = [
  { clave: "30", label: "30 días", desde: () => haceDias(29) },
  { clave: "90", label: "90 días", desde: () => haceDias(89) },
  { clave: "anio", label: "Este año", desde: () => `${hoy().slice(0, 4)}-01-01` },
  { clave: "365", label: "Último año", desde: () => haceDias(364) },
] as const;

const numero = new Intl.NumberFormat("es-CR", { maximumFractionDigits: 2 });

function celda(c: ColumnaDatos, v: string | number | boolean | null): string {
  if (v === null || v === undefined || v === "") return "";
  if (c.tipo === "booleano") return v ? "Sí" : "No";
  if (c.tipo === "numero") return numero.format(Number(v));
  return String(v);
}

// Las tablas de datos (una por tema) para ver en pantalla, descargar en CSV o llevar completas a Power BI en un Excel.
export function DatosInformes() {
  const [catalogo, setCatalogo] = useState<ConjuntoDatos[] | null>(null);
  const [id, setId] = useState("facturas");
  const [desde, setDesde] = useState(haceDias(364));
  const [hasta, setHasta] = useState(hoy());
  const [vista, setVista] = useState<VistaDatos | null>(null);
  const [cargando, setCargando] = useState(false);
  const [bajando, setBajando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const conjunto = useMemo(() => catalogo?.find((c) => c.id === id), [catalogo, id]);
  const consulta = `desde=${desde}&hasta=${hasta}`;

  useEffect(() => {
    api.get<ConjuntoDatos[]>("/informes/datos").then(setCatalogo).catch((e) => setError(e instanceof ApiError ? e.message : "No se pudo cargar la lista."));
  }, []);

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    setError(null);
    api
      .get<VistaDatos>(`/informes/datos/${id}?${consulta}`)
      .then((v) => { if (vigente) setVista(v); })
      .catch((e) => { if (vigente) setError(e instanceof ApiError ? e.message : "No se pudo cargar la tabla."); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [id, consulta]);

  async function bajar(clave: string, ruta: string, nombre: string) {
    setBajando(clave);
    setError(null);
    try {
      descargarBlob(await api.getBlob(ruta), nombre);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "No se pudo descargar.");
    } finally {
      setBajando(null);
    }
  }

  const inputClase = "rounded-xl border border-abyss-900/10 bg-white px-3 py-2 text-sm text-abyss-900 outline-none focus:border-turquoise-500";
  const sufijo = conjunto?.usaRango ? `-${desde}_a_${hasta}` : "";

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-turquoise-500/30 bg-gradient-to-r from-turquoise-500/10 to-white p-5">
        <h2 className="font-display text-lg font-bold text-abyss-900">Datos listos para Power BI y Excel</h2>
        <p className="mt-1 max-w-3xl text-sm text-abyss-900/60">
          Cada tabla trae una fila por registro y una sola fila de encabezados, con fechas como AAAA-MM-DD y números sin
          símbolos: se cargan en Power BI sin limpiar nada. Descarga todas juntas en un Excel (una hoja por tabla) o una
          sola en CSV. En Power BI: <b>Obtener datos → Libro de Excel</b>, marca las hojas que quieras y relaciónalas por
          <b> numero_factura</b>, <b>cliente_id</b> o <b>codigo</b> del producto.
        </p>

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <div className="flex max-w-full gap-1 overflow-x-auto rounded-full bg-mist-100 p-1">
            {PRESETS.map((p) => (
              <button
                key={p.clave}
                onClick={() => { setDesde(p.desde()); setHasta(hoy()); }}
                className="shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold text-abyss-900/65 transition-colors hover:bg-white hover:text-ocean-700"
              >
                {p.label}
              </button>
            ))}
          </div>
          <label className="text-xs text-abyss-900/55">
            Desde<input type="date" className={`${inputClase} mt-1 block`} value={desde} max={hasta} onChange={(e) => e.target.value && setDesde(e.target.value)} />
          </label>
          <label className="text-xs text-abyss-900/55">
            Hasta<input type="date" className={`${inputClase} mt-1 block`} value={hasta} min={desde} max={hoy()} onChange={(e) => e.target.value && setHasta(e.target.value)} />
          </label>
          <button
            onClick={() => void bajar("paquete", `/informes/datos/paquete.xlsx?${consulta}`, `aquatics-datos-${desde}_a_${hasta}.xlsx`)}
            disabled={bajando !== null}
            className="inline-flex items-center gap-2 rounded-xl bg-ocean-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-ocean-600 disabled:opacity-60"
          >
            {bajando === "paquete" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
            Descargar todo para Power BI (Excel)
          </button>
        </div>
        <p className="mt-2 text-xs text-abyss-900/45">El rango de fechas aplica a las tablas de movimientos; clientes, productos y cuentas por cobrar muestran la situación de hoy.</p>
      </div>

      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>}

      <div className="flex flex-wrap gap-2">
        {(catalogo ?? []).map((c) => (
          <button
            key={c.id}
            onClick={() => setId(c.id)}
            title={c.descripcion}
            className={`rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${
              id === c.id ? "border-ocean-700 bg-ocean-700 text-white" : "border-abyss-900/10 bg-white text-abyss-900/65 hover:border-turquoise-500"
            }`}
          >
            {c.titulo}
          </button>
        ))}
      </div>

      {conjunto && (
        <div className="rounded-2xl border border-abyss-900/5 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-display text-base font-bold text-abyss-900">{conjunto.titulo}</h3>
              <p className="mt-0.5 max-w-2xl text-sm text-abyss-900/55">{conjunto.descripcion}</p>
              <p className="mt-1 text-xs text-abyss-900/45">
                {cargando ? "Cargando…" : vista ? `${vista.total.toLocaleString("es-CR")} filas${vista.truncado ? ` · se muestran las primeras ${vista.filas.length}` : ""}` : ""}
              </p>
            </div>
            <button
              onClick={() => void bajar("csv", `/informes/datos/${id}/csv?${consulta}`, `aquatics-${id}${sufijo}.csv`)}
              disabled={bajando !== null || !vista || vista.total === 0}
              className="inline-flex items-center gap-2 rounded-xl border border-abyss-900/10 bg-white px-4 py-2 text-sm font-semibold text-abyss-900 transition-colors hover:border-turquoise-500 disabled:opacity-50"
            >
              {bajando === "csv" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              Descargar CSV
            </button>
          </div>

          <div className="mt-4 overflow-x-auto rounded-xl border border-abyss-900/5">
            {cargando && !vista ? (
              <p className="p-6 text-sm text-abyss-900/45">Cargando la tabla…</p>
            ) : vista && vista.filas.length === 0 ? (
              <p className="p-6 text-sm text-abyss-900/45">No hay registros en este rango de fechas.</p>
            ) : (
              vista && (
                <table className={`w-full min-w-max text-left text-sm ${cargando ? "opacity-60" : ""}`}>
                  <thead className="bg-mist-50 text-xs font-semibold uppercase tracking-wide text-abyss-900/50">
                    <tr>
                      {vista.columnas.map((c) => (
                        <th key={c.clave} className={`px-3 py-2 ${c.tipo === "numero" || c.tipo === "entero" ? "text-right" : ""}`} title={c.clave}>{c.titulo}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-abyss-900/5">
                    {vista.filas.map((f, i) => (
                      <tr key={i} className="hover:bg-mist-50/60">
                        {vista.columnas.map((c) => (
                          <td key={c.clave} className={`whitespace-nowrap px-3 py-2 text-abyss-900/80 ${c.tipo === "numero" || c.tipo === "entero" ? "text-right tabular-nums" : ""}`}>
                            {celda(c, f[c.clave])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            )}
          </div>
          <p className="mt-3 text-xs text-abyss-900/40">
            Los nombres técnicos de las columnas (los que lleva el archivo) aparecen al pasar el cursor por cada encabezado.
          </p>
        </div>
      )}
    </div>
  );
}
