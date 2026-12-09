import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { publico, SITIO_CONFIG_DEFECTO } from "@/lib/api";

export const metadata = { title: "Ayuda", alternates: { canonical: "/ayuda" } };

export default async function AyudaPage() {
  const config = await publico
    .sitioConfig()
    .then((c) => ({ ...SITIO_CONFIG_DEFECTO, ...c }))
    .catch(() => SITIO_CONFIG_DEFECTO);
  const mailMayorista = `mailto:${config.email}?subject=${encodeURIComponent("Quiero una cuenta mayorista")}`;

  return (
    <>
      <Navbar />
      <main className="flex-1 bg-mist-50/60 py-12">
        <div className="mx-auto max-w-3xl space-y-10 px-5 lg:px-8">
          <h1 className="text-3xl font-bold text-abyss-900" style={{ fontFamily: "var(--font-display)" }}>
            Ayuda
          </h1>

          <Seccion id="como-comprar" titulo="Cómo comprar">
            <ol className="list-decimal space-y-2 pl-5">
              <li>
                Entrá al <Link href="/comprar" className="font-semibold text-ocean-700 hover:underline">catálogo</Link>, buscá
                lo que necesitás y agregalo al carrito.
              </li>
              <li>Revisá el carrito, dejá tu nombre y teléfono, y hacé el pedido. No necesitás crear una cuenta.</li>
              <li>Te avisamos cuando esté listo. Pagás al retirar (SINPE o transferencia) y te entregamos factura electrónica.</li>
            </ol>
            <p>Los animales vivos no se compran en línea: consultanos y te ayudamos a escoger.</p>
          </Seccion>

          <Seccion id="envios-y-retiro" titulo="Envíos y retiro">
            <p>
              Por defecto retirás en nuestro local. Algunos productos también se pueden retirar en acuarios aliados: cuando
              es así, la tarjeta del producto te deja elegir dónde. Si tu carrito mezcla puntos de retiro, se crea un pedido
              por cada uno.
            </p>
            <p>
              Para envíos escribinos o llamanos al {config.telefono} y coordinamos según tu zona.
            </p>
          </Seccion>

          <Seccion id="cuenta-mayorista" titulo="Cuenta mayorista">
            <p>
              Las cuentas mayoristas las crea Conejo directamente. Escribinos a{" "}
              <a href={mailMayorista} className="font-semibold text-ocean-700 hover:underline">
                {config.email}
              </a>{" "}
              y te contamos cómo abrirla; con ella ves precios de mayoreo y facturación a nombre de tu negocio.
            </p>
          </Seccion>

          <Seccion id="preguntas-frecuentes" titulo="Preguntas frecuentes">
            <dl className="space-y-4">
              <div>
                <dt className="font-semibold text-abyss-900">¿Tengo que pagar al hacer el pedido?</dt>
                <dd>No. El pago se hace al retirar.</dd>
              </div>
              <div>
                <dt className="font-semibold text-abyss-900">¿Mi pedido queda apartado?</dt>
                <dd>Sí, la mercancía queda reservada para vos hasta que la retirás.</dd>
              </div>
              <div>
                <dt className="font-semibold text-abyss-900">¿Cómo sé cuándo está listo?</dt>
                <dd>Te contactamos al teléfono que dejaste, y podés ver el estado en el enlace de tu pedido.</dd>
              </div>
              <div>
                <dt className="font-semibold text-abyss-900">¿Dónde me contacto con ustedes?</dt>
                <dd>
                  Al {config.telefono} o a {config.email}.
                </dd>
              </div>
            </dl>
          </Seccion>
        </div>
      </main>
      <Footer config={config} />
    </>
  );
}

function Seccion({ id, titulo, children }: { id: string; titulo: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-28 space-y-3 rounded-2xl bg-white p-6 text-sm leading-relaxed text-abyss-900/75 ring-1 ring-abyss-900/5">
      <h2 className="text-xl font-bold text-abyss-900" style={{ fontFamily: "var(--font-display)" }}>
        {titulo}
      </h2>
      {children}
    </section>
  );
}
