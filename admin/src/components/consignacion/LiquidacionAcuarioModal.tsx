import { useState, type FormEvent } from "react";
import { FileText, Link2, Loader2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { Modal } from "@/components/Modal";
import { inputClase } from "@/lib/estilos";
import { abrirLiquidacionAcuario } from "@/lib/consignacion";
import { crearEnlaceLiquidacion, type EnlaceGenerado } from "@/lib/acuarioPortal";
import { EnlaceCopiable } from "./EnlaceCopiable";

// Documento de liquidación del período: lo que se vendió, se contó y se debe.
export function LiquidacionAcuarioModal({
  ubicacionId,
  nombre,
  onClose,
}: {
  ubicacionId: string;
  nombre: string;
  onClose: () => void;
}) {
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Costa_Rica" });
  const inicioMes = `${hoy.slice(0, 8)}01`;
  const [desde, setDesde] = useState(inicioMes);
  const [hasta, setHasta] = useState(hoy);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [enlace, setEnlace] = useState<EnlaceGenerado | null>(null);
  const [generandoEnlace, setGenerandoEnlace] = useState(false);

  // El enlace congela estos montos: si después cambian las ventas, el documento firmado no cambia.
  async function generarEnlace() {
    setError(null);
    setGenerandoEnlace(true);
    try {
      setEnlace(await crearEnlaceLiquidacion(ubicacionId, desde, hasta));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo generar el enlace.");
    } finally {
      setGenerandoEnlace(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await abrirLiquidacionAcuario(api.getBlob, ubicacionId, desde, hasta);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo generar el documento.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal titulo={`Liquidación · ${nombre}`} icono={<FileText className="h-4 w-4" />} ancho="sm" capa={60} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <p className="text-sm text-abyss-900/65">
          Documento en PDF con las unidades por producto, los movimientos de dinero del período y el saldo de cierre.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Desde</label>
            <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} className={inputClase} />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Hasta</label>
            <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} className={inputClase} />
          </div>
        </div>
        {error && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>}
        <div className="space-y-2 border-t border-abyss-900/10 pt-4">
          <p className="text-sm font-semibold text-abyss-900/80">Enlace para firma del acuario</p>
          <p className="text-xs text-abyss-900/60">
            El acuario revisa el documento en el enlace, confirma lo que recibió y firma. Vence en 5 días.
          </p>
          {enlace ? (
            <EnlaceCopiable url={enlace.url} expiraEn={enlace.expiraEn} nota="Mandáselo al acuario por WhatsApp o correo. El sistema no lo envía solo." />
          ) : (
            <button
              type="button"
              onClick={generarEnlace}
              disabled={generandoEnlace || !desde || !hasta || desde > hasta}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-ocean-700/30 py-2.5 text-sm font-semibold text-ocean-700 hover:bg-mist-100 disabled:opacity-60"
            >
              {generandoEnlace ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
              Generar enlace para firma
            </button>
          )}
        </div>
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className="flex-1 rounded-xl border border-abyss-900/10 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100">
            Cerrar
          </button>
          <button
            type="submit"
            disabled={loading || !desde || !hasta || desde > hasta}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Abrir PDF
          </button>
        </div>
      </form>
    </Modal>
  );
}
