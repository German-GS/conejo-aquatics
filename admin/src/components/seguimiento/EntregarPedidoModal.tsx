import { useState } from "react";
import { Loader2, Store } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { formatColones } from "@/lib/format";
import { Modal } from "@/components/Modal";
import { inputClase } from "@/lib/estilos";

const METODOS = [
  { valor: "sinpe", texto: "SINPE Móvil" },
  { valor: "transferencia", texto: "Transferencia" },
  { valor: "efectivo", texto: "Efectivo" },
  { valor: "tarjeta", texto: "Tarjeta" },
];

// Entrega de un pedido web: factura de contado y sale la mercancía del punto donde se entregó.
export function EntregarPedidoModal({
  pedidoId,
  referencia,
  total,
  ubicacion,
  onClose,
  onDone,
}: {
  pedidoId: string;
  referencia: string;
  total: string;
  ubicacion: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [metodo, setMetodo] = useState("sinpe");
  const [referencia_, setReferencia] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmar() {
    setEnviando(true);
    setError(null);
    try {
      await api.post(`/pedidos/${pedidoId}/entregar`, {
        metodoPago: metodo,
        ...(referencia_.trim() && { referencia: referencia_.trim() }),
      });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo entregar el pedido.");
      setEnviando(false);
    }
  }

  return (
    <Modal titulo={`Entregar ${referencia}`} icono={<Store className="h-4 w-4" />} ancho="sm" capa={60} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-abyss-900/65">
          Se factura {formatColones(Number(total))} de contado en {ubicacion} y la mercancía sale de ese punto.
        </p>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Cómo pagó</label>
          <select value={metodo} onChange={(e) => setMetodo(e.target.value)} className={`${inputClase} appearance-none`}>
            {METODOS.map((m) => (
              <option key={m.valor} value={m.valor}>
                {m.texto}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
            Referencia <span className="font-normal text-abyss-900/45">(opcional)</span>
          </label>
          <input value={referencia_} onChange={(e) => setReferencia(e.target.value)} className={inputClase} placeholder="Número de SINPE o transferencia" />
        </div>
        {error && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>}
        <div className="flex gap-3">
          <button onClick={onClose} className="flex-1 rounded-xl border border-abyss-900/10 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100">
            Volver
          </button>
          <button
            onClick={confirmar}
            disabled={enviando}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {enviando && <Loader2 className="h-4 w-4 animate-spin" />}
            Facturar y entregar
          </button>
        </div>
      </div>
    </Modal>
  );
}
