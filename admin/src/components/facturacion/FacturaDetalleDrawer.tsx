import { useEffect, useState } from "react";
import { Ban, Download, FileMinus2, HandCoins, Loader2, Printer, X } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatColones, formatFecha } from "@/lib/format";
import {
  CONDICION_PAGO_LABELS,
  METODO_PAGO_LABELS,
  TIPO_VENTA_LABELS,
  abrirPdfFactura,
  abrirPdfNotaCredito,
  descargarPdfFactura,
  descuentoTotalFactura,
  numeroFactura,
  textoVencimiento,
  type Factura,
} from "@/lib/facturas";
import { NotaCreditoModal } from "@/components/facturacion/NotaCreditoModal";
import { ComprobanteBoton } from "@/components/pagos/ComprobanteBoton";

export function FacturaDetalleDrawer({
  facturaId,
  version,
  onClose,
  onCobrar,
  onAnular,
  onCambio,
}: {
  facturaId: string;
  // Cambia cuando la página hizo algo sobre la factura (cobro, anulación) para recargar.
  version: number;
  onClose: () => void;
  onCobrar: (f: Factura) => void;
  onAnular: (f: Factura) => void;
  // Avisa que la factura cambió (nota de crédito emitida) para refrescar la lista.
  onCambio: () => void;
}) {
  const { tienePermiso } = useAuth();
  const [factura, setFactura] = useState<Factura | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notaAbierta, setNotaAbierta] = useState(false);

  useEffect(() => {
    let vigente = true;
    setError(null);
    api
      .get<Factura>(`/facturas/${facturaId}`)
      .then((f) => vigente && setFactura(f))
      .catch((err) => vigente && setError(err instanceof ApiError ? err.message : "No se pudo cargar la factura."));
    return () => {
      vigente = false;
    };
  }, [facturaId, version]);

  async function pdf(fn: () => Promise<void>) {
    try {
      await fn();
    } catch {
      setError("No se pudo abrir el PDF.");
    }
  }

  const puedeAdjuntar = tienePermiso("facturacion.gestionar") || tienePermiso("pagos.registrar");
  const recargar = () => api.get<Factura>(`/facturas/${facturaId}`).then(setFactura).catch(() => undefined);
  const f = factura;
  const anulada = f?.estadoCobro === "anulada";
  const quedanUnidades = f?.lineas.some((l) => !l.esAjuste && l.cantidad > l.cantidadDevuelta) ?? false;
  const puedeNota = !!f && !anulada && !f.historica && quedanUnidades && tienePermiso("pagos.registrar");
  const devuelto = Number(f?.devuelto ?? 0);
  const descuento = f ? descuentoTotalFactura(f) : 0;
  const sumaLineas = f ? f.lineas.reduce((s, l) => s + Number(l.subtotal), 0) : 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-abyss-950/40" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-abyss-900/5 px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-display text-lg font-bold text-abyss-900">
              Factura {f ? numeroFactura(f.numeroConsecutivo) : "…"}
            </h2>
            {f && (
              <p className="mt-0.5 text-xs text-abyss-900/50">
                {formatFecha(f.fechaEmision)} · {TIPO_VENTA_LABELS[f.tipoVenta]} · {CONDICION_PAGO_LABELS[f.condicionPago]}
                {f.historica && " · venta histórica"}
              </p>
            )}
          </div>
          <button onClick={onClose} className="rounded-full p-1.5 text-abyss-900/40 hover:bg-mist-100">
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {error && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>}
          {!f && !error && (
            <div className="flex justify-center py-16 text-abyss-900/30">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          )}

          {f && (
            <>
              <div className="rounded-xl border border-abyss-900/5 bg-mist-50/60 p-4 text-sm">
                <p className="font-semibold text-abyss-900">
                  {f.nombreCliente ? `${f.nombreCliente} ` : ""}
                  <span className={f.nombreCliente ? "font-normal text-abyss-900/55" : ""}>
                    {f.cliente.tipoCliente === "anonimo" ? "(mostrador)" : f.nombreCliente ? `(${f.cliente.nombre})` : f.cliente.nombre}
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-abyss-900/50">
                  {[f.cliente.telefono, f.cliente.email, f.cliente.ubicacion].filter(Boolean).join(" · ") || "Sin datos de contacto"}
                </p>
                {f.creadoPor && <p className="mt-2 text-xs text-abyss-900/45">Vendedor: {f.creadoPor.nombre}</p>}
                <p className="mt-1 text-xs text-abyss-900/45">Sale desde: {f.ubicacion?.nombre ?? "Local Conejo Aquatics"}</p>
                {f.condicionPago === "credito" && f.fechaVencimiento && (
                  <p className="mt-1 text-xs text-abyss-900/55">
                    Crédito a {f.diasCredito} días · vence {formatFecha(f.fechaVencimiento)}
                    {f.saldo > 0 && f.diasParaVencer !== null && (
                      <span className={f.vencida ? " font-semibold text-red-600" : ""}> ({textoVencimiento(f.diasParaVencer)})</span>
                    )}
                  </p>
                )}
              </div>

              <div className="overflow-hidden rounded-xl border border-abyss-900/5">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-abyss-900/5 bg-mist-50/60 text-xs font-semibold uppercase tracking-wide text-abyss-900/45">
                    <tr>
                      <th className="px-3.5 py-2">Producto</th>
                      <th className="px-3.5 py-2 text-center">Cant.</th>
                      <th className="px-3.5 py-2 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-abyss-900/5">
                    {f.lineas.map((l) => (
                      <tr key={l.id}>
                        <td className="px-3.5 py-2.5">
                          <span className="font-medium text-abyss-900">{l.descripcion}</span>
                          <span className="block text-xs text-abyss-900/45">
                            {l.esBonificacion ? "Bonificación (gratis)" : `${formatColones(Number(l.precioUnitario))} c/u`}
                            {Number(l.descuento) > 0 && <span className="text-amber-700"> · descuento −{formatColones(Number(l.descuento))}</span>}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 text-center text-abyss-900/70">
                          {l.cantidad}
                          {l.cantidadDevuelta > 0 && (
                            <span className="block text-[11px] text-amber-700">−{l.cantidadDevuelta} devueltas</span>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-semibold text-abyss-900">{formatColones(Number(l.subtotal))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="space-y-1 border-t border-abyss-900/5 bg-mist-50/60 px-3.5 py-3 text-sm">
                  {(Number(f.descuento) > 0 || devuelto > 0) && (
                    <div className="flex justify-between text-abyss-900/60">
                      <span>Subtotal</span>
                      <span>{formatColones(sumaLineas)}</span>
                    </div>
                  )}
                  {Number(f.descuento) > 0 && (
                    <div className="flex justify-between text-amber-700">
                      <span>Descuento sobre el total</span>
                      <span>−{formatColones(Number(f.descuento))}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-semibold text-abyss-900">
                    <span>Total</span>
                    <span>{formatColones(Number(f.total))}</span>
                  </div>
                  {devuelto > 0 && (
                    <>
                      <div className="flex justify-between text-amber-700">
                        <span>Notas de crédito</span>
                        <span>−{formatColones(devuelto)}</span>
                      </div>
                      <div className="flex justify-between font-semibold text-ocean-700">
                        <span>Total neto</span>
                        <span>{formatColones(Number(f.total) - devuelto)}</span>
                      </div>
                    </>
                  )}
                  {descuento > 0 && (
                    <p className="pt-1 text-xs text-abyss-900/50">
                      Descuentos otorgados: {formatColones(descuento)}
                      {f.motivoDescuento && <> · motivo: {f.motivoDescuento}</>}
                    </p>
                  )}
                </div>
              </div>

              {f.nota && (
                <p className="rounded-xl bg-mist-50/60 px-4 py-3 text-sm text-abyss-900/70">
                  <span className="font-semibold text-abyss-900/80">Observaciones: </span>
                  {f.nota}
                </p>
              )}

              {f.pagos && f.pagos.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-abyss-900">Pagos</h3>
                  <ul className="divide-y divide-abyss-900/5 rounded-xl border border-abyss-900/5 text-sm">
                    {f.pagos.map((p) => {
                      const monto = Number(p.monto);
                      return (
                        <li key={p.id} className={`flex items-center justify-between gap-3 px-3.5 py-2.5 ${p.anulado ? "opacity-45 line-through" : ""}`}>
                          <span className="min-w-0">
                            <span className="font-medium text-abyss-900">
                              {monto < 0 ? "Reembolso" : "Pago"} · {METODO_PAGO_LABELS[p.metodo]}
                            </span>
                            <span className="block text-xs text-abyss-900/45">
                              {formatFecha(p.fecha)}
                              {p.referencia && ` · ${p.referencia}`}
                              {p.recibido && Number(p.recibido) > monto && ` · recibido ${formatColones(Number(p.recibido))}, vuelto ${formatColones(Number(p.recibido) - monto)}`}
                            </span>
                            {monto > 0 && !p.anulado && (p.metodo !== "efectivo" || p.comprobanteTipo) && (
                              <span className="mt-1 block no-underline">
                                <ComprobanteBoton
                                  pagoId={p.id}
                                  tipo={p.comprobanteTipo}
                                  puedeEditar={puedeAdjuntar}
                                  onCambio={recargar}
                                />
                              </span>
                            )}
                          </span>
                          <span className={`font-semibold ${monto < 0 ? "text-amber-700" : "text-seafoam-600"}`}>
                            {monto < 0 ? "−" : ""}
                            {formatColones(Math.abs(monto))}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {f.notasCredito && f.notasCredito.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-abyss-900">Notas de crédito</h3>
                  <ul className="divide-y divide-abyss-900/5 rounded-xl border border-abyss-900/5 text-sm">
                    {f.notasCredito.map((n) => (
                      <li key={n.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                        <span>
                          <span className="font-medium text-abyss-900">N.° {numeroFactura(n.numeroConsecutivo)}</span>
                          <span className="block text-xs text-abyss-900/45">
                            {formatFecha(n.fecha)} · {n.motivo}
                          </span>
                        </span>
                        <span className="flex items-center gap-2">
                          <span className="font-semibold text-amber-700">−{formatColones(Number(n.total))}</span>
                          <button
                            onClick={() => pdf(() => abrirPdfNotaCredito(api.getBlob, n.id))}
                            title="Ver / imprimir nota de crédito"
                            className="rounded-lg p-1.5 text-abyss-900/40 hover:bg-mist-100 hover:text-ocean-700"
                          >
                            <Printer className="h-4 w-4" />
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {!anulada && (
                <div className="flex items-center justify-between rounded-xl bg-white px-1 text-sm">
                  <span className="text-abyss-900/55">Saldo pendiente</span>
                  <span className={`font-display text-lg font-bold ${f.saldo > 0 ? "text-amber-700" : "text-seafoam-600"}`}>
                    {formatColones(f.saldo)}
                  </span>
                </div>
              )}
            </>
          )}
        </div>

        {f && (
          <div className="flex flex-wrap items-center gap-2 border-t border-abyss-900/5 px-5 py-4 sm:px-6">
            <button
              onClick={() => pdf(() => abrirPdfFactura(api.getBlob, f.id))}
              className="flex items-center gap-1.5 rounded-xl border border-abyss-900/10 px-3.5 py-2 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100"
            >
              <Printer className="h-4 w-4" /> Imprimir
            </button>
            <button
              onClick={() => pdf(() => descargarPdfFactura(api.getBlob, f.id, f.numeroConsecutivo))}
              className="flex items-center gap-1.5 rounded-xl border border-abyss-900/10 px-3.5 py-2 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100"
            >
              <Download className="h-4 w-4" /> PDF
            </button>
            {tienePermiso("pagos.registrar") && f.saldo > 0 && (
              <button
                onClick={() => onCobrar(f)}
                className="flex items-center gap-1.5 rounded-xl bg-seafoam-50 px-3.5 py-2 text-sm font-semibold text-seafoam-600 hover:bg-seafoam-100"
              >
                <HandCoins className="h-4 w-4" /> Cobrar
              </button>
            )}
            {puedeNota && (
              <button
                onClick={() => setNotaAbierta(true)}
                className="flex items-center gap-1.5 rounded-xl bg-amber-50 px-3.5 py-2 text-sm font-semibold text-amber-700 hover:bg-amber-100"
              >
                <FileMinus2 className="h-4 w-4" /> Nota de crédito
              </button>
            )}
            {!anulada && tienePermiso("facturacion.anular") && (
              <button
                onClick={() => onAnular(f)}
                disabled={devuelto > 0}
                title={devuelto > 0 ? "Tiene notas de crédito: ya no se puede anular" : "Anular factura"}
                className="ml-auto flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent"
              >
                <Ban className="h-4 w-4" /> Anular
              </button>
            )}
          </div>
        )}
      </div>

      {notaAbierta && f && (
        <NotaCreditoModal
          factura={f}
          onClose={() => setNotaAbierta(false)}
          onCreated={() => {
            setNotaAbierta(false);
            onCambio();
            api.get<Factura>(`/facturas/${facturaId}`).then(setFactura).catch(() => undefined);
          }}
        />
      )}
    </div>
  );
}
