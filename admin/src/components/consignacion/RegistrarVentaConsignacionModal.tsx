import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Handshake, Loader2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { Modal } from "@/components/Modal";
import { SelectorUbicacion } from "@/components/inventario/SelectorUbicacion";
import { inputClase } from "@/lib/estilos";
import { formatColones } from "@/lib/format";
import type { InventarioItem } from "@/lib/inventario";
import type { Ubicacion } from "@/lib/ubicaciones";

type ExistenciaFila = { itemId: string; cantidad: number };

// Registra una venta que hizo un acuario con mercancía de Conejo en consignación.
// La factura la emite el acuario; acá se anota para descontar el inventario y liquidar.
export function RegistrarVentaConsignacionModal({
  acuarios,
  onClose,
  onSaved,
}: {
  acuarios: Ubicacion[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [ubicacionId, setUbicacionId] = useState(acuarios[0]?.id ?? "");
  const [catalogo, setCatalogo] = useState<InventarioItem[] | null>(null);
  const [existencias, setExistencias] = useState<Map<string, number>>(new Map());
  const [itemId, setItemId] = useState("");
  const [cantidad, setCantidad] = useState("1");
  const [facturaAcuario, setFacturaAcuario] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get<InventarioItem[]>("/inventario/catalogo").then(setCatalogo).catch(() => setCatalogo([]));
  }, []);

  useEffect(() => {
    if (!ubicacionId) return;
    api
      .get<ExistenciaFila[]>(`/inventario/ubicaciones/${ubicacionId}/stock`)
      .then((filas) => setExistencias(new Map(filas.map((f) => [f.itemId, f.cantidad]))))
      .catch(() => setExistencias(new Map()));
    setItemId("");
  }, [ubicacionId]);

  // Solo productos de mercancía general que el acuario tiene en existencia.
  const disponibles = useMemo(
    () =>
      (catalogo ?? [])
        .filter((i) => i.tipo === "producto_general" && (existencias.get(i.id) ?? 0) > 0 && i.precioAcuario != null)
        .sort((a, b) => a.nombre.localeCompare(b.nombre)),
    [catalogo, existencias],
  );

  const producto = disponibles.find((i) => i.id === itemId);
  const enExistencia = producto ? existencias.get(producto.id) ?? 0 : 0;
  const cantidadNum = Number(cantidad);
  const cantidadValida = Number.isInteger(cantidadNum) && cantidadNum >= 1 && cantidadNum <= enExistencia;
  const precio = producto?.precioAcuario ? Number(producto.precioAcuario) : 0;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api.post("/consignacion/ventas", {
        ubicacionId,
        itemId,
        cantidad: cantidadNum,
        ...(facturaAcuario.trim() && { facturaAcuario: facturaAcuario.trim() }),
      });
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo registrar la venta.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal titulo="Registrar venta del acuario" icono={<Handshake className="h-4 w-4" />} ancho="sm" capa={60} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <p className="text-sm text-abyss-900/60">
          Lo que el acuario vendió de la consignación. La factura la emite el acuario; nos debe el precio para el acuario de cada unidad.
        </p>

        <SelectorUbicacion etiqueta="Acuario" ubicaciones={acuarios} value={ubicacionId} onChange={setUbicacionId} />

        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Producto</label>
          <select
            value={itemId}
            onChange={(e) => setItemId(e.target.value)}
            className={`${inputClase} appearance-none`}
            disabled={!catalogo}
          >
            <option value="">{catalogo && disponibles.length === 0 ? "Sin productos con precio para el acuario y existencia" : "Elegí un producto…"}</option>
            {disponibles.map((i) => (
              <option key={i.id} value={i.id}>
                {i.nombre} (hay {existencias.get(i.id)})
              </option>
            ))}
          </select>
        </div>

        {producto && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Cantidad vendida</label>
                <input
                  required
                  type="number"
                  min={1}
                  max={enExistencia}
                  step="1"
                  value={cantidad}
                  onChange={(e) => setCantidad(e.target.value)}
                  className={inputClase}
                />
                <p className="mt-1 text-xs text-abyss-900/45">Máximo {enExistencia}</p>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Precio para el acuario</label>
                <p className="rounded-xl bg-mist-50 px-3.5 py-2.5 text-sm text-abyss-900">{formatColones(precio)} c/u</p>
              </div>
            </div>
            <p className="text-sm text-abyss-900/70">
              Nos debe: <span className="font-semibold text-abyss-900">{formatColones(precio * (cantidadValida ? cantidadNum : 0))}</span>
            </p>
          </>
        )}

        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
            Factura del acuario <span className="font-normal text-abyss-900/45">(opcional)</span>
          </label>
          <input
            value={facturaAcuario}
            onChange={(e) => setFacturaAcuario(e.target.value)}
            placeholder="Número de factura que emitió el acuario"
            className={inputClase}
          />
        </div>

        {error && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>}

        <div className="flex gap-3 pt-1">
          <button type="button" onClick={onClose} className="flex-1 rounded-xl border border-abyss-900/10 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={loading || !producto || !cantidadValida}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Registrar venta
          </button>
        </div>
      </form>
    </Modal>
  );
}
