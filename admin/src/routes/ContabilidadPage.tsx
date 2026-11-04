import { useEffect, useState } from "react";
import { ProductosPendientes } from "@/components/contabilidad/ProductosPendientes";
import { AlertTriangle, BookMarked, Info, BookOpen, CheckCircle2, ChevronDown, Landmark } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { formatColones } from "@/lib/format";
import { TIPO_MOVIMIENTO_LABELS } from "@/lib/inventario";
import {
  TIPO_CUENTA_LABELS,
  type AsientoContable,
  type ControlContable,
  type CuentaContable,
  type MayorDeCuenta,
  type TipoCuenta,
} from "@/lib/contabilidad";

const ORDEN_TIPOS: TipoCuenta[] = ["activo", "pasivo", "patrimonio", "ingreso", "gasto"];

export default function ContabilidadPage() {
  const [cuentas, setCuentas] = useState<CuentaContable[] | null>(null);
  const [asientos, setAsientos] = useState<AsientoContable[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"cuentas" | "mayor" | "asientos">("cuentas");
  const [control, setControl] = useState<ControlContable | null>(null);
  const [cuentaMayor, setCuentaMayor] = useState<string>("");
  const [verPendientes, setVerPendientes] = useState(false);
  const [mayor, setMayor] = useState<MayorDeCuenta | null>(null);

  useEffect(() => {
    Promise.all([
      api.get<CuentaContable[]>("/contabilidad/cuentas"),
      api.get<AsientoContable[]>("/contabilidad/asientos"),
      api.get<ControlContable>("/contabilidad/control"),
    ])
      .then(([c, a, ctl]) => {
        setCuentas(c);
        setAsientos(a);
        setControl(ctl);
        setCuentaMayor((actual) => actual || c.find((x) => x.codigo === "1200")?.codigo || c[0]?.codigo || "");
      })
      .catch((err) =>
        setError(err instanceof ApiError ? err.message : "No se pudo cargar contabilidad."),
      );
  }, []);

  useEffect(() => {
    if (!cuentaMayor) return;
    let activo = true;
    api
      .get<MayorDeCuenta>(`/contabilidad/mayor/${cuentaMayor}`)
      .then((m) => activo && setMayor(m))
      .catch((err) =>
        setError(err instanceof ApiError ? err.message : "No se pudo cargar el libro mayor."),
      );
    return () => {
      activo = false;
    };
  }, [cuentaMayor]);

  const hayHallazgos =
    !!control &&
    (control.movimientosSinAsiento.length > 0 ||
      control.asientosSinOrigen > 0 ||
      !control.cuadra);

  const cuentasPorTipo = ORDEN_TIPOS.map((tipo) => ({
    tipo,
    cuentas: (cuentas ?? []).filter((c) => c.tipo === tipo),
  })).filter((grupo) => grupo.cuentas.length > 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-abyss-900">Contabilidad</h1>
        <p className="mt-1 text-sm text-abyss-900/55">
          Libro mayor del negocio: todo movimiento de dinero —inventario,
          ventas y cobros— se asienta acá automáticamente, y no se lleva en
          ningún otro lado. Seres vivos clasificados según NIC 2 (comprados)
          o NIIF 41 (producción propia).
        </p>
      </div>

      {control && (
        <div
          className={`rounded-2xl border px-5 py-4 text-sm ${
            hayHallazgos
              ? "border-amber-200 bg-amber-50/60 text-amber-900"
              : "border-seafoam-500/20 bg-seafoam-50 text-seafoam-600"
          }`}
        >
          <div className="flex items-center gap-2 font-semibold">
            {hayHallazgos ? (
              <AlertTriangle className="h-4 w-4" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            {hayHallazgos ? "Control del mayor: hay cosas por revisar" : "Control del mayor: todo cuadra"}
            <span className="ml-auto font-mono text-xs font-normal opacity-70">
              Debe {formatColones(control.totalDebe)} · Haber {formatColones(control.totalHaber)}
            </span>
          </div>
          {hayHallazgos && (
            <ul className="mt-2 list-disc space-y-1 pl-6 text-xs">
              {control.movimientosSinAsiento.map((m) => (
                <li key={m.tipo}>
                  {m.cantidad} movimiento{m.cantidad === 1 ? "" : "s"} de{" "}
                  <strong>{TIPO_MOVIMIENTO_LABELS[m.tipo] ?? m.tipo}</strong> sin asiento (el
                  producto no tiene costo cargado; se asienta cuando se ingrese con valor).
                </li>
              ))}
              {control.asientosSinOrigen > 0 && (
                <li>
                  {control.asientosSinOrigen} asiento{control.asientosSinOrigen === 1 ? "" : "s"} cuyo
                  movimiento o factura de origen ya no existe.
                </li>
              )}
              {!control.cuadra && <li>El debe y el haber no coinciden.</li>}
            </ul>
          )}
        </div>
      )}

      {control && control.productosDetalleIgualMayoreo > 0 && (
        <div className="rounded-2xl border border-ocean-700/15 bg-ocean-700/[0.04] px-5 py-4 text-sm text-abyss-900/80">
          <div className="flex flex-wrap items-center gap-2 font-semibold text-ocean-700">
            <Info className="h-4 w-4" />
            Nota: productos con mayoreo igual al detalle
            <span className="rounded-full bg-ocean-700/10 px-2 py-0.5 text-xs">
              {control.productosDetalleIgualMayoreo} productos
            </span>
            <button
              type="button"
              onClick={() => setVerPendientes((v) => !v)}
              className="ml-auto rounded-full bg-ocean-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-ocean-600"
            >
              {verPendientes ? "Ocultar productos" : "Ver cuáles son"}
            </button>
          </div>
          {verPendientes && (
            <div className="mt-3">
              <ProductosPendientes />
            </div>
          )}
          <p className="mt-2 text-[13px] leading-relaxed">
            En el catálogo, el precio de <strong>mayoreo</strong> (distribuidores) es siempre{" "}
            <strong>menor</strong> que el del <strong>detalle</strong>: se fija igual al costo, y el
            detalle es el precio al público. Estos productos no lo cumplen porque{" "}
            <strong>no tienen costo cargado (₡0)</strong> y no hay de dónde sacar el mayoreo, así que
            quedaron con el mayoreo igual al detalle. Es un dato que{" "}
            <strong>no refleja la realidad</strong>, y mientras no se corrija la contabilidad lo
            arrastra:
          </p>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[13px] leading-relaxed">
            <li>
              <strong>Ventas (4000) y cuentas por cobrar (1200):</strong> una factura a un cliente
              mayorista sobre uno de estos productos se emite al precio de <em>detalle</em>, más alto
              que el de un distribuidor, así que el ingreso queda sobrestimado.
            </li>
            <li>
              <strong>Costo de ventas y utilidad bruta:</strong> sin costo (₡0) la venta no genera
              asiento de costo, por lo que la utilidad que muestran Informes y el Libro mayor sale{" "}
              <em>más alta</em> de lo real y el margen no es confiable para esos productos.
            </li>
            <li>
              <strong>Inventario (1300, 1310, 1320):</strong> lo que entre con costo ₡0 no se valora
              ni genera asiento, así que el inventario contable queda por debajo del real hasta
              cargar el costo.
            </li>
            <li>
              <strong>Facturas ya emitidas:</strong> no cambian al corregir los precios después. Los
              asientos son definitivos; si una factura quedó mal, se anula y se emite de nuevo.
            </li>
          </ul>
          <p className="mt-2 text-[13px] leading-relaxed">
            <strong>Qué hacer:</strong> entrar a cada producto, cargar su costo y definir un mayoreo
            menor que el detalle — el cambio queda en la bitácora de Actividad y el producto sale de
            esta lista. Conviene hacerlo antes de usar los informes para tomar decisiones.
          </p>
        </div>
      )}

      <div className="flex gap-1.5 rounded-full bg-mist-100 p-1 w-fit">
        <button
          onClick={() => setTab("cuentas")}
          className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
            tab === "cuentas" ? "bg-white text-ocean-700 shadow-sm" : "text-abyss-900/55"
          }`}
        >
          <Landmark className="h-4 w-4" />
          Catálogo de cuentas
        </button>
        <button
          onClick={() => setTab("mayor")}
          className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
            tab === "mayor" ? "bg-white text-ocean-700 shadow-sm" : "text-abyss-900/55"
          }`}
        >
          <BookMarked className="h-4 w-4" />
          Libro mayor
        </button>
        <button
          onClick={() => setTab("asientos")}
          className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
            tab === "asientos" ? "bg-white text-ocean-700 shadow-sm" : "text-abyss-900/55"
          }`}
        >
          <BookOpen className="h-4 w-4" />
          Libro diario
        </button>
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>
      )}

      {tab === "cuentas" && (
        <div className="space-y-6">
          {!cuentas ? (
            <p className="text-sm text-abyss-900/40">Cargando…</p>
          ) : (
            cuentasPorTipo.map((grupo) => (
              <div
                key={grupo.tipo}
                className="overflow-hidden rounded-2xl border border-abyss-900/5 bg-white shadow-sm"
              >
                <div className="border-b border-abyss-900/5 bg-mist-50/60 px-5 py-3">
                  <h2 className="font-display text-sm font-bold text-abyss-900">
                    {TIPO_CUENTA_LABELS[grupo.tipo]}
                  </h2>
                </div>
                <div className="divide-y divide-abyss-900/5">
                  {grupo.cuentas.map((cuenta) => (
                    <div
                      key={cuenta.id}
                      className="flex items-center justify-between px-5 py-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-abyss-900">
                          {cuenta.codigo} — {cuenta.nombre}
                        </p>
                      </div>
                      <p className="text-sm font-bold text-abyss-900">
                        {formatColones(cuenta.saldo)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "mayor" && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <select
              aria-label="Cuenta"
              value={cuentaMayor}
              onChange={(e) => setCuentaMayor(e.target.value)}
              className="w-full appearance-none rounded-xl border border-abyss-900/10 bg-white py-2.5 pl-3.5 pr-9 text-sm text-abyss-900 outline-none focus:border-turquoise-500"
            >
              {(cuentas ?? []).map((c) => (
                <option key={c.id} value={c.codigo}>
                  {c.codigo} — {c.nombre}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/40" />
          </div>

          <div className="overflow-hidden rounded-2xl border border-abyss-900/5 bg-white shadow-sm">
            {!mayor || mayor.cuenta.codigo !== cuentaMayor ? (
              <p className="px-5 py-6 text-sm text-abyss-900/40">Cargando…</p>
            ) : mayor.movimientos.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-abyss-900/45">
                Esta cuenta todavía no tiene movimientos.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="border-b border-abyss-900/5 bg-mist-50/60 text-xs font-semibold uppercase tracking-wide text-abyss-900/45">
                    <tr>
                      <th className="px-5 py-3">Fecha</th>
                      <th className="px-5 py-3">Descripción</th>
                      <th className="px-5 py-3 text-right">Debe</th>
                      <th className="px-5 py-3 text-right">Haber</th>
                      <th className="px-5 py-3 text-right">Saldo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-abyss-900/5">
                    {mayor.movimientos.map((m, i) => (
                      <tr key={`${m.asientoId}-${i}`}>
                        <td className="whitespace-nowrap px-5 py-3 text-abyss-900/55">
                          {new Date(m.fecha).toLocaleDateString("es-CR", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </td>
                        <td className="px-5 py-3 text-abyss-900">{m.descripcion}</td>
                        <td className="px-5 py-3 text-right font-mono text-abyss-900/70">
                          {m.debe > 0 ? formatColones(m.debe) : ""}
                        </td>
                        <td className="px-5 py-3 text-right font-mono text-abyss-900/70">
                          {m.haber > 0 ? formatColones(m.haber) : ""}
                        </td>
                        <td className="px-5 py-3 text-right font-mono font-semibold text-abyss-900">
                          {formatColones(m.saldo)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t border-abyss-900/10 bg-mist-50/60">
                    <tr>
                      <td colSpan={4} className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-abyss-900/50">
                        Saldo actual ({mayor.cuenta.naturaleza})
                      </td>
                      <td className="px-5 py-3 text-right font-mono font-bold text-abyss-900">
                        {formatColones(mayor.saldo)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "asientos" && (
        <div className="overflow-hidden rounded-2xl border border-abyss-900/5 bg-white shadow-sm">
          {!asientos ? (
            <p className="px-5 py-6 text-sm text-abyss-900/40">Cargando…</p>
          ) : asientos.length === 0 ? (
            <p className="px-5 py-6 text-center text-sm text-abyss-900/45">
              Todavía no hay asientos registrados.
            </p>
          ) : (
            <div className="divide-y divide-abyss-900/5">
              {asientos.map((asiento) => (
                <div key={asiento.id} className="px-5 py-4">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-sm font-semibold text-abyss-900">
                      {asiento.descripcion}
                    </p>
                    <p className="text-xs text-abyss-900/40">
                      {new Date(asiento.fecha).toLocaleDateString("es-CR", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </p>
                  </div>
                  <div className="space-y-1">
                    {asiento.lineas.map((linea) => (
                      <div
                        key={linea.id}
                        className="flex items-center justify-between text-xs text-abyss-900/60"
                      >
                        <span>
                          {linea.cuenta.codigo} — {linea.cuenta.nombre}
                        </span>
                        <span className="font-mono">
                          {Number(linea.debe) > 0
                            ? `Debe ${formatColones(Number(linea.debe))}`
                            : `Haber ${formatColones(Number(linea.haber))}`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
