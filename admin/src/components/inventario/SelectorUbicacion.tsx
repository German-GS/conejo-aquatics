import { inputClase } from "@/lib/estilos";
import type { Ubicacion } from "@/lib/ubicaciones";

// Selector de ubicación: solo ofrece las activas. La principal queda primera.
export function SelectorUbicacion({
  ubicaciones,
  value,
  onChange,
  etiqueta = "Ubicación",
  excluirId,
  disabled,
}: {
  ubicaciones: Ubicacion[];
  value: string;
  onChange: (id: string) => void;
  etiqueta?: string;
  excluirId?: string;
  disabled?: boolean;
}) {
  const opciones = ubicaciones.filter((u) => u.activa && u.id !== excluirId);
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">{etiqueta}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className={`${inputClase} appearance-none`}
      >
        {opciones.map((u) => (
          <option key={u.id} value={u.id}>
            {u.nombre}
            {u.tipo === "consignataria" ? " (consignación)" : ""}
          </option>
        ))}
      </select>
    </div>
  );
}
