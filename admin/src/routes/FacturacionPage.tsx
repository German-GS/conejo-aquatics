import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Ban, ChevronDown, ChevronLeft, ChevronRight, Download, FileText, HandCoins, Percent, Plus, Printer, Search, Store, Truck } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatColones, formatFecha } from "@/lib/format";
import {
  CONDICION_PAGO_LABELS,
  TIPO_VENTA_LABELS,
  abrirPdfFactura,
  descargarPdfFactura,
  descuentoTotalFactura,
  numeroFactura,
  textoVencimiento,
  type Factura,
} from "@/lib/facturas";
import { RegistrarPagoModal } from "@/components/pagos/RegistrarPagoModal";
import { NuevaFacturaModal } from "@/components/facturacion/NuevaFacturaModal";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { FacturaDetalleDrawer } from "@/components/facturacion/FacturaDetalleDrawer";
import { ComprobanteEnvioModal } from "@/components/facturacion/ComprobanteEnvioModal";

const POR_PAGINA = 25;

type FiltroEstado = "todos" | "por_cobrar" | "vencidas" | "cobradas" | "anuladas";
const FILTROS_ESTADO: [FiltroEstado, string][] = [
  ["todos", "Todos los estados"],
  ["por_cobrar", "Por cobrar"],
  ["vencidas", "Vencidas"],
  ["cobradas", "Cobradas"],
  ["anuladas", "Anuladas"],
];

function coincideEstado(f: Factura, filtro: FiltroEstado): boolean {
  switch (filtro) {
    case "por_cobrar":
      return f.estadoCobro === "por_cobrar";
    case "vencidas":
      return f.estadoCobro === "por_cobrar" && f.vencida;
    case "cobradas":
      return f.estadoCobro === "cobrada";
    case "anuladas":
      return f.estadoCobro === "anulada";
    default:
      return true;
  }
}

// Solo el administrador la ve: hasta qué % de descuento puede dar el personal sin autorización.
function PoliticaDescuentoControl() {
  const [abierto, setAbierto] = useState(false);
  const [valor, setValor] = useState<number | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<{ descuentoMaximoPct: number }>("/facturas/politica")
      .then((p) => setValor(p.descuentoMaximoPct))
      .catch(() => undefined);
  }, []);

  async function guardar() {
    if (valor === null) return;
    setGuardando(true);
    setMensaje(null);
    try {
      const r = await api.patch<{ descuentoMaximoPct: number }>("/facturas/politica", { descuentoMaximoPct: valor });
      setValor(r.descuentoMaximoPct);
      setAbierto(false);
    } catch (err) {
      setMensaje(err instanceof ApiError ? err.message : "No se pudo guardar.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="relative">
      <button
        onClick={() => setAbierto((a) => !a)}
        className="flex items-center gap-2 rounded-xl border border-abyss-900/10 bg-white px-3.5 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100"
      >
        <Percent className="h-4 w-4" />
        Descuento máx.: {valor ?? "…"} %
      </button>
      {abierto && (
        <div className="absolute right-0 z-20 mt-2 w-72 rounded-xl border border-abyss-900/10 bg-white p-4 shadow-xl">
          <p className="text-sm font-semibold text-abyss-900">Descuento sin autorización</p>
          <p className="mt-1 text-xs text-abyss-900/55">
            Hasta qué porcentaje (sobre el precio de lista) pueden dar descuento el vendedor y demás personal. Por encima,
            solo quien tenga el permiso «Dar descuentos sin límite» (siempre el administrador). Todo descuento queda en la bitácora.
          </p>
          <div className="mt-3 flex items-center gap-2">
            <input
              type="number"
              min={0}
              max={100}
              step={0.5}
              value={valor ?? ""}
              onChange={(e) => setValor(Number(e.target.value))}
              className="w-24 rounded-lg border border-abyss-900/10 px-2.5 py-2 text-right text-sm"
            />
            <span className="text-sm text-abyss-900/55">%</span>
            <button
              onClick={guardar}
              disabled={guardando || valor === null}
              className="ml-auto rounded-lg bg-ocean-700 px-3.5 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              Guardar
            </button>
          </div>
          {mensaje && <p className="mt-2 text-xs text-red-600">{mensaje}</p>}
        </div>
      )}
    </div>
  );
}

function estadoVisible(f: Factura): { texto: string; clase: string } {
  if (f.estadoCobro === "anulada") return { texto: "Anulada", clase: "bg-mist-100 text-abyss-900/45" };
  if (f.estadoCobro === "cobrada") return { texto: "Cobrada", clase: "bg-seafoam-50 text-seafoam-600" };
  if (f.vencida) return { texto: "Vencida", clase: "bg-red-50 text-red-600" };
  if (f.pagado > 0) return { texto: "Abono parcial", clase: "bg-ocean-700/10 text-ocean-700" };
  return { texto: "Por cobrar", clase: "bg-amber-50 text-amber-600" };
}

export default function FacturacionPage() {
  const { tienePermiso, session } = useAuth();
  const esAdmin = session?.rol === "administrador";
  const puedeCobrar = tienePermiso("pagos.registrar");
  const puedeAnular = tienePermiso("facturacion.anular");
  const [facturas, setFacturas] = useState<Factura[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // /facturacion?buscar=<texto>: llega con la búsqueda ya puesta (lo usa la búsqueda global).
  const [params] = useSearchParams();
  const [busqueda, setBusqueda] = useState(params.get("buscar") ?? "");
  const [tipoFiltro, setTipoFiltro] = useState<"todas" | "mayoreo" | "detalle">("todas");
  const [estadoFiltro, setEstadoFiltro] = useState<FiltroEstado>("todos");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [pagina, setPagina] = useState(1);
  const [detalleId, setDetalleId] = useState<string | null>(null);
  const [versionDetalle, setVersionDetalle] = useState(0);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [facturaCobrar, setFacturaCobrar] = useState<Factura | null>(null);
  const [facturaAnular, setFacturaAnular] = useState<Factura | null>(null);
  const [facturaEnvio, setFacturaEnvio] = useState<Factura | null>(null);
  const [anulando, setAnulando] = useState(false);
  const [errorAnular, setErrorAnular] = useState<string | null>(null);

  async function cargar() {
    try {
      setFacturas(await api.get<Factura[]>("/facturas"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cargar las facturas.");
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  const facturasFiltradas = useMemo(() => {
    if (!facturas) return null;
    const q = busqueda.trim().toLowerCase();
    return facturas.filter(
      (f) =>
        (tipoFiltro === "todas" || f.tipoVenta === tipoFiltro) &&
        coincideEstado(f, estadoFiltro) &&
        (!desde || f.fechaEmision.slice(0, 10) >= desde) &&
        (!hasta || f.fechaEmision.slice(0, 10) <= hasta) &&
        (!q ||
          f.cliente.nombre.toLowerCase().includes(q) ||
          (f.nombreCliente ?? "").toLowerCase().includes(q) ||
          (f.creadoPor?.nombre ?? "").toLowerCase().includes(q) ||
          numeroFactura(f.numeroConsecutivo).includes(q)),
    );
  }, [facturas, busqueda, tipoFiltro, estadoFiltro, desde, hasta]);

  // Cualquier filtro nuevo vuelve a la primera página.
  useEffect(() => {
    setPagina(1);
  }, [busqueda, tipoFiltro, estadoFiltro, desde, hasta]);

  // Totales de lo filtrado (las anuladas no cuentan como venta).
  const totales = useMemo(() => {
    const vigentes = (facturasFiltradas ?? []).filter((f) => f.estadoCobro !== "anulada");
    return {
      cantidad: vigentes.length,
      neto: vigentes.reduce((s, f) => s + Number(f.total) - Number(f.devuelto), 0),
      descuentos: vigentes.reduce((s, f) => s + descuentoTotalFactura(f), 0),
      saldo: vigentes.reduce((s, f) => s + f.saldo, 0),
    };
  }, [facturasFiltradas]);

  const totalPaginas = Math.max(1, Math.ceil((facturasFiltradas?.length ?? 0) / POR_PAGINA));
  const paginaActual = Math.min(pagina, totalPaginas);
  const visibles = facturasFiltradas?.slice((paginaActual - 1) * POR_PAGINA, paginaActual * POR_PAGINA);

  async function confirmarAnular() {
    if (!facturaAnular) return;
    setAnulando(true);
    setErrorAnular(null);
    try {
      const actualizada = await api.post<Factura>(`/facturas/${facturaAnular.id}/anular`, {});
      setFacturas((prev) => prev?.map((f) => (f.id === actualizada.id ? actualizada : f)) ?? prev);
      setFacturaAnular(null);
      setVersionDetalle((v) => v + 1);
    } catch (err) {
      setErrorAnular(err instanceof ApiError ? err.message : "No se pudo anular la factura.");
    } finally {
      setAnulando(false);
    }
  }

  async function verPdf(factura: Factura) {
    try {
      await abrirPdfFactura(api.getBlob, factura.id);
    } catch {
      setError("No se pudo abrir el PDF.");
    }
  }

  async function bajarPdf(factura: Factura) {
    try {
      await descargarPdfFactura(api.getBlob, factura.id, factura.numeroConsecutivo);
    } catch {
      setError("No se pudo descargar el PDF.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-abyss-900">
            Facturación
          </h1>
          <p className="mt-1 text-sm text-abyss-900/55">
            Facturas de venta con numeración consecutiva, imprimibles y
            exportables en PDF.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {esAdmin && <PoliticaDescuentoControl />}
          <button
            onClick={() => setModalAbierto(true)}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-turquoise-500/20"
          >
            <Plus className="h-4 w-4" />
            Nueva factura de venta
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/30" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por cliente, vendedor o N.° de factura…"
            className="w-full rounded-xl border border-abyss-900/10 bg-mist-50 py-2.5 pl-9 pr-3.5 text-sm outline-none focus:border-turquoise-500 focus:bg-white focus:ring-2 focus:ring-turquoise-500/20"
          />
        </div>
        <div className="relative">
          <select
            value={estadoFiltro}
            onChange={(e) => setEstadoFiltro(e.target.value as FiltroEstado)}
            className="appearance-none rounded-xl border border-abyss-900/10 bg-mist-50 py-2.5 pl-3.5 pr-9 text-sm text-abyss-900 outline-none focus:border-turquoise-500 focus:bg-white focus:ring-2 focus:ring-turquoise-500/20"
          >
            {FILTROS_ESTADO.map(([clave, label]) => (
              <option key={clave} value={clave}>
                {label}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/35" />
        </div>
        <label className="flex items-center gap-2 text-xs font-medium text-abyss-900/55">
          Desde
          <input
            type="date"
            value={desde}
            max={hasta || undefined}
            onChange={(e) => setDesde(e.target.value)}
            className="rounded-xl border border-abyss-900/10 bg-mist-50 px-3 py-2.5 text-sm text-abyss-900 outline-none focus:border-turquoise-500 focus:bg-white focus:ring-2 focus:ring-turquoise-500/20"
          />
        </label>
        <label className="flex items-center gap-2 text-xs font-medium text-abyss-900/55">
          Hasta
          <input
            type="date"
            value={hasta}
            min={desde || undefined}
            onChange={(e) => setHasta(e.target.value)}
            className="rounded-xl border border-abyss-900/10 bg-mist-50 px-3 py-2.5 text-sm text-abyss-900 outline-none focus:border-turquoise-500 focus:bg-white focus:ring-2 focus:ring-turquoise-500/20"
          />
        </label>
        {(desde || hasta || estadoFiltro !== "todos" || busqueda) && (
          <button
            onClick={() => {
              setDesde("");
              setHasta("");
              setEstadoFiltro("todos");
              setBusqueda("");
            }}
            className="text-xs font-semibold text-ocean-700 hover:underline"
          >
            Limpiar filtros
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {([
          ["todas", "Todas"],
          ["mayoreo", "Al por mayor"],
          ["detalle", "Al detalle"],
        ] as const).map(([clave, label]) => (
          <button
            key={clave}
            onClick={() => setTipoFiltro(clave)}
            aria-pressed={tipoFiltro === clave}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
              tipoFiltro === clave
                ? "bg-ocean-700 text-white"
                : "bg-white text-abyss-900/60 ring-1 ring-abyss-900/10 hover:bg-mist-100"
            }`}
          >
            {label}
            {facturas && (
              <span className="ml-2 text-xs opacity-70">
                {clave === "todas" ? facturas.length : facturas.filter((f) => f.tipoVenta === clave).length}
              </span>
            )}
          </button>
        ))}
      </div>

      {error && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>
      )}

      {facturasFiltradas && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              ["Facturas", String(totales.cantidad), "text-abyss-900"],
              ["Ventas netas", formatColones(totales.neto), "text-abyss-900"],
              ["Descuentos dados", formatColones(totales.descuentos), "text-amber-700"],
              ["Por cobrar", formatColones(totales.saldo), totales.saldo > 0 ? "text-amber-700" : "text-seafoam-600"],
            ] as const
          ).map(([titulo, valor, color]) => (
            <div key={titulo} className="rounded-xl border border-abyss-900/5 bg-white px-4 py-3 shadow-sm">
              <p className="text-xs font-medium text-abyss-900/50">{titulo}</p>
              <p className={`font-display text-xl font-bold ${color}`}>{valor}</p>
            </div>
          ))}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-abyss-900/5 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-left text-sm">
            <thead className="border-b border-abyss-900/5 bg-mist-50/60 text-xs font-semibold uppercase tracking-wide text-abyss-900/45">
              <tr>
                <th className="px-5 py-3">N.°</th>
                <th className="px-5 py-3">Cliente</th>
                <th className="px-5 py-3">Creación</th>
                <th className="px-5 py-3">Vendedor</th>
                <th className="px-5 py-3">Condición</th>
                <th className="px-5 py-3">Total</th>
                <th className="px-5 py-3">Saldo</th>
                <th className="px-5 py-3">Estado</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-abyss-900/5">
              {visibles?.map((f) => (
                <tr
                  key={f.id}
                  onClick={() => setDetalleId(f.id)}
                  className="cursor-pointer transition-colors hover:bg-mist-50/60"
                >
                  <td className="px-5 py-3.5 font-mono text-xs text-abyss-900/60">
                    {numeroFactura(f.numeroConsecutivo)}
                  </td>
                  <td className="px-5 py-3.5">
                    <p className="flex flex-wrap items-center gap-1.5 font-medium text-abyss-900">
                      {f.cliente.tipoCliente === "anonimo" ? (
                        <>
                          <Store className="h-3.5 w-3.5 text-amber-600" />
                          {f.nombreCliente ?? "Mostrador"}
                        </>
                      ) : (
                        f.cliente.nombre
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          f.tipoVenta === "mayoreo"
                            ? "bg-ocean-700/10 text-ocean-700"
                            : "bg-turquoise-50 text-turquoise-600"
                        }`}
                      >
                        {TIPO_VENTA_LABELS[f.tipoVenta]}
                      </span>
                      {descuentoTotalFactura(f) > 0 && (
                        <span
                          title={`Descuento de ${formatColones(descuentoTotalFactura(f))}${f.motivoDescuento ? ` — ${f.motivoDescuento}` : ""}`}
                          className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700"
                        >
                          Desc.
                        </span>
                      )}
                      {Number(f.devuelto) > 0 && (
                        <span
                          title={`Notas de crédito por ${formatColones(Number(f.devuelto))}`}
                          className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-600"
                        >
                          Devolución
                        </span>
                      )}
                      {f.historica && (
                        <span
                          title="Venta pasada importada: asentada en el mayor con su fecha, sin mover inventario"
                          className="rounded-full bg-mist-100 px-2 py-0.5 text-[10px] font-semibold text-abyss-900/55"
                        >
                          Histórica
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-abyss-900/45">{f.cliente.email ?? f.cliente.telefono ?? ""}</p>
                  </td>
                  <td className="px-5 py-3.5 text-abyss-900/60">
                    {formatFecha(f.fechaEmision)}
                  </td>
                  <td className="px-5 py-3.5 text-abyss-900/60">{f.creadoPor?.nombre ?? "—"}</td>
                  <td className="px-5 py-3.5">
                    <p className="text-abyss-900/70">{CONDICION_PAGO_LABELS[f.condicionPago]}</p>
                    {f.condicionPago === "credito" && f.fechaVencimiento && (
                      <p className="text-xs text-abyss-900/45">
                        {f.diasCredito} días · vence {formatFecha(f.fechaVencimiento)}
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-3.5 font-semibold text-abyss-900">
                    {formatColones(Number(f.total))}
                    {Number(f.devuelto) > 0 && (
                      <p className="text-[11px] font-normal text-abyss-900/45">
                        neto {formatColones(Number(f.total) - Number(f.devuelto))}
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-3.5 font-semibold text-abyss-900">
                    {f.estadoCobro === "anulada" ? "—" : formatColones(f.saldo)}
                  </td>
                  <td className="px-5 py-3.5">
                    <span
                      className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${estadoVisible(f).clase}`}
                    >
                      {estadoVisible(f).texto}
                    </span>
                    {f.saldo > 0 && f.diasParaVencer !== null && (
                      <p className={`mt-1 text-[11px] ${f.vencida ? "text-red-600" : "text-abyss-900/40"}`}>
                        {textoVencimiento(f.diasParaVencer)}
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                      {puedeCobrar && f.saldo > 0 && (
                        <button
                          onClick={() => setFacturaCobrar(f)}
                          title="Registrar pago"
                          className="rounded-lg p-1.5 text-abyss-900/40 hover:bg-seafoam-50 hover:text-seafoam-600"
                        >
                          <HandCoins className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        onClick={() => verPdf(f)}
                        title="Ver / imprimir"
                        className="rounded-lg p-1.5 text-abyss-900/40 hover:bg-mist-100 hover:text-ocean-700"
                      >
                        <Printer className="h-4 w-4" />
                      </button>
                      {f.estadoCobro !== "anulada" && (
                        <button
                          onClick={() => setFacturaEnvio(f)}
                          title="Comprobante de envío (para que el cliente confirme y firme)"
                          className="rounded-lg p-1.5 text-abyss-900/40 hover:bg-mist-100 hover:text-ocean-700"
                        >
                          <Truck className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        onClick={() => bajarPdf(f)}
                        title="Descargar PDF"
                        className="rounded-lg p-1.5 text-abyss-900/40 hover:bg-mist-100 hover:text-ocean-700"
                      >
                        <Download className="h-4 w-4" />
                      </button>
                      {puedeAnular && (
                      <button
                        onClick={() => setFacturaAnular(f)}
                        disabled={f.estadoCobro === "anulada" || Number(f.devuelto) > 0}
                        title={
                          f.estadoCobro === "anulada"
                            ? "Factura anulada"
                            : Number(f.devuelto) > 0
                              ? "Tiene notas de crédito: ya no se puede anular"
                              : "Anular factura"
                        }
                        className="rounded-lg p-1.5 text-abyss-900/40 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-abyss-900/40"
                      >
                        <Ban className="h-4 w-4" />
                      </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {facturasFiltradas && facturasFiltradas.length > POR_PAGINA && (
          <div className="flex items-center justify-between border-t border-abyss-900/5 px-5 py-3 text-sm text-abyss-900/55">
            <span>
              {(paginaActual - 1) * POR_PAGINA + 1}–{Math.min(paginaActual * POR_PAGINA, facturasFiltradas.length)} de{" "}
              {facturasFiltradas.length}
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setPagina(paginaActual - 1)}
                disabled={paginaActual === 1}
                className="rounded-lg p-1.5 hover:bg-mist-100 disabled:opacity-30"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-2 text-xs font-medium">
                Página {paginaActual} de {totalPaginas}
              </span>
              <button
                onClick={() => setPagina(paginaActual + 1)}
                disabled={paginaActual === totalPaginas}
                className="rounded-lg p-1.5 hover:bg-mist-100 disabled:opacity-30"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {!facturasFiltradas && (
          <p className="px-5 py-10 text-center text-sm text-abyss-900/40">Cargando…</p>
        )}

        {facturasFiltradas?.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-5 py-16 text-center">
            <FileText className="h-8 w-8 text-abyss-900/20" />
            <p className="text-sm text-abyss-900/45">
              {busqueda || desde || hasta || estadoFiltro !== "todos" || tipoFiltro !== "todas"
                ? "Ninguna factura coincide con esos filtros."
                : 'Todavía no hay facturas — creá la primera con "Nueva factura de venta".'}
            </p>
          </div>
        )}
      </div>

      {facturaEnvio && (
        <ComprobanteEnvioModal
          facturaId={facturaEnvio.id}
          numero={numeroFactura(facturaEnvio.numeroConsecutivo)}
          onClose={() => setFacturaEnvio(null)}
        />
      )}

      {detalleId && (
        <FacturaDetalleDrawer
          facturaId={detalleId}
          version={versionDetalle}
          onClose={() => setDetalleId(null)}
          onCobrar={setFacturaCobrar}
          onAnular={setFacturaAnular}
          onCambio={cargar}
        />
      )}

      {facturaCobrar && (
        <RegistrarPagoModal
          factura={facturaCobrar}
          onClose={() => setFacturaCobrar(null)}
          onSaved={() => {
            setFacturaCobrar(null);
            cargar();
            setVersionDetalle((v) => v + 1);
          }}
        />
      )}

      {facturaAnular && (
        <ConfirmDialog
          title={`¿Anular la factura ${numeroFactura(facturaAnular.numeroConsecutivo)}?`}
          message={
            facturaAnular.historica
              ? "Es una venta histórica: se reversan sus asientos y queda como anulada; no hay inventario que devolver."
              : "Se reversan sus asientos contables (y los cobros registrados, si los hay) y la mercancía vuelve al inventario. La factura queda en el historial como anulada y no se puede deshacer."
          }
          confirmLabel="Anular factura"
          loading={anulando}
          error={errorAnular}
          onConfirm={confirmarAnular}
          onCancel={() => {
            setFacturaAnular(null);
            setErrorAnular(null);
          }}
        />
      )}

      {modalAbierto && (
        <NuevaFacturaModal
          onClose={() => setModalAbierto(false)}
          onCreated={(nueva) => {
            setModalAbierto(false);
            cargar();
            // Se abre el detalle de la factura recién emitida para imprimirla.
            setDetalleId(nueva.id);
          }}
        />
      )}
    </div>
  );
}
