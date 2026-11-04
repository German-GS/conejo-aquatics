import { useEffect, useMemo, useRef, useState } from "react";
import { Award, CheckCircle2, FileSpreadsheet, Loader2, TriangleAlert, Upload } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatColones, formatFecha } from "@/lib/format";
import {
  TOP_MAS_VENDIDOS,
  type MasVendidos,
  type Previsualizacion,
  type ResumenAplicacion,
} from "@/lib/ventas-historicas";

export default function VentasHistoricasPage() {
  const { session } = useAuth();
  const esAdmin = session?.rol === "administrador";
  const [datos, setDatos] = useState<MasVendidos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [orden, setOrden] = useState<"cantidad" | "monto">("cantidad");
  const [alcance, setAlcance] = useState<"historicas" | "todas">("historicas");

  async function cargar() {
    try {
      setDatos(await api.get<MasVendidos>(`/ventas-historicas/mas-vendidos?alcance=${alcance}&limite=200`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cargar el ranking.");
    }
  }
  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alcance]);

  const productos = useMemo(() => {
    if (!datos) return null;
    const clave = orden === "cantidad" ? "rangoCantidad" : "rangoMonto";
    return [...datos.productos].sort((a, b) => a[clave] - b[clave]);
  }, [datos, orden]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-abyss-900">Ventas históricas</h1>
        <p className="mt-1 text-sm text-abyss-900/55">
          Ventas pasadas cargadas desde Excel y el ranking de productos más vendidos. Estas ventas no mueven el
          inventario ni la contabilidad.
        </p>
      </div>

      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>}

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-abyss-900">Productos más vendidos</h2>
          <div className="flex flex-wrap gap-2">
            {([["cantidad", "Por cantidad"], ["monto", "Por monto"]] as const).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setOrden(k)}
                aria-pressed={orden === k}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold ${orden === k ? "bg-ocean-700 text-white" : "bg-white text-abyss-900/60 ring-1 ring-abyss-900/10 hover:bg-mist-100"}`}
              >
                {label}
              </button>
            ))}
            {([["historicas", "Solo históricas"], ["todas", "Históricas + actuales"]] as const).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setAlcance(k)}
                aria-pressed={alcance === k}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold ${alcance === k ? "bg-turquoise-500 text-white" : "bg-white text-abyss-900/60 ring-1 ring-abyss-900/10 hover:bg-mist-100"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {datos && (
          <p className="text-sm text-abyss-900/55">
            {datos.historicas.facturas} facturas históricas por {formatColones(datos.historicas.total)} entre{" "}
            {formatFecha(datos.historicas.desde)} y {formatFecha(datos.historicas.hasta)}. El monto reparte el descuento
            de cada factura entre sus productos.
          </p>
        )}
        <div className="overflow-hidden rounded-2xl border border-abyss-900/5 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-abyss-900/5 bg-mist-50/60 text-xs font-semibold uppercase tracking-wide text-abyss-900/45">
                <tr>
                  <th className="px-5 py-3">#</th>
                  <th className="px-5 py-3">Producto</th>
                  <th className="px-5 py-3 text-right">Unidades</th>
                  <th className="px-5 py-3 text-right">Monto</th>
                  <th className="px-5 py-3 text-right">Facturas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-abyss-900/5">
                {productos?.map((p, i) => {
                  const rango = orden === "cantidad" ? p.rangoCantidad : p.rangoMonto;
                  return (
                    <tr key={`${p.itemId ?? p.producto}-${i}`} className="hover:bg-mist-50/60">
                      <td className="px-5 py-3 font-mono text-xs text-abyss-900/50">{rango}</td>
                      <td className="px-5 py-3 font-medium text-abyss-900">
                        <span className="flex flex-wrap items-center gap-2">
                          {p.producto}
                          {rango <= TOP_MAS_VENDIDOS && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-600">
                              <Award className="h-3 w-3" /> Más vendido
                            </span>
                          )}
                          {!p.itemId && (
                            <span title="No está emparejado con un producto del inventario" className="rounded-full bg-mist-100 px-2 py-0.5 text-[10px] font-semibold text-abyss-900/45">
                              Fuera del inventario
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right font-semibold">{p.unidades}</td>
                      <td className="px-5 py-3 text-right font-semibold">{formatColones(p.monto)}</td>
                      <td className="px-5 py-3 text-right text-abyss-900/60">{p.facturas}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!productos && <p className="px-5 py-10 text-center text-sm text-abyss-900/40">Cargando…</p>}
          {productos?.length === 0 && (
            <p className="px-5 py-10 text-center text-sm text-abyss-900/45">Todavía no hay ventas históricas importadas.</p>
          )}
        </div>
      </section>

      {esAdmin && <Importador onImportado={cargar} />}
    </div>
  );
}

function Importador({ onImportado }: { onImportado: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [prev, setPrev] = useState<Previsualizacion | null>(null);
  const [resultado, setResultado] = useState<ResumenAplicacion | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function elegir(f: File) {
    setArchivo(f);
    setResultado(null);
    setError(null);
    setCargando(true);
    try {
      setPrev(await api.upload<Previsualizacion>("/ventas-historicas/previsualizar", f, "archivo"));
    } catch (err) {
      setPrev(null);
      setError(err instanceof ApiError ? err.message : "No se pudo leer el archivo.");
    } finally {
      setCargando(false);
    }
  }

  async function importar() {
    if (!archivo) return;
    setError(null);
    setCargando(true);
    try {
      setResultado(await api.upload<ResumenAplicacion>("/ventas-historicas/importar", archivo, "archivo"));
      setPrev(null);
      onImportado();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo importar.");
    } finally {
      setCargando(false);
    }
  }

  const r = prev?.resumen;
  return (
    <section className="space-y-4 rounded-2xl border border-abyss-900/5 bg-white p-6 shadow-sm">
      <div>
        <h2 className="font-display text-lg font-bold text-abyss-900">Importar ventas pasadas desde Excel</h2>
        <p className="mt-1 text-sm text-abyss-900/55">
          Primero se muestra una simulación: no se guarda nada hasta que confirmés. Se puede volver a subir el mismo
          archivo sin duplicar ventas.
        </p>
      </div>
      <input
        ref={input}
        type="file"
        accept=".xlsx"
        className="hidden"
        onChange={(e) => e.target.files?.[0] && elegir(e.target.files[0])}
      />
      <button
        onClick={() => input.current?.click()}
        disabled={cargando}
        className="flex items-center gap-2 rounded-xl border border-abyss-900/10 px-4 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-mist-50"
      >
        {cargando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
        {archivo ? archivo.name : "Elegir archivo .xlsx"}
      </button>

      {error && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>}

      {resultado && (
        <p className="flex items-center gap-2 rounded-lg bg-seafoam-50 px-3.5 py-2.5 text-sm text-seafoam-600">
          <CheckCircle2 className="h-4 w-4" /> Se importaron {resultado.facturasCreadas} facturas (
          {formatColones(resultado.total)}) y {resultado.clientesCreados} clientes nuevos. Ya estaban cargadas:{" "}
          {resultado.facturasYaImportadas}. Omitidas: {resultado.facturasOmitidas}.
        </p>
      )}

      {r && prev && (
        <div className="space-y-4">
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            {[
              ["Clientes nuevos", r.clientesNuevos],
              ["Clientes que ya existen", r.clientesExistentes],
              ["Facturas nuevas", r.facturasNuevas],
              ["Ya importadas", r.facturasYaImportadas],
              ["Sin fecha (omitidas)", r.facturasOmitidas],
              ["Monto a importar", formatColones(r.totalNuevo)],
              ["Líneas con producto del inventario", `${r.lineasEmparejadas} de ${r.lineasProducto}`],
              ["Facturas sin desglose", r.facturasSinDesglose],
            ].map(([k, v]) => (
              <div key={String(k)} className="rounded-xl bg-mist-50 px-3.5 py-3">
                <dt className="text-xs text-abyss-900/50">{k}</dt>
                <dd className="mt-0.5 font-semibold text-abyss-900">{v}</dd>
              </div>
            ))}
          </dl>

          {prev.plan.problemas.length > 0 && (
            <details className="rounded-xl border border-amber-200 bg-amber-50/50 px-4 py-3 text-sm" open>
              <summary className="flex cursor-pointer items-center gap-2 font-semibold text-amber-700">
                <TriangleAlert className="h-4 w-4" /> {prev.plan.problemas.length} puntos para revisar
              </summary>
              <ul className="mt-2 space-y-1 text-abyss-900/70">
                {prev.plan.problemas.map((p, i) => (
                  <li key={i}>
                    <span className="font-medium">{p.donde}:</span> {p.mensaje}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {prev.plan.productosSinEmparejar.length > 0 && (
            <details className="rounded-xl border border-abyss-900/10 px-4 py-3 text-sm">
              <summary className="cursor-pointer font-semibold text-abyss-900/70">
                {prev.plan.productosSinEmparejar.length} productos del Excel que no están en el inventario (entran
                igual a las facturas y al ranking)
              </summary>
              <ul className="mt-2 grid gap-x-6 gap-y-1 text-abyss-900/65 sm:grid-cols-2">
                {prev.plan.productosSinEmparejar.map((p) => (
                  <li key={p.producto}>
                    {p.producto} <span className="text-abyss-900/40">· {p.unidades} u</span>
                  </li>
                ))}
              </ul>
            </details>
          )}

          <button
            onClick={importar}
            disabled={cargando || r.facturasNuevas === 0}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-turquoise-500/20 disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4" />
            {r.facturasNuevas === 0 ? "No hay nada nuevo que importar" : `Importar ${r.facturasNuevas} facturas`}
          </button>
        </div>
      )}
    </section>
  );
}
