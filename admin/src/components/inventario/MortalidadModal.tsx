import { useState, type FormEvent } from "react";
import { Loader2, Skull } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { Modal } from "@/components/Modal";

export function MortalidadModal({
  loteId,
  numeroLote,
  cantidadDisponible,
  onClose,
  onSaved,
}: {
  loteId: string;
  numeroLote: string;
  cantidadDisponible: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [cantidad, setCantidad] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api.post(`/inventario/lotes/${loteId}/mortalidad`, {
        cantidad: Number(cantidad),
      });
      onSaved();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "No se pudo registrar la mortalidad.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal titulo="Registrar mortalidad" subtitulo={`Lote ${numeroLote}`} icono={<Skull className="h-4 w-4" />} tono="rojo" ancho="sm" capa={60} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
            Cantidad
          </label>
          <input
            required
            type="number"
            min={1}
            max={cantidadDisponible}
            step="1"
            value={cantidad}
            onChange={(e) => setCantidad(e.target.value)}
            className="w-full rounded-xl border border-abyss-900/10 bg-mist-50 px-3.5 py-2.5 text-sm outline-none focus:border-turquoise-500 focus:bg-white focus:ring-2 focus:ring-turquoise-500/20"
          />
          <p className="mt-1.5 text-xs text-abyss-900/40">
            Disponibles en este lote: {cantidadDisponible}
          </p>
        </div>

        {error && (
          <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">
            {error}
          </p>
        )}

        <div className="flex gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-abyss-900/10 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={loading}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-70"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Registrar
          </button>
        </div>
      </form>
    </Modal>
  );
}
