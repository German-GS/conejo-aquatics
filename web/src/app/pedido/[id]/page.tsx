import Link from "next/link";
import { notFound } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { formatColones } from "@/lib/format";
import { publico, SITIO_CONFIG_DEFECTO, type EtapaPedidoPublica } from "@/lib/api";

const ETAPA_TEXTO: Record<EtapaPedidoPublica, string> = {
  recibido: "Recibido. Lo estamos preparando.",
  preparacion: "Lo estamos preparando.",
  listo_envio: "Listo para retirar en el punto indicado.",
  en_camino: "En camino.",
  enviado: "Enviado.",
  confirmado: "Entregado. ¡Gracias por tu compra!",
  cancelado: "Cancelado.",
};

export default async function PedidoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [pedido, config] = await Promise.all([
    publico.pedido(id).catch(() => null),
    publico.sitioConfig().catch(() => SITIO_CONFIG_DEFECTO),
  ]);
  if (!pedido) notFound();

  return (
    <>
      <Navbar />
      <main className="flex-1 bg-mist-50/60 py-12">
        <div className="mx-auto max-w-2xl space-y-6 px-5 lg:px-8">
          <div className="rounded-2xl bg-white p-6 ring-1 ring-abyss-900/5">
            <p className="text-sm text-abyss-900/55">Pedido N.° {pedido.numero}</p>
            <h1 className="mt-1 text-2xl font-bold text-abyss-900" style={{ fontFamily: "var(--font-display)" }}>
              {ETAPA_TEXTO[pedido.etapa ?? "recibido"]}
            </h1>
            <div className="mt-5 rounded-xl bg-mist-50 p-4 text-sm">
              <p className="font-semibold text-abyss-900">Retiro en {pedido.ubicacion.nombre}</p>
              {pedido.ubicacion.direccion && <p className="text-abyss-900/65">{pedido.ubicacion.direccion}</p>}
            </div>
          </div>

          <div className="rounded-2xl bg-white p-6 ring-1 ring-abyss-900/5">
            <ul className="divide-y divide-abyss-900/5">
              {pedido.lineas.map((l) => (
                <li key={l.nombre + l.cantidad} className="flex justify-between py-3 text-sm">
                  <span className="text-abyss-900">
                    {l.cantidad} × {l.nombre}
                  </span>
                  <span className="font-semibold">{formatColones(Number(l.subtotal))}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex justify-between border-t border-abyss-900/10 pt-4 text-base font-bold text-abyss-900">
              <span>Total a pagar al retirar</span>
              <span>{formatColones(Number(pedido.total))}</span>
            </div>
          </div>

          <p className="text-center text-sm text-abyss-900/60">
            ¿Tenés dudas? Escribinos al {config.telefono}.{" "}
            <Link href="/comprar" className="font-semibold text-ocean-700 underline-offset-4 hover:underline">
              Seguir comprando
            </Link>
          </p>
        </div>
      </main>
      <Footer config={config} />
    </>
  );
}
