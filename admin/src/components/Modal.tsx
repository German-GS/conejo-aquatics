import type { ReactNode } from "react";
import { X } from "lucide-react";

const ANCHO = { sm: "max-w-sm", md: "max-w-md" } as const;

const TONO = {
  marca: "bg-gradient-to-br from-ocean-700 to-turquoise-500 text-white",
  rojo: "bg-red-50 text-red-600",
  ambar: "bg-amber-50 text-amber-600",
} as const;

// Ventana modal estándar (formularios cortos): fondo, panel, encabezado con título
// (y opcionalmente ícono y subtítulo) y botón de cerrar. Los que necesitan otro
// formato (pie fijo, ancho grande, panel lateral) arman el suyo.
export function Modal({
  titulo,
  subtitulo,
  icono,
  tono = "marca",
  ancho = "md",
  capa = 50,
  onClose,
  children,
}: {
  titulo: ReactNode;
  subtitulo?: ReactNode;
  icono?: ReactNode;
  tono?: keyof typeof TONO;
  ancho?: keyof typeof ANCHO;
  // 60 para los que se abren encima de otro panel.
  capa?: 50 | 60;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className={`fixed inset-0 ${capa === 60 ? "z-[60]" : "z-50"} flex items-center justify-center bg-abyss-950/40 px-4`}
    >
      <div
        className={`max-h-[90vh] w-full ${ANCHO[ancho]} overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl`}
      >
        <div className="mb-5 flex items-center gap-2.5">
          {icono && (
            <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${TONO[tono]}`}>{icono}</span>
          )}
          <div>
            <h2 className="font-display text-lg font-bold text-abyss-900">{titulo}</h2>
            {subtitulo && <p className="text-xs text-abyss-900/50">{subtitulo}</p>}
          </div>
          <button onClick={onClose} className="ml-auto rounded-full p-1.5 text-abyss-900/40 hover:bg-mist-100">
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
