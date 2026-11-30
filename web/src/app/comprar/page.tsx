import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ComprarTienda } from "@/components/tienda/ComprarTienda";
import { publico, SITIO_CONFIG_DEFECTO } from "@/lib/api";

export default async function ComprarPage() {
  const [productos, puntos, config] = await Promise.all([
    publico.productos().catch(() => []),
    publico.puntosRetiro().catch(() => []),
    publico.sitioConfig().catch(() => SITIO_CONFIG_DEFECTO),
  ]);

  return (
    <>
      <Navbar />
      <main className="flex-1 bg-mist-50/60 py-12">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <ComprarTienda productos={productos} puntos={puntos} />
        </div>
      </main>
      <Footer config={config} />
    </>
  );
}
