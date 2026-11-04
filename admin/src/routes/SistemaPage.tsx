import { useState } from "react";
import { Activity, Download, Landmark, ShieldCheck, Users } from "lucide-react";
import { EstadoSistema } from "@/components/sistema/EstadoSistema";
import { UsuariosSistema } from "@/components/sistema/UsuariosSistema";
import { CorreccionesContables } from "@/components/sistema/CorreccionesContables";
import { ExportacionesSistema } from "@/components/sistema/ExportacionesSistema";

const TABS = [
  { clave: "estado", label: "Estado del sistema", icono: Activity },
  { clave: "usuarios", label: "Accesos y sesiones", icono: Users },
  { clave: "contable", label: "Correcciones contables", icono: Landmark },
  { clave: "exportar", label: "Exportar", icono: Download },
] as const;

export default function SistemaPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]["clave"]>("estado");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-abyss-900">
          <ShieldCheck className="h-6 w-6 text-ocean-700" />
          Administración del sistema
        </h1>
        <p className="mt-1 text-sm text-abyss-900/55">
          Monitoreo, control de accesos y correcciones. Solo la ve la cuenta del sistema, y todo lo que
          se hace acá queda en la bitácora.
        </p>
      </div>

      <div className="flex max-w-full gap-1.5 overflow-x-auto rounded-full bg-mist-100 p-1 w-fit">
        {TABS.map((t) => (
          <button
            key={t.clave}
            onClick={() => setTab(t.clave)}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
              tab === t.clave ? "bg-white text-ocean-700 shadow-sm" : "text-abyss-900/55"
            }`}
          >
            <t.icono className="h-4 w-4" />
            {t.label}
          </button>
        ))}
      </div>

      {tab === "estado" && <EstadoSistema />}
      {tab === "usuarios" && <UsuariosSistema />}
      {tab === "contable" && <CorreccionesContables />}
      {tab === "exportar" && <ExportacionesSistema />}
    </div>
  );
}
