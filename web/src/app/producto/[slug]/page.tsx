import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { formatColones } from "@/lib/format";
import { publico, rutaProducto, urlImagen, SITIO_CONFIG_DEFECTO, type ProductoPublico } from "@/lib/api";
import { buscarNodo } from "@/lib/categorias";

const SITIO = process.env.NEXT_PUBLIC_SITE_URL ?? "https://conejoaquatics.com";

// El id (uuid) son los últimos 36 caracteres de la dirección; lo anterior es el nombre y no se usa para buscar.
function idDe(slug: string): string | null {
  const m = slug.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);
  return m ? m[1] : null;
}

async function cargar(slug: string): Promise<ProductoPublico | null> {
  const id = idDe(slug);
  return id ? publico.producto(id).catch(() => null) : null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = await cargar(slug);
  if (!p) return { title: "Producto no encontrado", robots: { index: false } };
  const descripcion =
    p.descripcion?.trim() ||
    `${p.marca ? `${p.marca.nombre} ` : ""}${p.nombre} en Conejo Aquatics, Costa Rica. Comprá en línea y retirá en tienda.`;
  const foto = urlImagen(p.imagenUrl);
  return {
    title: p.marca && !p.nombre.toLowerCase().includes(p.marca.nombre.toLowerCase()) ? `${p.marca.nombre} ${p.nombre}` : p.nombre,
    description: descripcion.slice(0, 160),
    alternates: { canonical: rutaProducto(p) },
    openGraph: { type: "website", title: p.nombre, description: descripcion.slice(0, 200), images: foto ? [{ url: foto }] : undefined },
  };
}

export default async function ProductoPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [p, config, arbol] = await Promise.all([
    cargar(slug),
    publico.sitioConfig().catch(() => SITIO_CONFIG_DEFECTO),
    publico.categorias().catch(() => []),
  ]);
  if (!p) notFound();
  // Si el nombre de la dirección quedó viejo (se renombró el producto), se lleva a la dirección actual.
  const ruta = rutaProducto(p);
  if (decodeURIComponent(slug) !== ruta.replace("/producto/", "")) permanentRedirect(ruta);

  const foto = urlImagen(p.imagenUrl);
  const disponible = p.stock > 0 || p.tipo === "animal_vivo";
  const categoria = p.categoria ? (buscarNodo(arbol, p.categoria.id) ?? p.categoria) : null;
  const miga = [
    { nombre: "Inicio", url: `${SITIO}/` },
    { nombre: "Tienda", url: `${SITIO}/comprar` },
    ...(categoria ? [{ nombre: categoria.nombre, url: `${SITIO}/comprar?categoria=${categoria.id}` }] : []),
    { nombre: p.nombre, url: `${SITIO}${ruta}` },
  ];

  // Datos estructurados para Google: el producto con su precio y disponibilidad, y la ruta de navegación.
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: p.nombre,
      description: p.descripcion || undefined,
      image: foto ? [foto] : undefined,
      brand: p.marca ? { "@type": "Brand", name: p.marca.nombre } : undefined,
      category: p.categoria?.nombre,
      url: `${SITIO}${ruta}`,
      offers: {
        "@type": "Offer",
        priceCurrency: "CRC",
        price: Number(p.precioDetalle),
        availability: disponible ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
        url: `${SITIO}${ruta}`,
        seller: { "@type": "Organization", name: "Conejo Aquatics" },
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: miga.map((m, i) => ({ "@type": "ListItem", position: i + 1, name: m.nombre, item: m.url })),
    },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Navbar />
      <main className="flex-1 bg-mist-50/60 py-10">
        <div className="mx-auto max-w-5xl px-5 lg:px-8">
          <nav aria-label="Ruta" className="mb-6 flex flex-wrap items-center gap-1.5 text-sm text-abyss-900/55">
            <Link href="/" className="hover:text-ocean-700">Inicio</Link> <span>/</span>
            <Link href="/comprar" className="hover:text-ocean-700">Tienda</Link>
            {categoria && (
              <>
                <span>/</span>
                <Link href={`/comprar?categoria=${categoria.id}`} className="hover:text-ocean-700">{categoria.nombre}</Link>
              </>
            )}
          </nav>

          <div className="grid gap-8 md:grid-cols-2">
            <div className="flex aspect-square items-center justify-center overflow-hidden rounded-3xl bg-white ring-1 ring-abyss-900/5">
              {foto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={foto} alt={p.nombre} className="h-full w-full object-contain" />
              ) : (
                <span className="text-7xl">{p.tipo === "animal_vivo" ? "🐠" : "📦"}</span>
              )}
            </div>

            <div>
              {p.marca && (
                <Link href={`/comprar?marca=${p.marca.slug}`} className="text-sm font-semibold uppercase tracking-wide text-ocean-700 hover:underline">
                  {p.marca.nombre}
                </Link>
              )}
              <h1 className="mt-1 text-3xl font-bold text-abyss-900" style={{ fontFamily: "var(--font-display)" }}>
                {p.nombre}
              </h1>
              <p className="mt-4 text-3xl font-bold text-ocean-700">{formatColones(Number(p.precioDetalle))}</p>
              <p className="mt-3">
                {disponible ? (
                  <span className="inline-block rounded-full bg-seafoam-50 px-3 py-1 text-sm font-semibold text-seafoam-600">
                    {p.tipo === "animal_vivo" ? "Consultá disponibilidad" : "Disponible"}
                  </span>
                ) : (
                  <span className="inline-block rounded-full bg-red-50 px-3 py-1 text-sm font-bold uppercase tracking-wide text-red-600">Fuera de stock</span>
                )}
              </p>
              {p.descripcion && <p className="mt-5 whitespace-pre-line text-abyss-900/70">{p.descripcion}</p>}

              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href={`/comprar?q=${encodeURIComponent(p.nombre)}`}
                  className="rounded-full bg-gradient-to-r from-ocean-700 to-turquoise-500 px-6 py-3 text-sm font-semibold text-white shadow-md shadow-turquoise-500/20"
                >
                  Comprar en línea
                </Link>
                <Link href="/ayuda" className="rounded-full px-6 py-3 text-sm font-semibold text-abyss-900/70 ring-1 ring-abyss-900/10 hover:bg-white">
                  Cómo comprar
                </Link>
              </div>
              <p className="mt-4 text-sm text-abyss-900/50">Retirás en nuestro local y pagás al retirar.</p>
              {p.ventaMayoreo !== false && (
                <p className="mt-1 text-sm text-abyss-900/50">
                  ¿Negocio o distribuidor? Este producto se vende también <Link href="/#mayoreo" className="font-semibold text-ocean-700 hover:underline">al por mayor</Link>.
                </p>
              )}
            </div>
          </div>
        </div>
      </main>
      <Footer config={config} />
    </>
  );
}
