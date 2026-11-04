import { useMemo, useState } from "react";
import { ChevronDown, Loader2, X } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { formatColones, redondear } from "@/lib/format";
import {
  METODOS_PAGO,
  METODO_PAGO_LABELS,
  numeroFactura,
  type Factura,
  type MetodoPago,
  type NotaCredito,
} from "@/lib/facturas";
import { inputBase } from "@/lib/estilos";

// Devolución parcial o total de una factura: regresa la mercancía al inventario,
// reversa la venta (y el costo) por lo devuelto y, si ya se había pagado, devuelve el dinero.
export function NotaCreditoModal({
  factura,
  onClose,
  onCreated,
}: {
  factura: Factura;
  onClose: () => void;
  onCreated: (nota: NotaCredito) => void;
}) {
  const [cantidades, setCantidades] = useState<Record<string, number>>({});
  const [motivo, setMotivo] = useState("");
  const [metodo, setMetodo] = useState<MetodoPago>("efectivo");
  const [referencia, setReferencia] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const lineas = factura.lineas.filter((l) => !l.esAjuste);
  const sumaLineas = lineas.reduce((s, l) => s + Number(l.subtotal), 0);
  // El descuento sobre el total se reparte entre las líneas en proporción a su monto.
  const proporcion = sumaLineas > 0 ? Number(factura.total) / sumaLineas : 1;

  const calculo = useMemo(() => {
    let total = 0;
    for (const l of lineas) {
      const q = cantidades[l.id] ?? 0;
      if (q > 0) total += (Number(l.subtotal) * proporcion * q) / l.cantidad;
    }
    total = redondear(total);
    const nuevoTotal = Number(factura.total) - Number(factura.devuelto) - total;
    const reembolso = Math.max(0, redondear(factura.pagado - nuevoTotal));
    return { total, reembolso };
  }, [cantidades, lineas, proporcion, factura]);

  const hayAlgo = Object.values(cantidades).some((q) => q > 0);

  async function emitir() {
    if (!hayAlgo) return setError("Elegí al menos un producto a devolver.");
    if (motivo.trim().length < 5) return setError("Explicá el motivo de la devolución (al menos 5 caracteres).");
    setError(null);
    setGuardando(true);
    try {
      const nota = await api.post<NotaCredito>("/notas-credito", {
        facturaId: factura.id,
        motivo: motivo.trim(),
        lineas: lineas
          .filter((l) => (cantidades[l.id] ?? 0) > 0)
          .map((l) => ({ facturaLineaId: l.id, cantidad: cantidades[l.id] })),
        ...(calculo.reembolso > 0 && {
          reembolso: { metodo, ...(referencia.trim() && { referencia: referencia.trim() }) },
        }),
      });
      onCreated(nota);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo emitir la nota de crédito.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-abyss-950/40 px-3 sm:px-4">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-abyss-900/5 px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-display text-lg font-bold text-abyss-900">Nota de crédito</h2>
            <p className="text-xs text-abyss-900/50">
              Devolución sobre la factura {numeroFactura(factura.numeroConsecutivo)} · {factura.cliente.nombre}
            </p>
          </div>
          <button onClick={onClose} className="rounded-full p-1.5 text-abyss-900/40 hover:bg-mist-100">
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {error && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>}

          <div className="overflow-hidden rounded-xl border border-abyss-900/5">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-abyss-900/5 bg-mist-50/60 text-xs font-semibold uppercase tracking-wide text-abyss-900/45">
                <tr>
                  <th className="px-3.5 py-2">Producto</th>
                  <th className="px-3.5 py-2 text-center">Vendidas</th>
                  <th className="px-3.5 py-2 text-center">Devolver</th>
                  <th className="px-3.5 py-2 text-right">Monto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-abyss-900/5">
                {lineas.map((l) => {
                  const disponible = l.cantidad - l.cantidadDevuelta;
                  const q = cantidades[l.id] ?? 0;
                  return (
                    <tr key={l.id} className={disponible === 0 ? "opacity-50" : ""}>
                      <td className="px-3.5 py-2.5 font-medium text-abyss-900">{l.descripcion}</td>
                      <td className="px-3.5 py-2.5 text-center text-abyss-900/60">
                        {l.cantidad}
                        {l.cantidadDevuelta > 0 && (
                          <span className="block text-[11px] text-amber-700">{l.cantidadDevuelta} ya devueltas</span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5">
                        {disponible === 0 ? (
                          <span className="block text-center text-xs text-abyss-900/40">Devuelto</span>
                        ) : (
                          <div className="flex items-center justify-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              max={disponible}
                              value={q || ""}
                              placeholder="0"
                              onChange={(e) =>
                                setCantidades((prev) => ({
                                  ...prev,
                                  [l.id]: Math.min(disponible, Math.max(0, Math.floor(Number(e.target.value)))),
                                }))
                              }
                              className="w-16 rounded-lg border border-abyss-900/10 px-2 py-1.5 text-center text-sm"
                            />
                            <button
                              type="button"
                              onClick={() => setCantidades((prev) => ({ ...prev, [l.id]: disponible }))}
                              className="text-[11px] font-semibold text-ocean-700 hover:underline"
                            >
                              todo
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-semibold text-abyss-900">
                        {q > 0 ? formatColones((Number(l.subtotal) * proporcion * q) / l.cantidad) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Motivo de la devolución</label>
            <input
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              maxLength={200}
              placeholder="Ej.: pez llegó enfermo, producto equivocado…"
              className={`${inputBase} w-full`}
            />
          </div>

          <div className="space-y-1 rounded-xl border border-abyss-900/5 bg-mist-50/60 p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-abyss-900/60">Total a acreditar</span>
              <span className="font-display text-lg font-bold text-abyss-900">{formatColones(calculo.total)}</span>
            </div>
            <p className="text-xs text-abyss-900/50">
              Los productos vuelven al inventario (a su lote original) y se reversan la venta y el costo por lo devuelto.
              El monto ya incluye la parte proporcional del descuento de la factura.
            </p>
          </div>

          {calculo.reembolso > 0 && (
            <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
              <p className="text-sm font-semibold text-amber-800">
                La factura ya estaba pagada: hay que devolverle {formatColones(calculo.reembolso)} al cliente.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="relative">
                  <select
                    value={metodo}
                    onChange={(e) => setMetodo(e.target.value as MetodoPago)}
                    className={`${inputBase} w-full appearance-none bg-white pr-9`}
                  >
                    {METODOS_PAGO.map((m) => (
                      <option key={m} value={m}>
                        Devolver en {METODO_PAGO_LABELS[m].toLowerCase()}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/35" />
                </div>
                <input
                  value={referencia}
                  onChange={(e) => setReferencia(e.target.value)}
                  maxLength={80}
                  placeholder="Referencia (opcional)"
                  className={`${inputBase} bg-white`}
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-abyss-900/5 px-5 py-4 sm:px-6">
          <button
            onClick={onClose}
            className="rounded-xl border border-abyss-900/10 px-4 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100"
          >
            Cancelar
          </button>
          <button
            onClick={emitir}
            disabled={guardando || !hayAlgo}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-turquoise-500/20 disabled:opacity-60"
          >
            {guardando && <Loader2 className="h-4 w-4 animate-spin" />}
            Emitir nota de crédito
          </button>
        </div>
      </div>
    </div>
  );
}
