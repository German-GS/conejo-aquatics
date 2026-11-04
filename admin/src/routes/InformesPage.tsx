import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, TriangleAlert } from "lucide-react";
import { InformeVentas } from "@/components/informes/InformeVentas";
import { DatosInformes } from "@/components/informes/DatosInformes";
import { ProductosPendientes } from "@/components/contabilidad/ProductosPendientes";
import { api, ApiError } from "@/lib/api";
import type { ControlContable } from "@/lib/contabilidad";
import { formatColones } from "@/lib/format";
import { METODO_PAGO_LABELS, type MetodoPago } from "@/lib/facturas";
import type {
  AntiguedadCxC,
  ClienteTop,
  CobroMetodo,
  ProductoVendido,
  Rango,
  VentaMensual,
  VentaSemanal,
} from "@/lib/informes";

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function etiquetaMes(periodo: string): string {
  const [anio, mes] = periodo.split("-").map(Number);
  return `${MESES[mes - 1]} ${String(anio).slice(2)}`;
}

function etiquetaSemana(periodo: string): string {
  const [, mes, dia] = periodo.split("-").map(Number);
  return `${dia} ${MESES[mes - 1]}`;
}

function hoyISO(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Costa_Rica" });
}

function sumarDias(iso: string, dias: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

type Preset = "mes" | "30" | "90" | "anio";
const PRESETS: { clave: Preset; label: string }[] = [
  { clave: "mes", label: "Este mes" },
  { clave: "30", label: "30 días" },
  { clave: "90", label: "90 días" },
  { clave: "anio", label: "Este año" },
];

function rangoDe(preset: Preset): Rango {
  const hasta = hoyISO();
  if (preset === "mes") return { desde: `${hasta.slice(0, 8)}01`, hasta };
  if (preset === "anio") return { desde: `${hasta.slice(0, 4)}-01-01`, hasta };
  return { desde: sumarDias(hasta, preset === "30" ? -29 : -89), hasta };
}

function BarChart({
  datos,
  etiqueta,
  alto = 160,
}: {
  datos: { clave: string; valor: number }[];
  etiqueta: (clave: string) => string;
  alto?: number;
}) {
  const max = Math.max(...datos.map((d) => d.valor), 1);
  return (
    <div className="flex items-end gap-1.5 sm:gap-2" style={{ height: alto + 40 }}>
      {datos.map((d) => (
        <div key={d.clave} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
          <span className="text-[10px] font-semibold text-abyss-900/50">
            {d.valor > 0 ? formatColones(d.valor) : ""}
          </span>
          <div
            title={`${etiqueta(d.clave)}: ${formatColones(d.valor)}`}
            className="w-full rounded-t-md bg-gradient-to-t from-ocean-700 to-turquoise-500"
            style={{ height: Math.max((d.valor / max) * alto, d.valor > 0 ? 3 : 1) }}
          />
          <span className="w-full truncate text-center text-[10px] text-abyss-900/45">
            {etiqueta(d.clave)}
          </span>
        </div>
      ))}
    </div>
  );
}

function Tarjeta({ titulo, subtitulo, children }: { titulo: string; subtitulo?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-abyss-900/5 bg-white p-5 shadow-sm">
      <h2 className="font-display text-base font-bold text-abyss-900">{titulo}</h2>
      {subtitulo && <p className="mt-0.5 text-xs text-abyss-900/45">{subtitulo}</p>}
      <div className="mt-4">{children}</div>
    </div>
  );
}

function ListaRanking({
  filas,
  vacio,
}: {
  filas: { nombre: string; detalle: string; monto: number }[];
  vacio: string;
}) {
  if (filas.length === 0) return <p className="text-sm text-abyss-900/45">{vacio}</p>;
  const max = Math.max(...filas.map((f) => f.monto), 1);
  return (
    <ol className="space-y-3">
      {filas.map((f, i) => (
        <li key={`${f.nombre}-${i}`}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-medium text-abyss-900">
              <span className="mr-2 text-xs text-abyss-900/35">{i + 1}.</span>
              {f.nombre}
            </span>
            <span className="shrink-0 font-semibold text-abyss-900">{formatColones(f.monto)}</span>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-mist-100">
              <div
                className="h-full rounded-full bg-turquoise-500"
                style={{ width: `${(f.monto / max) * 100}%` }}
              />
            </div>
            <span className="shrink-0 text-[11px] text-abyss-900/45">{f.detalle}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function InformesPage() {
  const [mensual, setMensual] = useState<VentaMensual[] | null>(null);
  const [semanal, setSemanal] = useState<VentaSemanal[] | null>(null);
  const [antiguedad, setAntiguedad] = useState<AntiguedadCxC | null>(null);
  const [preset, setPreset] = useState<Preset>("30");
  const rango = useMemo(() => rangoDe(preset), [preset]);
  const [productos, setProductos] = useState<ProductoVendido[] | null>(null);
  const [clientes, setClientes] = useState<ClienteTop[] | null>(null);
  const [cobros, setCobros] = useState<CobroMetodo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [provisionales, setProvisionales] = useState(0);
  const [verPendientes, setVerPendientes] = useState(false);
  const [vista, setVista] = useState<"panorama" | "ventas" | "datos">("panorama");

  const fallo = (err: unknown) =>
    setError(err instanceof ApiError ? err.message : "No se pudo cargar un informe.");

  useEffect(() => {
    api.get<VentaMensual[]>("/informes/ventas-mensuales?meses=12").then(setMensual).catch(fallo);
    api.get<VentaSemanal[]>("/informes/ventas-semanales?semanas=12").then(setSemanal).catch(fallo);
    api.get<AntiguedadCxC>("/informes/cuentas-por-cobrar").then(setAntiguedad).catch(fallo);
    // Solo quien ve contabilidad puede consultar el control; si no, simplemente no se muestra el aviso.
    api
      .get<ControlContable>("/contabilidad/control")
      .then((c) => setProvisionales(c.productosDetalleIgualMayoreo))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const q = `desde=${rango.desde}&hasta=${rango.hasta}`;
    api
      .get<{ productos: ProductoVendido[] }>(`/informes/productos-mas-vendidos?${q}`)
      .then((r) => setProductos(r.productos))
      .catch(fallo);
    api
      .get<{ clientes: ClienteTop[] }>(`/informes/mejores-clientes?${q}`)
      .then((r) => setClientes(r.clientes))
      .catch(fallo);
    api
      .get<{ metodos: CobroMetodo[] }>(`/informes/cobros-por-metodo?${q}`)
      .then((r) => setCobros(r.metodos))
      .catch(fallo);
  }, [rango]);

  const mesActual = mensual?.[mensual.length - 1];
  const mesAnterior = mensual && mensual.length > 1 ? mensual[mensual.length - 2] : undefined;
  const total12 = mensual?.reduce((s, m) => s + m.ventas, 0) ?? 0;
  const margen = mesActual && mesActual.ventas > 0 ? Math.round((mesActual.utilidad / mesActual.ventas) * 100) : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-abyss-900">Informes</h1>
        <p className="mt-1 text-sm text-abyss-900/55">
          Los totales de dinero salen del libro mayor; el detalle por producto y cliente, de las
          facturas no anuladas.
        </p>
      </div>

      <div className="no-imprimir flex w-fit gap-1.5 rounded-full bg-mist-100 p-1">
        {([["panorama", "Panorama"], ["ventas", "Informe de ventas"], ["datos", "Datos y Power BI"]] as const).map(([clave, label]) => (
          <button
            key={clave}
            onClick={() => setVista(clave)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
              vista === clave ? "bg-white text-ocean-700 shadow-sm" : "text-abyss-900/55"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {vista === "ventas" && <InformeVentas />}
      {vista === "datos" && <DatosInformes />}

      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>}

      {provisionales > 0 && (
        <div className="no-imprimir overflow-hidden rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 to-amber-100/70 shadow-sm">
          <button
            type="button"
            onClick={() => setVerPendientes((v) => !v)}
            aria-expanded={verPendientes}
            className="flex w-full items-center gap-4 px-5 py-4 text-left"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-500 text-white shadow-md shadow-amber-500/30">
              <TriangleAlert className="h-6 w-6" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-base font-bold text-amber-900">
                {provisionales} producto{provisionales === 1 ? "" : "s"} con el precio sin definir bien
              </span>
              <span className="block text-sm text-amber-900/75">
                Tienen el mayoreo igual al detalle. Si además no tienen costo cargado, su utilidad aparece
                por encima de la real y las ventas y la utilidad de abajo pueden no ser confiables.
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-white/80 px-3.5 py-1.5 text-sm font-bold text-amber-900 ring-1 ring-amber-300">
              {verPendientes ? "Ocultar" : "Ver cuáles son"}
              <ChevronDown className={`h-4 w-4 transition-transform ${verPendientes ? "rotate-180" : ""}`} />
            </span>
          </button>
          {verPendientes && (
            <div className="border-t border-amber-200 bg-white/60 px-5 py-4">
              <ProductosPendientes />
              <p className="mt-3 text-xs text-amber-900/70">
                Al corregirlos, este aviso desaparece solo.{" "}
                <Link to="/contabilidad" className="font-semibold text-amber-900 underline">
                  Ver la nota completa en Contabilidad →
                </Link>
              </p>
            </div>
          )}
        </div>
      )}

      {vista === "panorama" && (
        <>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: "Ventas del mes", valor: mesActual ? formatColones(mesActual.ventas) : "—", nota: mesAnterior ? `mes anterior: ${formatColones(mesAnterior.ventas)}` : "" },
          { label: "Utilidad bruta del mes", valor: mesActual ? formatColones(mesActual.utilidad) : "—", nota: margen !== null ? `margen ${margen}%` : "ventas − costo de ventas" },
          { label: "Facturas del mes", valor: mesActual ? String(mesActual.facturas) : "—", nota: "sin contar anuladas" },
          { label: "Ventas, últimos 12 meses", valor: mensual ? formatColones(total12) : "—", nota: "" },
        ].map((k) => (
          <div key={k.label} className="rounded-2xl border border-abyss-900/5 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-abyss-900/45">{k.label}</p>
            <p className="mt-1 font-display text-xl font-bold text-abyss-900 sm:text-2xl">{k.valor}</p>
            <p className="text-xs text-abyss-900/45">{k.nota}</p>
          </div>
        ))}
      </div>

      <Tarjeta titulo="Ventas mensuales" subtitulo="Últimos 12 meses — total de la cuenta Ventas (4000) del mayor">
        {!mensual ? (
          <p className="text-sm text-abyss-900/40">Cargando…</p>
        ) : (
          <BarChart
            datos={mensual.map((m) => ({ clave: m.periodo, valor: m.ventas }))}
            etiqueta={etiquetaMes}
          />
        )}
      </Tarjeta>

      <Tarjeta titulo="Ventas semanales" subtitulo="Últimas 12 semanas (semana que empieza el lunes indicado)">
        {!semanal ? (
          <p className="text-sm text-abyss-900/40">Cargando…</p>
        ) : (
          <BarChart
            datos={semanal.map((w) => ({ clave: w.periodo, valor: w.ventas }))}
            etiqueta={etiquetaSemana}
          />
        )}
      </Tarjeta>

      {mensual && (
        <div className="overflow-hidden rounded-2xl border border-abyss-900/5 bg-white shadow-sm">
          <div className="border-b border-abyss-900/5 bg-mist-50/60 px-5 py-3">
            <h2 className="font-display text-sm font-bold text-abyss-900">Resultado por mes</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="border-b border-abyss-900/5 text-xs font-semibold uppercase tracking-wide text-abyss-900/45">
                <tr>
                  <th className="px-5 py-3">Mes</th>
                  <th className="px-5 py-3 text-right">Facturas</th>
                  <th className="px-5 py-3 text-right">Ventas</th>
                  <th className="px-5 py-3 text-right">Costo de ventas</th>
                  <th className="px-5 py-3 text-right">Utilidad bruta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-abyss-900/5">
                {[...mensual].reverse().map((m) => (
                  <tr key={m.periodo}>
                    <td className="px-5 py-3 font-medium text-abyss-900">{etiquetaMes(m.periodo)}</td>
                    <td className="px-5 py-3 text-right text-abyss-900/60">{m.facturas}</td>
                    <td className="px-5 py-3 text-right text-abyss-900">{formatColones(m.ventas)}</td>
                    <td className="px-5 py-3 text-right text-abyss-900/60">{formatColones(m.costo)}</td>
                    <td className="px-5 py-3 text-right font-semibold text-abyss-900">{formatColones(m.utilidad)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-abyss-900/60">Período para el detalle:</span>
        <div className="flex gap-1.5 rounded-full bg-mist-100 p-1">
          {PRESETS.map((p) => (
            <button
              key={p.clave}
              onClick={() => setPreset(p.clave)}
              className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                preset === p.clave ? "bg-white text-ocean-700 shadow-sm" : "text-abyss-900/55"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <span className="text-xs text-abyss-900/40">
          {rango.desde} → {rango.hasta}
        </span>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Tarjeta titulo="Productos más vendidos" subtitulo="Por unidades vendidas">
          {!productos ? (
            <p className="text-sm text-abyss-900/40">Cargando…</p>
          ) : (
            <ListaRanking
              vacio="No hay ventas en este período."
              filas={productos.map((p) => ({
                nombre: p.producto,
                detalle: `${p.unidades} u.`,
                monto: p.total,
              }))}
            />
          )}
        </Tarjeta>

        <Tarjeta titulo="Mejores clientes" subtitulo="Por monto facturado">
          {!clientes ? (
            <p className="text-sm text-abyss-900/40">Cargando…</p>
          ) : (
            <ListaRanking
              vacio="No hay ventas en este período."
              filas={clientes.map((c) => ({
                nombre: c.cliente,
                detalle: `${c.facturas} fact.`,
                monto: c.total,
              }))}
            />
          )}
        </Tarjeta>

        <Tarjeta titulo="Cobros por método de pago" subtitulo="Dinero que entró a caja y bancos">
          {!cobros ? (
            <p className="text-sm text-abyss-900/40">Cargando…</p>
          ) : (
            <ListaRanking
              vacio="No hay cobros en este período."
              filas={cobros.map((c) => ({
                nombre: METODO_PAGO_LABELS[c.metodo as MetodoPago] ?? c.metodo,
                detalle: `${c.pagos} pago${c.pagos === 1 ? "" : "s"}`,
                monto: c.total,
              }))}
            />
          )}
        </Tarjeta>

        <Tarjeta
          titulo="Antigüedad de cuentas por cobrar"
          subtitulo="Cuánto se debe y hace cuánto venció"
        >
          {!antiguedad ? (
            <p className="text-sm text-abyss-900/40">Cargando…</p>
          ) : (
            <div>
              <div className="divide-y divide-abyss-900/5">
                {antiguedad.tramos.map((t) => (
                  <div key={t.clave} className="flex items-center justify-between py-2.5 text-sm">
                    <span className={t.clave === "al_dia" ? "text-abyss-900/70" : "text-red-700/80"}>
                      {t.etiqueta}
                      <span className="ml-2 text-xs text-abyss-900/40">
                        {t.facturas} fact.
                      </span>
                    </span>
                    <span className="font-semibold text-abyss-900">{formatColones(t.monto)}</span>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-abyss-900/10 pt-3 text-sm">
                <span className="font-semibold text-abyss-900">Total por cobrar</span>
                <span className="font-display text-lg font-bold text-abyss-900">
                  {formatColones(antiguedad.total)}
                </span>
              </div>
              <p
                className={`mt-2 text-xs ${antiguedad.cuadra ? "text-seafoam-600" : "font-semibold text-red-600"}`}
              >
                {antiguedad.cuadra
                  ? "✓ Coincide con la cuenta 1200 del libro mayor."
                  : `⚠ No coincide con la cuenta 1200 del mayor (${formatColones(antiguedad.saldoMayor)}).`}
              </p>
            </div>
          )}
        </Tarjeta>
      </div>
        </>
      )}
    </div>
  );
}
