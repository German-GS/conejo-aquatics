import { useEffect, useState } from "react";
import { Ban, HandCoins, Loader2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { formatColones, formatFecha } from "@/lib/format";
import {
  CONDICION_PAGO_LABELS,
  METODO_PAGO_LABELS,
  numeroFactura,
  textoVencimiento,
  type Factura,
} from "@/lib/facturas";
import type { Pago } from "@/lib/pagos";
import { RegistrarPagoModal } from "@/components/pagos/RegistrarPagoModal";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ComprobanteBoton } from "@/components/pagos/ComprobanteBoton";

export default function PagosPage() {
  const [pendientes, setPendientes] = useState<Factura[] | null>(null);
  const [pagos, setPagos] = useState<Pago[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [facturaPago, setFacturaPago] = useState<Factura | null>(null);
  const [pagoAnular, setPagoAnular] = useState<Pago | null>(null);
  const [anulando, setAnulando] = useState(false);
  const [errorAnular, setErrorAnular] = useState<string | null>(null);

  async function cargar() {
    try {
      const [p, h] = await Promise.all([
        api.get<Factura[]>("/pagos/por-cobrar"),
        api.get<Pago[]>("/pagos"),
      ]);
      setPendientes(p);
      setPagos(h);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudieron cargar los cobros.");
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  async function confirmarAnular() {
    if (!pagoAnular) return;
    setAnulando(true);
    setErrorAnular(null);
    try {
      await api.post(`/pagos/${pagoAnular.id}/anular`, {});
      setPagoAnular(null);
      cargar();
    } catch (err) {
      setErrorAnular(err instanceof ApiError ? err.message : "No se pudo anular el pago.");
    } finally {
      setAnulando(false);
    }
  }

  const totalPendiente = pendientes?.reduce((s, f) => s + f.saldo, 0) ?? 0;
  const totalVencido = pendientes?.filter((f) => f.vencida).reduce((s, f) => s + f.saldo, 0) ?? 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-abyss-900">Registrar pagos</h1>
        <p className="mt-1 text-sm text-abyss-900/55">
          Cobros de las facturas a crédito. Al registrar un pago, el monto pasa de cuentas por
          cobrar (1200) a caja y bancos (1100).
        </p>
      </div>

      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-abyss-900/5 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-abyss-900/45">
            Por cobrar
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-abyss-900">
            {pendientes ? formatColones(totalPendiente) : "—"}
          </p>
          <p className="text-xs text-abyss-900/45">
            {pendientes ? `${pendientes.length} factura${pendientes.length === 1 ? "" : "s"} con saldo` : ""}
          </p>
        </div>
        <div className="rounded-2xl border border-abyss-900/5 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-abyss-900/45">
            Vencido
          </p>
          <p
            className={`mt-1 font-display text-2xl font-bold ${
              totalVencido > 0 ? "text-red-600" : "text-abyss-900"
            }`}
          >
            {pendientes ? formatColones(totalVencido) : "—"}
          </p>
          <p className="text-xs text-abyss-900/45">Facturas con el plazo ya pasado</p>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-abyss-900/5 bg-white shadow-sm">
        <div className="border-b border-abyss-900/5 bg-mist-50/60 px-5 py-3">
          <h2 className="font-display text-sm font-bold text-abyss-900">Facturas pendientes de cobro</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-abyss-900/5 text-xs font-semibold uppercase tracking-wide text-abyss-900/45">
              <tr>
                <th className="px-5 py-3">N.°</th>
                <th className="px-5 py-3">Cliente</th>
                <th className="px-5 py-3">Vencimiento</th>
                <th className="px-5 py-3 text-right">Total</th>
                <th className="px-5 py-3 text-right">Saldo</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-abyss-900/5">
              {pendientes?.map((f) => (
                <tr key={f.id} className="hover:bg-mist-50/60">
                  <td className="px-5 py-3.5 font-mono text-xs text-abyss-900/60">
                    {numeroFactura(f.numeroConsecutivo)}
                  </td>
                  <td className="px-5 py-3.5 font-medium text-abyss-900">{f.cliente.nombre}</td>
                  <td className="px-5 py-3.5">
                    <p className="text-abyss-900/70">
                      {f.fechaVencimiento ? formatFecha(f.fechaVencimiento) : "—"}
                    </p>
                    <p
                      className={`text-xs font-medium ${
                        f.vencida
                          ? "text-red-600"
                          : f.diasParaVencer !== null && f.diasParaVencer <= 7
                            ? "text-amber-600"
                            : "text-abyss-900/40"
                      }`}
                    >
                      {textoVencimiento(f.diasParaVencer)}
                      {f.diasCredito ? ` · crédito a ${f.diasCredito} días` : ""}
                    </p>
                  </td>
                  <td className="px-5 py-3.5 text-right text-abyss-900/60">
                    {formatColones(Number(f.total))}
                  </td>
                  <td className="px-5 py-3.5 text-right font-semibold text-abyss-900">
                    {formatColones(f.saldo)}
                    {f.pagado > 0 && (
                      <p className="text-[11px] font-normal text-abyss-900/40">
                        abonado {formatColones(f.pagado)}
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      onClick={() => setFacturaPago(f)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-ocean-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-ocean-600"
                    >
                      <HandCoins className="h-3.5 w-3.5" />
                      Registrar pago
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!pendientes && (
          <p className="flex items-center justify-center gap-2 px-5 py-10 text-sm text-abyss-900/40">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
          </p>
        )}
        {pendientes?.length === 0 && (
          <p className="px-5 py-12 text-center text-sm text-abyss-900/45">
            No hay facturas pendientes de cobro. Todo está al día. 🎉
          </p>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-abyss-900/5 bg-white shadow-sm">
        <div className="border-b border-abyss-900/5 bg-mist-50/60 px-5 py-3">
          <h2 className="font-display text-sm font-bold text-abyss-900">Pagos recientes</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-abyss-900/5 text-xs font-semibold uppercase tracking-wide text-abyss-900/45">
              <tr>
                <th className="px-5 py-3">Fecha</th>
                <th className="px-5 py-3">Factura</th>
                <th className="px-5 py-3">Cliente</th>
                <th className="px-5 py-3">Método</th>
                <th className="px-5 py-3 text-right">Monto</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-abyss-900/5">
              {pagos?.map((p) => (
                <tr key={p.id} className={p.anulado ? "opacity-50" : "hover:bg-mist-50/60"}>
                  <td className="px-5 py-3.5 text-abyss-900/60">{formatFecha(p.fecha)}</td>
                  <td className="px-5 py-3.5 font-mono text-xs text-abyss-900/60">
                    {numeroFactura(p.factura.numeroConsecutivo)}
                  </td>
                  <td className="px-5 py-3.5 text-abyss-900">{p.factura.cliente.nombre}</td>
                  <td className="px-5 py-3.5 text-abyss-900/60">
                    {METODO_PAGO_LABELS[p.metodo]}
                    {p.referencia && (
                      <span className="text-xs text-abyss-900/40"> · {p.referencia}</span>
                    )}
                    {Number(p.monto) > 0 && !p.anulado && (p.metodo !== "efectivo" || p.comprobanteTipo) && (
                      <div className="mt-1">
                        <ComprobanteBoton pagoId={p.id} tipo={p.comprobanteTipo} puedeEditar onCambio={cargar} />
                      </div>
                    )}
                  </td>
                  <td
                    className={`px-5 py-3.5 text-right font-semibold ${
                      p.anulado ? "text-abyss-900/50 line-through" : "text-abyss-900"
                    }`}
                  >
                    {Number(p.monto) < 0 ? `−${formatColones(-Number(p.monto))}` : formatColones(Number(p.monto))}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    {Number(p.monto) < 0 ? (
                      <span
                        title="Dinero devuelto al cliente por una nota de crédito: no se anula"
                        className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700"
                      >
                        Reembolso
                      </span>
                    ) : p.anulado ? (
                      <span className="rounded-full bg-mist-100 px-2.5 py-1 text-xs font-semibold text-abyss-900/45">
                        Anulado
                      </span>
                    ) : (
                      <button
                        onClick={() => setPagoAnular(p)}
                        title="Anular pago"
                        className="rounded-lg p-1.5 text-abyss-900/40 hover:bg-red-50 hover:text-red-600"
                      >
                        <Ban className="h-4 w-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pagos?.length === 0 && (
          <p className="px-5 py-10 text-center text-sm text-abyss-900/45">
            Todavía no se ha registrado ningún pago.
          </p>
        )}
      </div>

      <p className="text-xs text-abyss-900/40">
        Las facturas de contado se cobran al emitirlas ({CONDICION_PAGO_LABELS.contado}) y
        aparecen acá en pagos recientes.
      </p>

      {facturaPago && (
        <RegistrarPagoModal
          factura={facturaPago}
          onClose={() => setFacturaPago(null)}
          onSaved={() => {
            setFacturaPago(null);
            cargar();
          }}
        />
      )}

      {pagoAnular && (
        <ConfirmDialog
          title="¿Anular este pago?"
          message={`Se reversa el asiento de ${formatColones(Number(pagoAnular.monto))} (la factura ${numeroFactura(pagoAnular.factura.numeroConsecutivo)} vuelve a tener ese saldo pendiente). El pago queda en el historial como anulado.`}
          confirmLabel="Anular pago"
          loading={anulando}
          error={errorAnular}
          onConfirm={confirmarAnular}
          onCancel={() => {
            setPagoAnular(null);
            setErrorAnular(null);
          }}
        />
      )}
    </div>
  );
}
