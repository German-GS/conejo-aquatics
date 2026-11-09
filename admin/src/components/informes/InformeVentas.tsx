import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Download, Loader2, Printer, TriangleAlert } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { formatColones } from "@/lib/format";
import { descargarBlob } from "@/lib/sistema";
import { numeroFactura, TIPO_VENTA_LABELS, type TipoVenta } from "@/lib/facturas";
import type { Agrupar, InformeVentas as Informe } from "@/lib/informe-ventas";

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const COLOR = { mayoreo: "#0e5c6b", detalle: "#14b8a6" } as const; // ocean-700 / turquoise-500

const hoyISO = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Costa_Rica" });
function sumarDias(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function lunesDe(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return sumarDias(iso, -((d.getUTCDay() + 6) % 7));
}
function diasEntre(a: string, b: string): number {
  return Math.round((new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime()) / 86_400_000);
}
const fechaCorta = (iso: string) => {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} ${MESES[m - 1]}`;
};
const fechaLarga = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MESES[m - 1]} ${y}`;
};

type Preset = "hoy" | "semana" | "mes" | "mes-pasado" | "30" | "anio";
const PRESETS: { clave: Preset; label: string }[] = [
  { clave: "hoy", label: "Hoy" },
  { clave: "semana", label: "Esta semana" },
  { clave: "mes", label: "Este mes" },
  { clave: "mes-pasado", label: "Mes pasado" },
  { clave: "30", label: "30 días" },
  { clave: "anio", label: "Este año" },
];

function rangoDe(p: Preset): { desde: string; hasta: string } {
  const hoy = hoyISO();
  switch (p) {
    case "hoy":
      return { desde: hoy, hasta: hoy };
    case "semana":
      return { desde: lunesDe(hoy), hasta: hoy };
    case "mes":
      return { desde: `${hoy.slice(0, 8)}01`, hasta: hoy };
    case "mes-pasado": {
      const finMesPasado = sumarDias(`${hoy.slice(0, 8)}01`, -1);
      return { desde: `${finMesPasado.slice(0, 8)}01`, hasta: finMesPasado };
    }
    case "anio":
      return { desde: `${hoy.slice(0, 4)}-01-01`, hasta: hoy };
    default:
      return { desde: sumarDias(hoy, -29), hasta: hoy };
  }
}

// Agrupación sugerida según el largo del período (se puede cambiar a mano).
function agrupacionPara(desde: string, hasta: string): Agrupar {
  const dias = diasEntre(desde, hasta) + 1;
  return dias <= 35 ? "dia" : dias <= 120 ? "semana" : "mes";
}

function etiquetaPeriodo(iso: string, agrupar: Agrupar): string {
  if (agrupar === "mes") return `${MESES[Number(iso.slice(5, 7)) - 1]} ${iso.slice(2, 4)}`;
  return fechaCorta(iso);
}

function BadgeTipo({ tipo }: { tipo: TipoVenta }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
        tipo === "mayoreo" ? "bg-ocean-700/10 text-ocean-700" : "bg-turquoise-50 text-turquoise-600"
      }`}
    >
      {TIPO_VENTA_LABELS[tipo]}
    </span>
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

function Apilado({ serie, agrupar }: { serie: Informe["serie"]; agrupar: Agrupar }) {
  const max = Math.max(...serie.map((s) => s.detalle + s.mayoreo), 1);
  // Con muchos períodos solo se rotulan algunos para que no se encimen.
  const cada = Math.max(1, Math.ceil(serie.length / 8));
  return (
    <div className="flex h-52 items-end gap-[3px] sm:gap-1">
      {serie.map((s, i) => {
        const total = s.detalle + s.mayoreo;
        const alto = (total / max) * 100;
        return (
          <div
            key={s.periodo}
            className="flex h-full min-w-0 flex-1 flex-col items-center justify-end"
            title={`${etiquetaPeriodo(s.periodo, agrupar)} — Mayoreo ${formatColones(s.mayoreo)} · Detalle ${formatColones(s.detalle)}`}
          >
            <div className="flex w-full flex-col justify-end overflow-hidden rounded-t" style={{ height: `${Math.max(alto, total > 0 ? 2 : 0)}%` }}>
              <div style={{ height: `${total ? (s.detalle / total) * 100 : 0}%`, background: COLOR.detalle }} />
              <div style={{ height: `${total ? (s.mayoreo / total) * 100 : 0}%`, background: COLOR.mayoreo }} />
            </div>
            <span className="mt-1.5 flex h-4 w-full justify-center whitespace-nowrap text-[10px] text-abyss-900/45">
              {i % cada === 0 ? etiquetaPeriodo(s.periodo, agrupar) : ""}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function InformeVentas() {
  const [preset, setPreset] = useState<Preset | null>("mes");
  const [rango, setRango] = useState(() => rangoDe("mes"));
  const [agrupar, setAgrupar] = useState<Agrupar>(() => agrupacionPara(rangoDe("mes").desde, rangoDe("mes").hasta));
  const [datos, setDatos] = useState<Informe | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  useEffect(() => {
    let activo = true;
    setCargando(true);
    api
      .get<Informe>(`/informes/ventas?desde=${rango.desde}&hasta=${rango.hasta}&agrupar=${agrupar}`)
      .then((d) => {
        if (!activo) return;
        setDatos(d);
        setError(null);
      })
      .catch((err) => activo && setError(err instanceof ApiError ? err.message : "No se pudo cargar el informe."))
      .finally(() => activo && setCargando(false));
    return () => {
      activo = false;
    };
  }, [rango, agrupar]);

  function elegirPreset(p: Preset) {
    const r = rangoDe(p);
    setPreset(p);
    setRango(r);
    setAgrupar(agrupacionPara(r.desde, r.hasta));
  }

  function cambiarFecha(campo: "desde" | "hasta", valor: string) {
    if (!valor) return;
    const r = { ...rango, [campo]: valor };
    if (r.desde > r.hasta) return;
    setPreset(null);
    setRango(r);
    setAgrupar(agrupacionPara(r.desde, r.hasta));
  }

  const hayVentas = (datos?.resumen.facturas ?? 0) > 0;
  const mayoreo = datos?.porTipo.mayoreo;
  const detalle = datos?.porTipo.detalle;

  const filasTipo = useMemo(
    () =>
      datos
        ? (["mayoreo", "detalle"] as TipoVenta[]).map((t) => ({ tipo: t, ...datos.porTipo[t] }))
        : [],
    [datos],
  );

  // Antes se bajaba un CSV con varias tablas y títulos mezclados, difícil de llevar a Power BI. Ahora se baja el Excel de
  // «Datos y Power BI»: una hoja por tabla (facturas, productos vendidos, pagos…) con el mismo rango de fechas del informe.
  async function descargarExcel() {
    if (!datos) return;
    try {
      descargarBlob(await api.getBlob(`/informes/datos/paquete.xlsx?desde=${datos.desde}&hasta=${datos.hasta}`), `aquatics-datos-${datos.desde}_a_${datos.hasta}.xlsx`);
    } catch {
      // el informe sigue visible; solo falló la descarga
    }
  }

  const inputFecha =
    "rounded-xl border border-abyss-900/10 bg-white px-3 py-2 text-sm text-abyss-900 outline-none focus:border-turquoise-500";

  return (
    <div className="space-y-6">
      <div className="no-imprimir flex flex-wrap items-end gap-3 rounded-2xl border border-abyss-900/5 bg-white p-4">
        <div className="flex max-w-full gap-1 overflow-x-auto rounded-full bg-mist-100 p-1">
          {PRESETS.map((p) => (
            <button
              key={p.clave}
              onClick={() => elegirPreset(p.clave)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                preset === p.clave ? "bg-white text-ocean-700 shadow-sm" : "text-abyss-900/55"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <label className="text-xs font-semibold text-abyss-900/50">
          Desde
          <input type="date" value={rango.desde} max={rango.hasta} onChange={(e) => cambiarFecha("desde", e.target.value)} className={`${inputFecha} mt-1 block`} />
        </label>
        <label className="text-xs font-semibold text-abyss-900/50">
          Hasta
          <input type="date" value={rango.hasta} min={rango.desde} max={hoyISO()} onChange={(e) => cambiarFecha("hasta", e.target.value)} className={`${inputFecha} mt-1 block`} />
        </label>
        <div className="text-xs font-semibold text-abyss-900/50">
          Agrupar por
          <div className="mt-1 flex gap-1 rounded-xl bg-mist-100 p-1">
            {(["dia", "semana", "mes"] as Agrupar[]).map((a) => (
              <button
                key={a}
                onClick={() => setAgrupar(a)}
                className={`rounded-lg px-3 py-1 text-sm font-semibold ${agrupar === a ? "bg-white text-ocean-700 shadow-sm" : "text-abyss-900/55"}`}
              >
                {a === "dia" ? "Día" : a === "semana" ? "Semana" : "Mes"}
              </button>
            ))}
          </div>
        </div>
        <div className="ml-auto flex gap-2">
          <button
            onClick={() => void descargarExcel()}
            disabled={!datos}
            className="flex items-center gap-1.5 rounded-xl border border-abyss-900/10 bg-white px-3.5 py-2 text-sm font-semibold text-abyss-900/65 hover:bg-mist-100 disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Excel para Power BI
          </button>
          <button
            onClick={() => window.print()}
            disabled={!datos}
            className="flex items-center gap-1.5 rounded-xl border border-abyss-900/10 bg-white px-3.5 py-2 text-sm font-semibold text-abyss-900/65 hover:bg-mist-100 disabled:opacity-50"
          >
            <Printer className="h-4 w-4" /> Imprimir
          </button>
        </div>
      </div>

      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>}

      {!datos ? (
        <p className="flex items-center justify-center gap-2 py-12 text-sm text-abyss-900/40">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
        </p>
      ) : (
        <div className={`space-y-6 ${cargando ? "opacity-60 transition-opacity" : ""}`}>
          <div>
            <h2 className="font-display text-lg font-bold text-abyss-900">
              Ventas del {fechaLarga(datos.desde)}
              {datos.desde !== datos.hasta && ` al ${fechaLarga(datos.hasta)}`}
            </h2>
            <p
              className={`mt-1 flex items-center gap-1.5 text-xs ${datos.cuadre.cuadra ? "text-seafoam-600" : "font-semibold text-red-600"}`}
            >
              {datos.cuadre.cuadra ? <CheckCircle2 className="h-3.5 w-3.5" /> : <TriangleAlert className="h-3.5 w-3.5" />}
              {datos.cuadre.cuadra
                ? `Coincide con la cuenta Ventas (4000) del libro mayor: ${formatColones(datos.cuadre.ventasMayor)}.`
                : `No coincide con el libro mayor (Ventas 4000: ${formatColones(datos.cuadre.ventasMayor)}).`}
            </p>
            {datos.resumen.bonificaciones.unidades > 0 && (
              <p className="mt-1 text-xs text-abyss-900/55">
                Bonificaciones (promociones al por mayor): <strong>{datos.resumen.bonificaciones.unidades}</strong> unidades
                regaladas, con un costo de <strong>{formatColones(datos.resumen.bonificaciones.costo)}</strong> (ya incluido en el
                costo de ventas).
              </p>
            )}
            {(datos.resumen.descuentos.monto > 0 || datos.resumen.devoluciones > 0) && (
              <p className="mt-1 text-xs text-abyss-900/55">
                {datos.resumen.descuentos.monto > 0 && (
                  <>
                    Descuentos otorgados: <strong>{formatColones(datos.resumen.descuentos.monto)}</strong> en{" "}
                    {datos.resumen.descuentos.facturas} factura{datos.resumen.descuentos.facturas === 1 ? "" : "s"}
                    {datos.resumen.devoluciones > 0 && " · "}
                  </>
                )}
                {datos.resumen.devoluciones > 0 && (
                  <>
                    Devoluciones (notas de crédito): <strong>−{formatColones(datos.resumen.devoluciones)}</strong>, ya restadas de las ventas.
                  </>
                )}
              </p>
            )}
            {datos.resumen.historicas.facturas > 0 && (
              <p className="mt-1 text-xs text-abyss-900/55">
                Incluye {datos.resumen.historicas.facturas} ventas históricas por {formatColones(datos.resumen.historicas.ventas)}:
                sin costo de ventas conocido, así que no cuentan en la utilidad.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              { l: "Ventas totales", v: formatColones(datos.resumen.ventas), n: `${datos.resumen.facturas} factura${datos.resumen.facturas === 1 ? "" : "s"}` },
              { l: "Al por mayor", v: formatColones(mayoreo?.ventas ?? 0), n: `${mayoreo?.porcentaje ?? 0}% · ${mayoreo?.facturas ?? 0} fact.`, c: COLOR.mayoreo },
              { l: "Al detalle", v: formatColones(detalle?.ventas ?? 0), n: `${detalle?.porcentaje ?? 0}% · ${detalle?.facturas ?? 0} fact.`, c: COLOR.detalle },
              { l: "Utilidad bruta", v: formatColones(datos.resumen.utilidad), n: `margen ${datos.resumen.margen}%` },
            ].map((k) => (
              <div key={k.l} className="rounded-2xl border border-abyss-900/5 bg-white p-5 shadow-sm">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-abyss-900/45">
                  {k.c && <span className="h-2.5 w-2.5 rounded-sm" style={{ background: k.c }} />}
                  {k.l}
                </p>
                <p className="mt-1 font-display text-xl font-bold text-abyss-900 sm:text-2xl">{k.v}</p>
                <p className="text-xs text-abyss-900/45">{k.n}</p>
              </div>
            ))}
          </div>

          {!hayVentas ? (
            <p className="rounded-2xl border border-dashed border-abyss-900/10 px-5 py-14 text-center text-sm text-abyss-900/45">
              No hay ventas en este período.
            </p>
          ) : (
            <>
              <Tarjeta titulo="Mayoreo vs. detalle" subtitulo="Cuánto del total se vendió a distribuidores y cuánto al público">
                <div className="mb-5 flex h-4 overflow-hidden rounded-full bg-mist-100" role="img" aria-label="Proporción de ventas al por mayor y al detalle">
                  <div style={{ width: `${mayoreo?.porcentaje ?? 0}%`, background: COLOR.mayoreo }} />
                  <div style={{ width: `${detalle?.porcentaje ?? 0}%`, background: COLOR.detalle }} />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead className="border-b border-abyss-900/5 text-xs font-semibold uppercase tracking-wide text-abyss-900/45">
                      <tr>
                        <th className="py-2.5 pr-4">Tipo de venta</th>
                        <th className="px-3 py-2.5 text-right">Facturas</th>
                        <th className="px-3 py-2.5 text-right">Unidades</th>
                        <th className="px-3 py-2.5 text-right">Ventas</th>
                        <th className="px-3 py-2.5 text-right">% total</th>
                        <th className="px-3 py-2.5 text-right">Ticket prom.</th>
                        <th className="px-3 py-2.5 text-right">Utilidad</th>
                        <th className="py-2.5 pl-3 text-right">Margen</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-abyss-900/5">
                      {filasTipo.map((t) => (
                        <tr key={t.tipo}>
                          <td className="py-3 pr-4 font-medium text-abyss-900">
                            <span className="mr-2 inline-block h-2.5 w-2.5 rounded-sm align-middle" style={{ background: COLOR[t.tipo] }} />
                            {TIPO_VENTA_LABELS[t.tipo]}
                          </td>
                          <td className="px-3 py-3 text-right text-abyss-900/65">{t.facturas}</td>
                          <td className="px-3 py-3 text-right text-abyss-900/65">{t.unidades}</td>
                          <td className="px-3 py-3 text-right font-semibold text-abyss-900">{formatColones(t.ventas)}</td>
                          <td className="px-3 py-3 text-right text-abyss-900/65">{t.porcentaje}%</td>
                          <td className="px-3 py-3 text-right text-abyss-900/65">{formatColones(t.ticket)}</td>
                          <td className="px-3 py-3 text-right text-abyss-900/65">{formatColones(t.utilidad)}</td>
                          <td className="py-3 pl-3 text-right font-semibold text-abyss-900">{t.margen}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-3 text-xs text-abyss-900/45">
                  Contado {formatColones(datos.porCondicion.find((c) => c.condicion === "contado")?.ventas ?? 0)} · Crédito{" "}
                  {formatColones(datos.porCondicion.find((c) => c.condicion === "credito")?.ventas ?? 0)} · Por cobrar de estas
                  facturas {formatColones(datos.resumen.porCobrar)}
                </p>
              </Tarjeta>

              <Tarjeta titulo={`Ventas por ${agrupar === "dia" ? "día" : agrupar === "semana" ? "semana" : "mes"}`}>
                <div className="mb-3 flex gap-4 text-xs font-semibold text-abyss-900/60">
                  <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: COLOR.mayoreo }} /> Al por mayor</span>
                  <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: COLOR.detalle }} /> Al detalle</span>
                </div>
                <Apilado serie={datos.serie} agrupar={agrupar} />
              </Tarjeta>

              <div className="grid gap-6 lg:grid-cols-2">
                <Tarjeta titulo="Productos vendidos" subtitulo="Por monto vendido, separado por tipo de venta">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[420px] text-left text-sm">
                      <thead className="border-b border-abyss-900/5 text-xs font-semibold uppercase tracking-wide text-abyss-900/45">
                        <tr>
                          <th className="py-2 pr-3">Producto</th>
                          <th className="px-2 py-2 text-right">May.</th>
                          <th className="px-2 py-2 text-right">Det.</th>
                          <th className="py-2 pl-2 text-right">Ventas</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-abyss-900/5">
                        {datos.productos.map((p) => (
                          <tr key={p.producto}>
                            <td className="py-2.5 pr-3 font-medium text-abyss-900">{p.producto}</td>
                            <td className="px-2 py-2.5 text-right text-abyss-900/60" title="Unidades vendidas al por mayor">{p.unidadesMayoreo || "—"}</td>
                            <td className="px-2 py-2.5 text-right text-abyss-900/60" title="Unidades vendidas al detalle">{p.unidadesDetalle || "—"}</td>
                            <td className="py-2.5 pl-2 text-right font-semibold text-abyss-900">{formatColones(p.ventas)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="mt-2 text-[11px] text-abyss-900/40">May. / Det. = unidades vendidas al por mayor / al detalle.</p>
                </Tarjeta>

                <Tarjeta titulo="Clientes" subtitulo="Quién compró más en el período">
                  <div className="divide-y divide-abyss-900/5">
                    {datos.clientes.map((c) => (
                      <div key={`${c.cliente}-${c.tipo}`} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-abyss-900">{c.cliente}</span>
                          <span className="text-xs text-abyss-900/45">{c.facturas} factura{c.facturas === 1 ? "" : "s"}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          <BadgeTipo tipo={c.tipo} />
                          <span className="font-semibold text-abyss-900">{formatColones(c.ventas)}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </Tarjeta>
              </div>

              <div className="overflow-hidden rounded-2xl border border-abyss-900/5 bg-white shadow-sm">
                <div className="border-b border-abyss-900/5 bg-mist-50/60 px-5 py-3">
                  <h2 className="font-display text-sm font-bold text-abyss-900">Detalle de facturas</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead className="border-b border-abyss-900/5 text-xs font-semibold uppercase tracking-wide text-abyss-900/45">
                      <tr>
                        <th className="px-5 py-2.5">N.°</th>
                        <th className="px-5 py-2.5">Fecha</th>
                        <th className="px-5 py-2.5">Cliente</th>
                        <th className="px-5 py-2.5">Tipo</th>
                        <th className="px-5 py-2.5">Condición</th>
                        <th className="px-5 py-2.5 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-abyss-900/5">
                      {datos.facturas.map((f) => (
                        <tr key={f.numero}>
                          <td className="px-5 py-2.5 font-mono text-xs text-abyss-900/60">{numeroFactura(f.numero)}</td>
                          <td className="px-5 py-2.5 text-abyss-900/60">{fechaCorta(f.fecha.slice(0, 10))}</td>
                          <td className="px-5 py-2.5 font-medium text-abyss-900">{f.cliente}</td>
                          <td className="px-5 py-2.5"><BadgeTipo tipo={f.tipo} /></td>
                          <td className="px-5 py-2.5 text-abyss-900/60">{f.condicion === "contado" ? "Contado" : "Crédito"}</td>
                          <td className="px-5 py-2.5 text-right font-semibold text-abyss-900">{formatColones(f.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {datos.facturasTruncadas && (
                  <p className="border-t border-abyss-900/5 px-5 py-3 text-xs text-amber-700">
                    Se muestran las 500 facturas más recientes del período. Acotá las fechas para ver el resto; los totales de arriba sí incluyen todas.
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
