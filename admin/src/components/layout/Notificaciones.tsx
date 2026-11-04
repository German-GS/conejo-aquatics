import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, CheckCircle2, CircleAlert, Info, Loader2, XCircle } from "lucide-react";
import { api } from "@/lib/api";
import type { Alerta } from "@/lib/notificaciones";

const NIVEL = {
  error: { icono: XCircle, texto: "text-red-600", fondo: "bg-red-50", punto: "bg-red-500" },
  aviso: { icono: CircleAlert, texto: "text-amber-600", fondo: "bg-amber-50", punto: "bg-amber-500" },
  info: { icono: Info, texto: "text-ocean-700", fondo: "bg-ocean-700/10", punto: "bg-turquoise-500" },
} as const;

const CADA_MS = 3 * 60_000; // se vuelve a consultar cada 3 minutos

// Las alertas son condiciones que requieren atención, no mensajes "por leer":
// se muestran mientras la condición existe y se van solas al resolverla.
export function Notificaciones() {
  const [alertas, setAlertas] = useState<Alerta[] | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [cargando, setCargando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      setAlertas(await api.get<Alerta[]>("/notificaciones"));
    } catch {
      // Sin red o sesión vencida: se deja lo que había; el resto de la app ya maneja el 401.
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
    const t = setInterval(cargar, CADA_MS);
    const alVolver = () => document.visibilityState === "visible" && cargar();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [cargar]);

  const total = alertas?.length ?? 0;
  const peor = alertas?.some((a) => a.nivel === "error")
    ? "error"
    : alertas?.some((a) => a.nivel === "aviso")
      ? "aviso"
      : "info";

  return (
    <div className="relative">
      <button
        aria-label={total > 0 ? `Notificaciones (${total})` : "Notificaciones"}
        aria-expanded={abierto}
        onClick={() => {
          setAbierto((v) => !v);
          if (!abierto) cargar();
        }}
        className="relative rounded-full p-2.5 text-abyss-900/60 hover:bg-mist-100"
      >
        <Bell className="h-5 w-5" />
        {total > 0 && (
          <span
            className={`absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white ${NIVEL[peor].punto}`}
          >
            {total > 9 ? "9+" : total}
          </span>
        )}
      </button>

      {abierto && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setAbierto(false)} />
          <div className="absolute right-0 z-20 mt-2 w-[22rem] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-abyss-900/5 bg-white shadow-xl shadow-abyss-950/10">
            <div className="flex items-center justify-between border-b border-abyss-900/5 px-4 py-3">
              <h2 className="font-display text-sm font-bold text-abyss-900">Notificaciones</h2>
              {cargando && <Loader2 className="h-3.5 w-3.5 animate-spin text-abyss-900/35" />}
            </div>

            {!alertas ? (
              <p className="px-4 py-8 text-center text-sm text-abyss-900/40">Cargando…</p>
            ) : alertas.length === 0 ? (
              <div className="flex flex-col items-center gap-1.5 px-4 py-9 text-center">
                <CheckCircle2 className="h-8 w-8 text-seafoam-500" />
                <p className="text-sm font-semibold text-abyss-900">Todo en orden</p>
                <p className="text-xs text-abyss-900/45">No hay nada que requiera tu atención ahora.</p>
              </div>
            ) : (
              <div className="max-h-[70vh] divide-y divide-abyss-900/5 overflow-y-auto">
                {alertas.map((a) => {
                  const n = NIVEL[a.nivel];
                  const Icono = n.icono;
                  return (
                    <Link
                      key={a.clave}
                      to={a.to}
                      onClick={() => setAbierto(false)}
                      className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-mist-50"
                    >
                      <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${n.fondo} ${n.texto}`}>
                        <Icono className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-abyss-900">{a.titulo}</span>
                        <span className="block text-xs text-abyss-900/55">{a.detalle}</span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
            <p className="border-t border-abyss-900/5 bg-mist-50/60 px-4 py-2 text-[11px] text-abyss-900/40">
              Se actualiza solo. Cada aviso desaparece cuando se resuelve.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
