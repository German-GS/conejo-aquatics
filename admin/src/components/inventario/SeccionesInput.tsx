import { useMemo, useState } from "react";
import { X } from "lucide-react";
import type { aplanarArbol } from "@/lib/categorias";

type Opcion = ReturnType<typeof aplanarArbol>[number];

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const limpiar = (e: string) => e.replace(/^[— ]+/, "");

// Campo de secciones con tarjetas: se escribe (o se elige) y con Enter o coma se agrega la sección.
// La primera es la principal; las demás son «también aparece en».
export function SeccionesInput({
  opciones,
  ids,
  onChange,
  disabled,
  ocupado,
}: {
  opciones: Opcion[];
  ids: string[]; // [principal, ...extras]
  onChange: (ids: string[]) => void;
  disabled?: boolean;
  ocupado?: boolean;
}) {
  const [texto, setTexto] = useState("");
  const [abierto, setAbierto] = useState(false);

  const sugerencias = useMemo(() => {
    const q = normalizar(texto);
    return opciones.filter((o) => !ids.includes(o.id) && (!q || normalizar(limpiar(o.etiqueta)).includes(q))).slice(0, 8);
  }, [opciones, ids, texto]);

  function agregar(id: string) {
    onChange([...ids, id]);
    setTexto("");
  }

  // Con coma o Enter se toma la coincidencia exacta o, si no, la primera sugerencia.
  function confirmar(valor: string) {
    const q = normalizar(valor);
    if (!q) return false;
    const libres = opciones.filter((o) => !ids.includes(o.id));
    const hit = libres.find((o) => normalizar(limpiar(o.etiqueta)) === q) ?? libres.find((o) => normalizar(limpiar(o.etiqueta)).includes(q));
    if (hit) agregar(hit.id);
    return !!hit;
  }

  return (
    <div className="relative">
      <div
        className={`flex flex-wrap items-center gap-1.5 rounded-xl border border-abyss-900/10 bg-mist-50 p-2 focus-within:border-turquoise-500 focus-within:bg-white ${disabled ? "opacity-60" : ""}`}
      >
        {ids.map((id, idx) => {
          const op = opciones.find((o) => o.id === id);
          return (
            <span
              key={id}
              title={idx === 0 ? "Sección principal" : "También aparece en"}
              className={`inline-flex items-center gap-1 rounded-full py-1 pl-3 pr-1.5 text-xs font-semibold ${
                idx === 0 ? "bg-ocean-700 text-white" : "bg-ocean-700/10 text-ocean-700"
              }`}
            >
              {op ? limpiar(op.etiqueta) : "Sección"}
              {!disabled && (
                <button
                  type="button"
                  aria-label="Quitar sección"
                  onClick={() => onChange(ids.filter((x) => x !== id))}
                  className="rounded-full p-0.5 hover:bg-black/10"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          );
        })}
        <input
          value={texto}
          disabled={disabled || ocupado}
          placeholder={ids.length === 0 ? "Escribí una sección y Enter…" : "Agregar otra…"}
          onChange={(e) => {
            const v = e.target.value;
            if (v.includes(",")) {
              const partes = v.split(",");
              partes.slice(0, -1).forEach((p) => confirmar(p));
              setTexto(partes[partes.length - 1]);
            } else setTexto(v);
            setAbierto(true);
          }}
          onFocus={() => setAbierto(true)}
          onBlur={() => setTimeout(() => setAbierto(false), 120)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              confirmar(texto);
            } else if (e.key === "Backspace" && !texto && ids.length > 0) {
              onChange(ids.slice(0, -1));
            }
          }}
          className="min-w-[140px] flex-1 bg-transparent px-1.5 py-1 text-sm outline-none"
        />
      </div>
      {abierto && !disabled && sugerencias.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-abyss-900/10 bg-white py-1 shadow-lg">
          {sugerencias.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => agregar(o.id)}
                className="block w-full px-3.5 py-2 text-left text-sm text-abyss-900 hover:bg-mist-50"
              >
                {o.etiqueta}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-1.5 text-xs text-abyss-900/40">
        La primera tarjeta (oscura) es la sección principal; las demás son otros lugares donde también aparece. Separá con coma o Enter.
      </p>
    </div>
  );
}
