import { useState } from "react";
import { Copy, Link2, Loader2 } from "lucide-react";
import { ApiError } from "@/lib/api";
import { Modal } from "@/components/Modal";
import { crearEnlacePortal } from "@/lib/acuarioPortal";
import { EnlaceCopiable } from "./EnlaceCopiable";

// Portal permanente del acuario: desde ahí pide reposición y confirma lo que le llega.
export function EnlacePortalModal({ ubicacionId, nombre, onClose }: { ubicacionId: string; nombre: string; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function generar() {
    setError(null);
    setLoading(true);
    try {
      const r = await crearEnlacePortal(ubicacionId);
      setUrl(r.url);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo generar el enlace.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal titulo={`Portal · ${nombre}`} icono={<Link2 className="h-4 w-4" />} ancho="md" capa={60} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-abyss-900/65">
          El enlace le permite al acuario ver lo que hay disponible, pedir reposición y confirmar lo que le llega. No necesita
          usuario ni contraseña. Si generás uno nuevo, el anterior deja de funcionar.
        </p>
        {error && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>}
        {url ? (
          <EnlaceCopiable url={url} nota="Mandáselo al acuario por WhatsApp o correo. El sistema no lo envía solo." />
        ) : (
          <button
            type="button"
            onClick={generar}
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Copy className="h-4 w-4" />}
            Generar enlace
          </button>
        )}
      </div>
    </Modal>
  );
}
