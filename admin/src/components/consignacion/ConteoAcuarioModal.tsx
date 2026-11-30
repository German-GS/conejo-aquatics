import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { ApiError } from "@/lib/api";
import { Modal } from "@/components/Modal";
import { inputClase } from "@/lib/estilos";
import { formatColones } from "@/lib/format";
import {
  aplicarConteoAcuario,
  compensarAcuario,
  conteoAcuario,
  type ConteoAcuario,
} from "@/lib/consignacion";

// Conteo que reporta el acuario: se compara con el sistema y la diferencia queda como
// merma o sobrante. Después se compensan los saldos entre lo que nos debe y le debemos.
export function ConteoAcuarioModal({
  ubicacionId,
  nombre,
  onClose,
  onChanged,
}: {
  ubicacionId: string;
  nombre: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [datos, setDatos] = useState<ConteoAcuario | null>(null);
  const [contados, setContados] = useState<Record<string, number>>({});
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function cargar() {
    try {
      const d = await conteoAcuario(ubicacionId);
      setDatos(d);
      setContados(Object.fromEntries(d.lineas.map((l) => [l.itemId, l.enSistema])));
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cargar el conteo.");
    }
  }

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ubicacionId]);

  async function aplicar() {
    if (!datos) return;
    setOcupado(true);
    setError(null);
    setMensaje(null);
    try {
      await aplicarConteoAcuario(
        ubicacionId,
        datos.lineas.map((l) => ({ itemId: l.itemId, contado: contados[l.itemId] ?? l.enSistema })),
      );
      setMensaje("Conteo aplicado: las diferencias quedaron como merma o sobrante.");
      await cargar();
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo aplicar el conteo.");
    } finally {
      setOcupado(false);
    }
  }

  async function compensar() {
    setOcupado(true);
    setError(null);
    setMensaje(null);
    try {
      const r = await compensarAcuario(ubicacionId);
      setMensaje(
        r.compensado > 0
          ? `Compensamos ${formatColones(r.compensado)} entre lo que nos debe y lo que le debemos.`
          : "No hay saldos que se puedan compensar (solo tienen saldo de un lado).",
      );
      await cargar();
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo compensar.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Modal titulo={`Conteo y liquidación · ${nombre}`} ancho="md" capa={60} onClose={onClose}>
      {!datos && !error && (
        <div className="flex items-center gap-2 text-sm text-abyss-900/50">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
        </div>
      )}
      {datos && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-mist-50 px-3.5 py-2.5">
              <p className="text-xs text-abyss-900/50">Nos debe</p>
              <p className="font-semibold">{formatColones(Number(datos.porCobrar))}</p>
            </div>
            <div className="rounded-xl bg-mist-50 px-3.5 py-2.5">
              <p className="text-xs text-abyss-900/50">Le debemos</p>
              <p className="font-semibold">{formatColones(Number(datos.porPagar))}</p>
            </div>
          </div>

          {datos.lineas.length === 0 ? (
            <p className="rounded-xl border border-dashed border-abyss-900/15 p-6 text-center text-sm text-abyss-900/50">
              Este acuario no tiene mercancía de consignación.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-abyss-900/10">
              <table className="w-full text-sm">
                <thead className="bg-mist-50 text-left text-xs uppercase tracking-wide text-abyss-900/50">
                  <tr>
                    <th className="whitespace-nowrap px-3 py-2.5 font-semibold">Producto</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Recibido</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Vendido web</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Vendido local</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">En sistema</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Contado</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Diferencia</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-abyss-900/5">
                  {datos.lineas.map((l) => {
                    const contado = contados[l.itemId] ?? l.enSistema;
                    const diferencia = contado - l.enSistema;
                    return (
                      <tr key={l.itemId}>
                        <td className="min-w-[11rem] px-3 py-2 font-medium text-abyss-900">{l.nombre}</td>
                        <td className="px-3 py-2 text-right">{l.recibido}</td>
                        <td className="px-3 py-2 text-right">{l.vendidoWeb}</td>
                        <td className="px-3 py-2 text-right">{l.vendidoLocal}</td>
                        <td className="px-3 py-2 text-right">{l.enSistema}</td>
                        <td className="px-3 py-2 text-right">
                          <input
                            type="number"
                            min={0}
                            step="1"
                            value={contado}
                            onChange={(e) => setContados({ ...contados, [l.itemId]: Number(e.target.value) })}
                            className={`${inputClase} w-24 text-right`}
                          />
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-semibold ${
                            diferencia < 0 ? "text-red-600" : diferencia > 0 ? "text-seafoam-600" : "text-abyss-900/40"
                          }`}
                        >
                          {diferencia > 0 ? `+${diferencia}` : diferencia}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {mensaje && <p className="rounded-lg bg-seafoam-50 px-3.5 py-2.5 text-sm text-seafoam-600">{mensaje}</p>}
          {error && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>}

          <div className="flex flex-wrap justify-end gap-3">
            <button
              onClick={compensar}
              disabled={ocupado}
              className="rounded-xl border border-abyss-900/10 px-4 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100 disabled:opacity-60"
            >
              Compensar saldos
            </button>
            {datos.lineas.length > 0 && (
              <button
                onClick={aplicar}
                disabled={ocupado}
                className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
              >
                {ocupado && <Loader2 className="h-4 w-4 animate-spin" />}
                Aplicar conteo
              </button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
