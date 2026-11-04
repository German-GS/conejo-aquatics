import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, Pencil } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatColones } from "@/lib/format";

type Pendiente = {
  id: string;
  nombre: string;
  codigo: string | null;
  stock: number;
  precioDetalle: string;
  precioMayoreo: string;
  costoUnitario: string | null;
};

// Productos con el mayoreo igual al detalle (precio sin definir bien). Cada uno
// lleva directo a editarlo: ahí se carga el costo y se baja el mayoreo.
export function ProductosPendientes() {
  const { tienePermiso } = useAuth();
  const [lista, setLista] = useState<Pendiente[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<Pendiente[]>("/contabilidad/productos-pendientes")
      .then(setLista)
      .catch((err) => setError(err instanceof ApiError ? err.message : "No se pudo cargar la lista."));
  }, []);

  function destino(p: Pendiente): string {
    if (tienePermiso("inventario.editar")) return `/inventario?editar=${p.id}`;
    if (tienePermiso("inventario.ver")) return `/inventario?abrir=${p.id}`;
    return `/catalogo?buscar=${encodeURIComponent(p.nombre)}`;
  }

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!lista) {
    return (
      <p className="flex items-center gap-2 py-3 text-sm text-abyss-900/45">
        <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
      </p>
    );
  }
  if (lista.length === 0) return <p className="py-3 text-sm text-seafoam-600">✓ Ya no queda ninguno.</p>;

  return (
    <div className="overflow-hidden rounded-xl border border-amber-200/80 bg-white">
      <div className="divide-y divide-abyss-900/5">
        {lista.map((p) => {
          const sinCosto = !(Number(p.costoUnitario) > 0);
          return (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-abyss-900">
                  {p.nombre}
                  {p.codigo && <span className="ml-1.5 text-xs font-normal text-abyss-900/40">· {p.codigo}</span>}
                </p>
                <p className="text-xs text-abyss-900/55">
                  Detalle y mayoreo: <strong>{formatColones(Number(p.precioDetalle))}</strong> ·{" "}
                  {sinCosto ? (
                    <span className="font-semibold text-red-600">sin costo cargado</span>
                  ) : (
                    <>costo {formatColones(Number(p.costoUnitario))}</>
                  )}{" "}
                  · stock {p.stock}
                </p>
              </div>
              <Link
                to={destino(p)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-amber-600"
              >
                <Pencil className="h-3.5 w-3.5" />
                Corregir
              </Link>
            </div>
          );
        })}
      </div>
    </div>
  );
}
