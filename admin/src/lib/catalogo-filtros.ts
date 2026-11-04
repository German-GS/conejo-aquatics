import type { InventarioItem, TipoItem } from "@/lib/inventario";

export type Disponibilidad = "todos" | "con_stock" | "sin_stock";
export type Orden = "nombre" | "precio_asc" | "precio_desc" | "stock_desc" | "recientes";

export type FiltrosCatalogo = {
  busqueda: string;
  tipo: TipoItem | "todos";
  disponibilidad: Disponibilidad;
  soloDestacados: boolean;
  // Productos sin foto o con la foto perdida (para ir reponiéndolas).
  sinFoto: boolean;
  // Precio al detalle igual al de mayoreo (valor provisional a corregir).
  precioProvisional: boolean;
  orden: Orden;
};

export const FILTROS_INICIALES: FiltrosCatalogo = {
  busqueda: "",
  tipo: "todos",
  disponibilidad: "todos",
  soloDestacados: false,
  sinFoto: false,
  precioProvisional: false,
  orden: "nombre",
};

export const ORDEN_LABELS: Record<Orden, string> = {
  nombre: "Nombre (A–Z)",
  precio_asc: "Precio: menor a mayor",
  precio_desc: "Precio: mayor a menor",
  stock_desc: "Más stock primero",
  recientes: "Más recientes",
};

// Búsqueda sin distinguir mayúsculas ni tildes ("camaron" encuentra "Camarón").
function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

export function hayFiltrosActivos(f: FiltrosCatalogo): boolean {
  return (
    f.busqueda.trim() !== "" ||
    f.tipo !== "todos" ||
    f.disponibilidad !== "todos" ||
    f.soloDestacados ||
    f.sinFoto ||
    f.precioProvisional
  );
}

export function aplicarFiltros(
  items: InventarioItem[],
  f: FiltrosCatalogo,
  fotosPerdidas: Set<string> = new Set(),
): InventarioItem[] {
  const termino = normalizar(f.busqueda);
  const resultado = items.filter((item) => {
    if (termino) {
      const pajar = normalizar(
        `${item.nombre} ${item.codigo ?? ""} ${item.descripcion ?? ""} ${item.categoria?.nombre ?? ""}`,
      );
      if (!pajar.includes(termino)) return false;
    }
    if (f.tipo !== "todos" && item.tipo !== f.tipo) return false;
    if (f.disponibilidad === "con_stock" && item.stock <= 0) return false;
    if (f.disponibilidad === "sin_stock" && item.stock > 0) return false;
    if (f.soloDestacados && !item.destacado) return false;
    if (f.sinFoto && item.imagenUrl && !fotosPerdidas.has(item.id)) return false;
    if (f.precioProvisional && !(Number(item.precioDetalle) === Number(item.precioMayoreo) && Number(item.precioMayoreo) > 0)) {
      return false;
    }
    return true;
  });

  const precio = (i: InventarioItem) => Number(i.precioDetalle);
  switch (f.orden) {
    case "precio_asc":
      return resultado.sort((a, b) => precio(a) - precio(b));
    case "precio_desc":
      return resultado.sort((a, b) => precio(b) - precio(a));
    case "stock_desc":
      return resultado.sort((a, b) => b.stock - a.stock);
    case "recientes":
      return resultado.sort((a, b) => b.creadoEn.localeCompare(a.creadoEn));
    default:
      return resultado.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  }
}
