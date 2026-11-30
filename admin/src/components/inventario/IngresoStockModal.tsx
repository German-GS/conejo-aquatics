import { useState, type FormEvent } from "react";
import { Loader2, PackagePlus } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { Modal } from "@/components/Modal";
import { SelectorUbicacion } from "./SelectorUbicacion";
import { principalDe, useUbicaciones } from "@/lib/ubicaciones";

export function IngresoStockModal({
  itemId,
  onClose,
  onSaved,
}: {
  itemId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [cantidad, setCantidad] = useState("");
  const [costoUnitario, setCostoUnitario] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { ubicaciones, error: errorUbicaciones } = useUbicaciones();
  const [ubicacionElegida, setUbicacionElegida] = useState("");
  const ubicacionId = ubicacionElegida || principalDe(ubicaciones ?? null)?.id || "";

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api.post(`/inventario/${itemId}/ingreso`, {
        cantidad: Number(cantidad),
        costoUnitario: Number(costoUnitario),
        ubicacionId,
      });
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo ingresar el stock.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal titulo="Ingresar stock" icono={<PackagePlus className="h-4 w-4" />} ancho="sm" capa={60} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {ubicaciones && (
          <SelectorUbicacion etiqueta="Entra a" ubicaciones={ubicaciones} value={ubicacionId} onChange={setUbicacionElegida} />
        )}
        {errorUbicaciones && <p className="text-sm text-red-600">{errorUbicaciones}</p>}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
            Cantidad que ingresa
          </label>
          <input
            required
            type="number"
            min={1}
            step="1"
            value={cantidad}
            onChange={(e) => setCantidad(e.target.value)}
            className="w-full rounded-xl border border-abyss-900/10 bg-mist-50 px-3.5 py-2.5 text-sm outline-none focus:border-turquoise-500 focus:bg-white focus:ring-2 focus:ring-turquoise-500/20"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
            Costo unitario (₡)
          </label>
          <input
            required
            type="number"
            min={0}
            step="1"
            value={costoUnitario}
            onChange={(e) => setCostoUnitario(e.target.value)}
            className="w-full rounded-xl border border-abyss-900/10 bg-mist-50 px-3.5 py-2.5 text-sm outline-none focus:border-turquoise-500 focus:bg-white focus:ring-2 focus:ring-turquoise-500/20"
          />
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
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 py-2.5 text-sm font-semibold text-white disabled:opacity-70"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Ingresar
          </button>
        </div>
      </form>
    </Modal>
  );
}
