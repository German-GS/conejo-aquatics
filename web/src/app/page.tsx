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

export default async function Home() {
  // Una sola llamada acá arriba — Hero, WholesaleBanner y Footer reciben
  // el resultado por props en vez de pedirlo cada uno por su cuenta.
  const config = await publico
    .sitioConfig()
    .then((c) => ({ ...SITIO_CONFIG_DEFECTO, ...c }))
    .catch(() => SITIO_CONFIG_DEFECTO);

  return (
    <>
      {config.mostrarAvisos && <AnnouncementBar avisos={config.avisos} />}
      <Navbar sobreHero />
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
