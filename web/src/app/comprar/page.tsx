import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ComprarTienda } from "@/components/tienda/ComprarTienda";
import { publico, SITIO_CONFIG_DEFECTO } from "@/lib/api";
import { buscarNodo, hermanasDe, idsConDescendientes, perteneceA } from "@/lib/categorias";

export default async function ComprarPage({ searchParams }: { searchParams: Promise<{ categoria?: string; q?: string }> }) {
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
          <ComprarTienda productos={productos} puntos={puntos} filtroNombre={nodo?.nombre}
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
