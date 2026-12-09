import type { MetadataRoute } from "next";
import { publico, rutaProducto, type NodoCategoria } from "@/lib/api";

const SITIO = process.env.NEXT_PUBLIC_SITE_URL ?? "https://conejoaquatics.com";
export const revalidate = 3600;

function aplanar(nodos: NodoCategoria[]): NodoCategoria[] {
  return nodos.flatMap((n) => [n, ...aplanar(n.hijos)]);
}

// Portada, tienda, ayuda y una entrada por cada categoría del menú.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [categorias, marcas, productos] = await Promise.all([
    publico.categorias().catch(() => []),
    publico.marcas().catch(() => []),
    publico.productos().catch(() => []),
  ]);
  return [
    { url: `${SITIO}/`, changeFrequency: "daily", priority: 1 },
    { url: `${SITIO}/comprar`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITIO}/ayuda`, changeFrequency: "monthly", priority: 0.4 },
    ...aplanar(categorias).map((c) => ({
      url: `${SITIO}/comprar?categoria=${c.id}`,
      changeFrequency: "daily" as const,
      priority: 0.7,
    })),
    ...marcas.map((m) => ({
      url: `${SITIO}/comprar?marca=${m.slug}`,
      changeFrequency: "daily" as const,
      priority: 0.6,
    })),
    ...productos.map((p) => ({
      url: `${SITIO}${rutaProducto(p)}`,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
