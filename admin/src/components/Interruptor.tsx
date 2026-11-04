// Interruptor (switch) accesible: encendido = turquesa, apagado = gris.
// `bloqueado` lo deja fijo en encendido, atenuado (permisos que no se pueden quitar).
export function Interruptor({
  activo,
  onClick,
  disabled,
  bloqueado,
  etiqueta,
}: {
  activo: boolean;
  onClick?: () => void;
  disabled?: boolean;
  bloqueado?: boolean;
  etiqueta?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      aria-label={etiqueta}
      disabled={disabled || bloqueado}
      onClick={onClick}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
        activo ? (bloqueado ? "bg-ocean-700/50" : "bg-turquoise-500") : "bg-abyss-900/15"
      } ${bloqueado ? "cursor-not-allowed" : "disabled:opacity-50"}`}
    >
      <span
        className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
          activo ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}
