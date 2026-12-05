import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Link } from "react-router-dom";
import { alertasDashboard, type Alerta } from "@/lib/seguimiento";

const MAX_VISIBLES = 6;

// Alertas operativas: pedidos atorados, firmas pendientes, liquidaciones por vencer y saldos altos.
export function AlertasDashboard() {
  const [alertas, setAlertas] = useState<Alerta[] | null>(null);

  useEffect(() => {
    alertasDashboard().then(setAlertas).catch(() => setAlertas([]));
  }, []);

  if (!alertas) return null;

  if (alertas.length === 0) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/60 px-5 py-3.5 text-sm text-emerald-800">
        <CheckCircle2 className="h-4 w-4" />
        Sin alertas: todos los pedidos van al día.
      </div>
    );
  }

  const altas = alertas.filter((a) => a.nivel === "alta").length;
  return (
    <div className={`rounded-2xl border p-5 shadow-sm ${altas > 0 ? "border-red-200 bg-red-50/60" : "border-amber-200 bg-amber-50/70"}`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className={`flex items-center gap-2 font-display text-base font-bold ${altas > 0 ? "text-red-800" : "text-amber-900"}`}>
          <AlertTriangle className="h-4 w-4" />
          Alertas
          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${altas > 0 ? "bg-red-200/70" : "bg-amber-200/70"}`}>{alertas.length}</span>
        </h2>
        <Link to="/seguimiento" className="text-xs font-semibold text-ocean-700 hover:underline">
          Ver pedidos →
        </Link>
      </div>
      <div className="mt-3 divide-y divide-abyss-900/5">
        {alertas.slice(0, MAX_VISIBLES).map((a) => (
          <Link key={a.clave} to={a.ruta} className="flex items-start justify-between gap-3 py-2.5 hover:bg-white/50">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-abyss-900">{a.titulo}</p>
              <p className="text-xs text-abyss-900/65">{a.detalle}</p>
            </div>
            <span className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${a.nivel === "alta" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"}`}>
              {a.nivel === "alta" ? "Urgente" : "Revisar"}
            </span>
          </Link>
        ))}
      </div>
      {alertas.length > MAX_VISIBLES && <p className="mt-2 text-xs text-abyss-900/60">y {alertas.length - MAX_VISIBLES} más…</p>}
    </div>
  );
}
