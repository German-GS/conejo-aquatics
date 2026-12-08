"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { publico, type ProductoPublico } from "@/lib/api";
import { TarjetaProducto } from "@/components/TarjetaProducto";

export function FeaturedProducts({ titulo }: { titulo: string }) {
  const [productos, setProductos] = useState<ProductoPublico[] | null>(null);

  useEffect(() => {
    publico
      .destacados()
      .then(setProductos)
      .catch(() => setProductos([]));
  }, []);

  if (productos !== null && productos.length === 0) return null;

  return (
    <section id="catalogo" className="bg-mist-50/60 py-20">
      <div className="mx-auto max-w-7xl px-5 lg:px-8">
        <div className="mb-12 flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-turquoise-500 to-violeta-400 text-white">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-semibold uppercase tracking-wider text-ocean-700">
              Recién llegados
            </p>
            <h2
              className="text-3xl font-bold text-abyss-900 sm:text-4xl"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {titulo}
            </h2>
          </div>
        </div>

        {/* Centrados y con el mismo espacio sin importar cuántos haya: cada tarjeta mide lo mismo y la fila se centra. */}
        <div className="flex flex-wrap justify-center gap-5">
          {(productos ? [...productos].sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0)) : Array.from<undefined>({ length: 6 })).map(
            (producto, i) => (
              <div
                key={producto?.id ?? i}
                className="flex w-[calc((100%-1.25rem)/2)] sm:w-[calc((100%-2.5rem)/3)] lg:w-[calc((100%-6.25rem)/6)]"
              >
                <TarjetaProducto producto={producto} indice={i} />
              </div>
            ),
          )}
        </div>
      </div>
    </section>
  );
}
