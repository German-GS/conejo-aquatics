import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { CarritoCheckout } from "@/components/tienda/CarritoCheckout";
import { publico, SITIO_CONFIG_DEFECTO } from "@/lib/api";

export default async function CarritoPage() {
  const [puntos, config] = await Promise.all([
    publico.puntosRetiro().catch(() => []),
    publico.sitioConfig().catch(() => SITIO_CONFIG_DEFECTO),
  ]);

  return (
    <>
      <Navbar />
      <main className="flex-1 bg-mist-50/60 py-12">
        <div className="mx-auto max-w-5xl px-5 lg:px-8">
          <CarritoCheckout puntos={puntos} />
        </div>
      </main>
      <Footer config={config} />
    </>
  );
}
