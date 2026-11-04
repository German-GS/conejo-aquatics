import { useEffect, useState } from "react";

// Pantalla de «Sistema en mantenimiento». Aparece cuando el servidor responde 503 con código MANTENIMIENTO (lo
// prende el administrador desde el Panel Conejo). El evento lo lanza lib/api.ts.
export function AvisoMantenimiento() {
  const [mensaje, setMensaje] = useState("");

  useEffect(() => {
    const alAviso = (e: Event) => setMensaje((e as CustomEvent<string>).detail || "El sistema está en mantenimiento.");
    window.addEventListener("mantenimiento", alAviso);
    return () => window.removeEventListener("mantenimiento", alAviso);
  }, []);

  if (!mensaje) return null;
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/85 px-4" role="alertdialog" aria-modal="true" aria-labelledby="mant-titulo">
      <div className="w-full max-w-sm rounded-xl bg-white p-6 text-center shadow-xl">
        <p id="mant-titulo" className="mb-2 text-xl font-bold text-slate-900">Sistema en mantenimiento</p>
        <p className="mb-4 text-slate-600">{mensaje}</p>
        <button type="button" className="w-full rounded-lg bg-slate-900 px-3 py-2 font-semibold text-white" onClick={() => window.location.reload()}>
          Reintentar
        </button>
      </div>
    </div>
  );
}
