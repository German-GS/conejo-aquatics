import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Loader2, Truck } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { Modal } from "@/components/Modal";
import { inputClase } from "@/lib/estilos";
import { SelectorUbicacion } from "./SelectorUbicacion";
import type { ExistenciaUbicacion, Ubicacion } from "@/lib/ubicaciones";

// Mueve mercancía de una ubicación a otra (del local a un acuario, o de vuelta).
export function TrasladoModal({
  itemId,
  itemNombre,
  ubicaciones,
  onClose,
  onSaved,
}: {
  itemId: string;
  itemNombre: string;
  ubicaciones: Ubicacion[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [existencias, setExistencias] = useState<ExistenciaUbicacion[] | null>(null);
  const [desdeId, setDesdeId] = useState("");
  const [haciaId, setHaciaId] = useState("");
  const [cantidad, setCantidad] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api
      .get<ExistenciaUbicacion[]>(`/inventario/${itemId}/existencias`)
      .then((filas) => {
        setExistencias(filas);
        const conStock = filas.find((f) => f.cantidad > 0);
        if (conStock) setDesdeId(conStock.ubicacionId);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "No se pudieron leer las existencias."));
  }, [itemId]);

  const enOrigen = useMemo(
    () => existencias?.find((f) => f.ubicacionId === desdeId)?.cantidad ?? 0,
    [existencias, desdeId],
  );
  const origenes = useMemo(
    () => ubicaciones.filter((u) => (existencias?.find((f) => f.ubicacionId === u.id)?.cantidad ?? 0) > 0),
    [ubicaciones, existencias],
  );

  // A un acuario en consignación no se traslada directo: se envía con un pedido de reposición
  // (Consignación → Nueva consignación) para que quede el comprobante firmado.
  const destinos = useMemo(() => ubicaciones.filter((u) => u.tipo !== "consignataria"), [ubicaciones]);

  // El destino por defecto es cualquier otra ubicación activa.
  useEffect(() => {
    if (!haciaId || haciaId === desdeId) {
      const otro = destinos.find((u) => u.activa && u.id !== desdeId);
      setHaciaId(otro?.id ?? "");
    }
  }, [desdeId, haciaId, destinos]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api.post(`/inventario/${itemId}/traslados`, {
        desdeId,
        haciaId,
        cantidad: Number(cantidad),
      });
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo hacer el traslado.");
    } finally {
      setLoading(false);
    }
  }

  const cantidadValida = Number(cantidad) > 0 && Number(cantidad) <= enOrigen;

  return (
    <Modal titulo="Trasladar mercancía" icono={<Truck className="h-4 w-4" />} ancho="sm" capa={60} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <p className="text-sm text-abyss-900/60">{itemNombre}</p>

        {existencias && origenes.length === 0 && (
          <p className="rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-700">
            No hay existencias en ninguna ubicación para trasladar.
          </p>
        )}

        {origenes.length > 0 && (
          <>
            <SelectorUbicacion etiqueta="Sale de" ubicaciones={origenes} value={desdeId} onChange={setDesdeId} />
            <SelectorUbicacion etiqueta="Va a" ubicaciones={destinos} value={haciaId} onChange={setHaciaId} excluirId={desdeId} />
            <p className="-mt-2 text-xs text-abyss-900/55">
              Para enviar mercancía a un acuario usá Consignación → Nueva consignación: así queda el comprobante de recepción firmado.
            </p>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
                Cantidad <span className="font-normal text-abyss-900/45">(hay {enOrigen} en origen)</span>
              </label>
              <input
                required
                type="number"
                min={1}
                max={enOrigen}
                step="1"
                value={cantidad}
                onChange={(e) => setCantidad(e.target.value)}
                className={inputClase}
              />
            </div>
          </>
        )}

        {error && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>}

        <div className="flex gap-3 pt-1">
          <button type="button" onClick={onClose} className="flex-1 rounded-xl border border-abyss-900/10 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={loading || !cantidadValida || !haciaId || !desdeId || haciaId === desdeId}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Trasladar
          </button>
        </div>
      </form>
    </Modal>
  );
}
