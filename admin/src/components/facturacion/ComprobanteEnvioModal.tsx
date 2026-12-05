import { useCallback, useEffect, useState } from "react";
import { Loader2, Truck } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { Modal } from "@/components/Modal";
import { EnlaceCopiable } from "@/components/consignacion/EnlaceCopiable";
import { formatFechaHora } from "@/lib/seguimiento";

type Estado =
  | { existe: false }
  | {
      existe: true;
      firmado: boolean;
      creadoEn: string;
      recibidoEn: string | null;
      firmante: { nombre: string; cedula: string | null } | null;
      observacion: string | null;
      codigo: string;
    };

// Comprobante de envío de productos de una factura: se manda el enlace al cliente (acuario con o sin
// consignación, mayorista…), que confirma lo que recibió y firma. Muestra monto y plazo de la venta.
export function ComprobanteEnvioModal({ facturaId, numero, onClose }: { facturaId: string; numero: string; onClose: () => void }) {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [trabajando, setTrabajando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      setEstado(await api.get<Estado>(`/facturas/${facturaId}/envio`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cargar el comprobante.");
    }
  }, [facturaId]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  async function generar() {
    setError(null);
    setTrabajando(true);
    try {
      setUrl((await api.post<{ url: string }>(`/facturas/${facturaId}/envio`, {})).url);
      await cargar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo generar el enlace.");
    } finally {
      setTrabajando(false);
    }
  }

  async function verPdf() {
    const ventana = window.open("", "_blank");
    try {
      const blob = await api.getBlob(`/facturas/${facturaId}/envio/pdf`);
      const href = URL.createObjectURL(blob);
      if (ventana) ventana.location.href = href;
      else window.open(href, "_blank");
    } catch (err) {
      ventana?.close();
      setError(err instanceof ApiError ? err.message : "No se pudo abrir el PDF.");
    }
  }

  return (
    <Modal titulo={`Comprobante de envío · Factura ${numero}`} icono={<Truck className="h-4 w-4" />} ancho="md" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-abyss-900/65">
          Es el documento de lo que se le envía al cliente, con los montos de la factura y, si fue a crédito, el plazo. Se manda
          el enlace; el cliente confirma lo que recibió y firma. Sirve para cualquier envío, tenga o no consignación.
        </p>
        {error && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>}
        {!estado && !error && (
          <p className="flex items-center gap-2 text-sm text-abyss-900/50">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
          </p>
        )}

        {estado?.existe && estado.firmado && (
          <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            Recibido y firmado por {estado.firmante?.nombre} el {formatFechaHora(estado.recibidoEn!)}. Código de verificación:{" "}
            <span className="font-mono font-semibold">{estado.codigo}</span>.
            {estado.observacion && <> Observación: {estado.observacion}</>}
          </p>
        )}
        {estado?.existe && !estado.firmado && (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Enlace generado el {formatFechaHora(estado.creadoEn)}. Esperando que el cliente confirme y firme.
          </p>
        )}

        {url && <EnlaceCopiable url={url} nota="Mandáselo al cliente por WhatsApp o correo. El sistema no lo envía solo." />}

        <div className="flex flex-wrap items-center gap-3">
          {estado && !(estado.existe && estado.firmado) && (
            <button
              onClick={generar}
              disabled={trabajando}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {trabajando && <Loader2 className="h-4 w-4 animate-spin" />}
              {estado.existe ? "Generar enlace nuevo" : "Generar enlace"}
            </button>
          )}
          {estado?.existe && (
            <button onClick={verPdf} className="text-sm font-semibold text-ocean-700 hover:underline">
              Ver comprobante (PDF)
            </button>
          )}
        </div>
        {estado?.existe && !estado.firmado && (
          <p className="text-xs text-abyss-900/55">Generar un enlace nuevo deja sin efecto el anterior (el link no se puede volver a mostrar).</p>
        )}
      </div>
    </Modal>
  );
}
