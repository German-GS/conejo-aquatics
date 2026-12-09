import type { MetadataRoute } from "next";

const SITIO = process.env.NEXT_PUBLIC_SITE_URL ?? "https://conejoaquatics.com";

// Las páginas privadas (pedidos, enlaces con token, carrito y panel) no deben aparecer en Google.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/carrito", "/pedido/", "/acuario/", "/entrega/", "/envio/", "/firma/"] }],
    sitemap: `${SITIO}/sitemap.xml`,
  };
}
