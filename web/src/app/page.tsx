import { AnnouncementBar } from "@/components/AnnouncementBar";
import { Navbar } from "@/components/Navbar";
import { Hero } from "@/components/Hero";
import { Categories } from "@/components/Categories";
import { FeaturedProducts } from "@/components/FeaturedProducts";
import { AguaSecciones } from "@/components/AguaSecciones";
import { ValueProps } from "@/components/ValueProps";
import { WholesaleBanner } from "@/components/WholesaleBanner";
import { Footer } from "@/components/Footer";
import { publico, SITIO_CONFIG_DEFECTO } from "@/lib/api";

export const metadata = { alternates: { canonical: "/" } };

// Los datos de contacto de fábrica («+506 0000-0000», etc.) no se mandan a Google: solo los que el negocio ya personalizó.
const datoReal = (valor: string | null | undefined, defecto: string) => (valor && valor.trim() && valor.trim() !== defecto ? valor.trim() : undefined);

export default async function Home() {
  // Una sola llamada acá arriba — Hero, WholesaleBanner y Footer reciben
  // el resultado por props en vez de pedirlo cada uno por su cuenta.
  const config = await publico
    .sitioConfig()
    .then((c) => ({ ...SITIO_CONFIG_DEFECTO, ...c }))
    .catch(() => SITIO_CONFIG_DEFECTO);

  // Con fotos de diseño propio (sin texto encima) el menú va sólido debajo, no sobre la foto.
  const soloImagen = config.heroImagenes.length > 0 && !config.heroMostrarTexto;

  // Ficha del negocio para Google (búsquedas locales): nombre, dirección, teléfono y redes. Solo con datos reales de la configuración.
  const sitio = process.env.NEXT_PUBLIC_SITE_URL ?? "https://conejoaquatics.com";
  const negocio = {
    "@context": "https://schema.org",
    "@type": "PetStore",
    name: "Conejo Aquatics",
    url: sitio,
    logo: `${sitio}/icon.png`,
    image: `${sitio}/icon.png`,
    description: "Acuario en Costa Rica: peces, plantas acuáticas, alimento y equipo. Venta al detalle y al por mayor.",
    telephone: datoReal(config.telefono, SITIO_CONFIG_DEFECTO.telefono),
    email: datoReal(config.email, SITIO_CONFIG_DEFECTO.email),
    address: datoReal(config.direccion, SITIO_CONFIG_DEFECTO.direccion) ? { "@type": "PostalAddress", streetAddress: config.direccion, addressCountry: "CR" } : undefined,
    areaServed: { "@type": "Country", name: "Costa Rica" },
    sameAs: [config.instagramUrl, config.facebookUrl].filter(Boolean),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(negocio).replace(/</g, "\\u003c") }} />
      {config.mostrarAvisos && <AnnouncementBar avisos={config.avisos} />}
      <Navbar sobreHero={!soloImagen} />
      <main className="flex-1">
        <Hero config={config} />
        {config.mostrarCategorias && <Categories />}
        {config.mostrarDestacados && <FeaturedProducts titulo={config.destacadosTitulo} />}
        <AguaSecciones config={config} />
        {config.mostrarBeneficios && <ValueProps />}
        {config.mostrarMayoreo && <WholesaleBanner config={config} />}
      </main>
      <Footer config={config} />
    </>
  );
}
