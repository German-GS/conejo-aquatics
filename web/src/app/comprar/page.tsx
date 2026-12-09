import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import type { Metadata } from "next";
import { ComprarTienda } from "@/components/tienda/ComprarTienda";
import { publico, SITIO_CONFIG_DEFECTO } from "@/lib/api";
import { buscarNodo, hermanasDe, idsConDescendientes, perteneceA } from "@/lib/categorias";

type Busqueda = { categoria?: string; q?: string };

// Título y descripción propios por categoría; las búsquedas libres no se indexan (evita páginas casi iguales).
export async function generateMetadata({ searchParams }: { searchParams: Promise<Busqueda> }): Promise<Metadata> {
  const { categoria, q } = await searchParams;
  const arbol = await publico.categorias().catch(() => []);
  const nodo = categoria ? buscarNodo(arbol, categoria) : undefined;
  if (nodo) {
    return {
      title: `${nodo.nombre} — Comprar en línea`,
      description: `${nodo.nombre} para tu acuario en Costa Rica. Comprá en línea en Conejo Aquatics y retirá en tienda.`,
      alternates: { canonical: `/comprar?categoria=${nodo.id}` },
    };
  }
  return {
    title: "Comprar en línea — peces, plantas, alimento y equipo",
    description: "Catálogo de Conejo Aquatics: peces, plantas acuáticas, alimento y equipo para acuarios en Costa Rica. Comprá en línea y retirá en tienda.",
    alternates: { canonical: "/comprar" },
    robots: q || categoria ? { index: false, follow: true } : undefined,
  };
}

export default async function ComprarPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const { categoria, q } = await searchParams;
  const [todos, puntos, config, arbol] = await Promise.all([
    publico.productos().catch(() => []),
    publico.puntosRetiro().catch(() => []),
    publico.sitioConfig().catch(() => SITIO_CONFIG_DEFECTO),
    publico.categorias().catch(() => []),
  ]);

  // Con ?categoria=<id> se muestran los productos de esa categoría y de las que cuelgan de ella.
  const nodo = categoria ? buscarNodo(arbol, categoria) : undefined;
  const ids = nodo ? idsConDescendientes(nodo) : null;
  const productos = ids ? todos.filter((p) => perteneceA(p, ids)) : todos;

  // Atajos de categoría: las hijas de la elegida (o sus hermanas si no tiene) y, sin filtro, las de primer nivel.
  const atajos = nodo ? (nodo.hijos.length > 0 ? nodo.hijos : hermanasDe(arbol, nodo.id)) : arbol;

  return (
    <>
      <Navbar />
      <main className="flex-1 bg-mist-50/60 py-12">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <ComprarTienda
            productos={productos.map((p) => ({
              id: p.id,
              nombre: p.nombre,
              descripcion: p.descripcion ?? null,
              tipo: p.tipo,
              precioDetalle: p.precioDetalle,
              imagenUrl: p.imagenUrl,
              retiroConsignacion: p.retiroConsignacion,
            }))} puntos={puntos} filtroNombre={nodo?.nombre}
            categoriaActiva={nodo?.id}
            busquedaInicial={q ?? ""}
            ocultarAgotados={config.ocultarAgotados}
            atajos={atajos.map((a) => ({ id: a.id, nombre: a.nombre }))}
          />
        </div>
      </main>
      <Footer config={config} />
    </>
  );
}
