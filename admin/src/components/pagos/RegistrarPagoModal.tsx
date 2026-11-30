import { useState } from "react";
import { ChevronDown, Loader2, X } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { formatColones } from "@/lib/format";
import {
  METODOS_PAGO,
  METODO_PAGO_LABELS,
  numeroFactura,
  textoVencimiento,
  type Factura,
  type MetodoPago,
} from "@/lib/facturas";
import { inputClase } from "@/lib/estilos";
import { ComprobanteCampo } from "@/components/pagos/ComprobanteCampo";

export function RegistrarPagoModal({
  factura,
  onClose,
  onSaved,
}: {
  factura: Pick<Factura, "id" | "historica" | "numeroConsecutivo" | "total" | "pagado" | "saldo" | "diasParaVencer"> & {
    cliente: { nombre: string };
  };
  onClose: () => void;
  onSaved: () => void;
}) {
  const [monto, setMonto] = useState(factura.saldo);
  const [metodo, setMetodo] = useState<MetodoPago>("efectivo");
  const [referencia, setReferencia] = useState("");
  const [fecha, setFecha] = useState(() => new Date().toLocaleDateString("en-CA", { timeZone: "America/Costa_Rica" }));
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [comprobante, setComprobante] = useState<File | null>(null);
  // El pago ya quedó registrado pero el comprobante no subió: se avisa y se cierra con «Listo».
  const [registrado, setRegistrado] = useState(false);

  const montoValido = Number.isFinite(monto) && monto > 0 && monto <= factura.saldo + 0.001;
  const quedaPendiente = Math.round((factura.saldo - monto) * 100) / 100;

  async function guardar() {
    if (!montoValido) {
      setError(`El monto debe ser mayor a 0 y no pasar de ${formatColones(factura.saldo)}.`);
      return;
    }
    setError(null);
    setGuardando(true);
    let pagoId: string | null = null;
    try {
      const pago = await api.post<{ id: string }>("/pagos", {
        facturaId: factura.id,
        monto,
        metodo,
        referencia: referencia.trim() || undefined,
        // Solo las ventas históricas llevan la fecha real del abono.
        fecha: factura.historica ? fecha : undefined,
      });
      pagoId = pago.id;
      if (comprobante) await api.upload(`/pagos/${pago.id}/comprobante`, comprobante);
      onSaved();
    } catch (err) {
      const mensaje = err instanceof ApiError ? err.message : null;
      if (pagoId) {
        setRegistrado(true);
        setError(
          `El pago ya quedó registrado, pero el comprobante no se pudo subir${mensaje ? ` (${mensaje})` : ""}. Podés adjuntarlo después desde la factura.`,
        );
      } else {
        setError(mensaje ?? "No se pudo registrar el pago.");
      }
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-abyss-950/40 px-4">
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-abyss-900/5 px-6 py-5">
          <h2 className="font-display text-lg font-bold text-abyss-900">Registrar pago</h2>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-abyss-900/40 hover:bg-mist-100"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          <div className="rounded-xl bg-mist-50 px-4 py-3">
            <p className="text-sm font-semibold text-abyss-900">
              Factura {numeroFactura(factura.numeroConsecutivo)} · {factura.cliente.nombre}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-abyss-900/55">
              <span>Total {formatColones(Number(factura.total))}</span>
              <span>Pagado {formatColones(factura.pagado)}</span>
              <span className="font-semibold text-abyss-900">
                Saldo {formatColones(factura.saldo)}
              </span>
            </div>
            {factura.diasParaVencer !== null && (
              <p
                className={`mt-1 text-xs font-medium ${
                  factura.diasParaVencer < 0 ? "text-red-600" : "text-abyss-900/50"
                }`}
              >
                {textoVencimiento(factura.diasParaVencer)}
              </p>
            )}
          </div>

          {error && (
            <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>
          )}

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-sm font-medium text-abyss-900/80">Monto</label>
              <button
                type="button"
                onClick={() => setMonto(factura.saldo)}
                className="text-xs font-semibold text-ocean-700 hover:underline"
              >
                Pagar el saldo completo
              </button>
            </div>
            <input
              type="number"
              min={0.01}
              step="0.01"
              max={factura.saldo}
              value={monto}
              onChange={(e) => setMonto(Number(e.target.value))}
              className={inputClase}
            />
            {montoValido && quedaPendiente > 0 && (
              <p className="mt-1.5 text-xs text-abyss-900/50">
                Abono parcial: quedaría un saldo de {formatColones(quedaPendiente)}.
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
                Método
              </label>
              <div className="relative">
                <select
                  value={metodo}
                  onChange={(e) => setMetodo(e.target.value as MetodoPago)}
                  className={`${inputClase} appearance-none pr-9`}
                >
                  {METODOS_PAGO.map((m) => (
                    <option key={m} value={m}>
                      {METODO_PAGO_LABELS[m]}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/35" />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
                Referencia
              </label>
              <input
                value={referencia}
                onChange={(e) => setReferencia(e.target.value)}
                maxLength={80}
                placeholder="Opcional"
                className={inputClase}
              />
            </div>
          </div>

          <ComprobanteCampo archivo={comprobante} onChange={setComprobante} />

          {factura.historica && (
            <div>
              <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Fecha del abono</label>
              <input type="date" value={fecha} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setFecha(e.target.value)} className={inputClase} />
              <p className="mt-1.5 text-xs text-abyss-900/50">
                Venta histórica: el abono se anota y se asienta en bancos con esta fecha.
              </p>
            </div>
          )}

          <p className="text-xs text-abyss-900/45">
            El monto pasa de cuentas por cobrar (1200) a caja y bancos (1100).
          </p>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-abyss-900/5 px-6 py-4">
          <button
            onClick={onClose}
            className="rounded-xl border border-abyss-900/10 px-4 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100"
          >
            Cancelar
          </button>
          <button
            onClick={registrado ? onSaved : guardar}
            disabled={guardando || (!registrado && !montoValido)}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-turquoise-500/20 disabled:opacity-60"
          >
            {guardando && <Loader2 className="h-4 w-4 animate-spin" />}
            {registrado ? "Listo" : "Registrar pago"}
          </button>
        </div>
      </div>
    </div>
  );
}
