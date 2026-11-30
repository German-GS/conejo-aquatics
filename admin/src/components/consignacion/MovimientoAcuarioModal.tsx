import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { ApiError } from "@/lib/api";
import { Modal } from "@/components/Modal";
import { inputClase } from "@/lib/estilos";
import { formatColones } from "@/lib/format";
import { registrarCobroAcuario, registrarPagoAcuario } from "@/lib/consignacion";

// Cobro (el acuario nos paga) o pago (le pagamos su ganancia), sin pasar del saldo.
export function MovimientoAcuarioModal({
  tipo,
  ubicacionId,
  nombre,
  saldo,
  onClose,
  onSaved,
}: {
  tipo: "cobro" | "pago";
  ubicacionId: string;
  nombre: string;
  saldo: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [monto, setMonto] = useState(String(saldo));
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const cobro = tipo === "cobro";

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const datos = Number(monto);
      if (cobro) await registrarCobroAcuario(ubicacionId, datos);
      else await registrarPagoAcuario(ubicacionId, datos);
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo registrar el movimiento.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal titulo={cobro ? `Cobro a ${nombre}` : `Pago a ${nombre}`} ancho="sm" capa={60} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <p className="text-sm text-abyss-900/65">
          {cobro
            ? `${nombre} nos debe ${formatColones(saldo)} por sus ventas en su local.`
            : `Le debemos ${formatColones(saldo)} a ${nombre} por su ganancia de las ventas web.`}
        </p>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Monto (₡)</label>
          <input
            required
            type="number"
            min={1}
            max={saldo}
            step="1"
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
            className={inputClase}
          />
        </div>
        {error && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>}
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className="flex-1 rounded-xl border border-abyss-900/10 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={loading || !(Number(monto) > 0) || Number(monto) > saldo}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Registrar {cobro ? "cobro" : "pago"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
