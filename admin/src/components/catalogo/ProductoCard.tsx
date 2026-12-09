import { useState } from "react";
import { Boxes, ImageOff, Star } from "lucide-react";
import { API_URL } from "@/lib/api";
import { formatColones } from "@/lib/format";
import { TIPO_ITEM_LABELS, type InventarioItem } from "@/lib/inventario";

export function ProductoCard({
  item,
  onClick,
  fotoPerdida = false,
}: {
  item: InventarioItem;
  onClick: () => void;
  // El servidor ya sabe que el archivo de la foto no existe.
  fotoPerdida?: boolean;
}) {
  // Si la imagen no carga (404), en vez del ícono roto del navegador con el
  // nombre encima se muestra un aviso claro.
  // Se guarda CUÁL foto falló (no un sí/no): si se sube otra, la tarjeta vuelve a intentar con la nueva.
  const [urlFallida, setUrlFallida] = useState<string | null>(null);
  const mostrarFoto = !!item.imagenUrl && !fotoPerdida && urlFallida !== item.imagenUrl;

  return (
    <button
      onClick={onClick}
      className="group flex flex-col overflow-hidden rounded-2xl border border-abyss-900/5 bg-white text-left shadow-sm transition-shadow hover:shadow-md"
    >
      <div className="relative aspect-square w-full overflow-hidden bg-mist-50">
        {mostrarFoto ? (
          <img
            src={`${API_URL}${item.imagenUrl}`}
            alt=""
            onError={() => setUrlFallida(item.imagenUrl)}
            className="h-full w-full object-cover transition-transform group-hover:scale-105"
          />
        ) : item.imagenUrl ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-amber-600/70">
            <ImageOff className="h-9 w-9" />
            <span className="text-[11px] font-semibold">Falta la foto</span>
          </div>
        ) : (
          <div className="flex h-full w-full items-center justify-center text-abyss-900/20">
            <Boxes className="h-10 w-10" />
          </div>
        )}
        {item.destacado && (
          <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-white shadow">
            <Star className="h-3.5 w-3.5 text-amber-400" fill="currentColor" />
          </span>
        )}
        {item.stock === 0 && (
          <span className="absolute left-2 top-2 rounded-full bg-abyss-950/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
            Sin stock
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-3.5">
        <span
          className={`w-fit rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
            item.tipo === "animal_vivo"
              ? "bg-seafoam-500/10 text-seafoam-600"
              : "bg-ocean-700/10 text-ocean-700"
          }`}
        >
          {TIPO_ITEM_LABELS[item.tipo]}
        </span>

        <p className="text-sm font-semibold leading-snug text-abyss-900">
          {item.nombre}
        </p>
        {item.codigo && (
          <p className="text-xs text-abyss-900/40">{item.codigo}</p>
        )}

        <div className="mt-auto flex items-end justify-between pt-2">
          <div>
            <p className="text-sm font-bold text-abyss-900">
              {formatColones(Number(item.precioDetalle))}
            </p>
            <p className="text-xs text-abyss-900/45">
              {item.ventaMayoreo === false ? "Sin venta al por mayor" : `${formatColones(Number(item.precioMayoreo))} mayoreo`}
            </p>
          </div>
          <p
            className={`text-xs font-semibold ${
              item.stock === 0 ? "text-red-500" : "text-abyss-900/60"
            }`}
          >
            {item.stock}
            {item.unidadMedida !== "unidad" && ` ${item.unidadMedida}`}
          </p>
        </div>
      </div>
    </button>
  );
}
