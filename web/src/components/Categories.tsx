"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, ChevronRight, Droplets, Package, Tags, Waves, Wrench } from "lucide-react";
import { publico, type NodoCategoria } from "@/lib/api";

const MAX_HIJAS = 6;

// Cada sección principal del catálogo es una tarjeta con sus categorías dentro. Agua dulce usa su
// paleta verde azulada (tema-dulce); las demás, la azul-violeta de la marca.
function estiloDe(nombre: string) {
  if (/dulce/i.test(nombre)) return { Icono: Droplets, tema: "tema-dulce" };
  if (/salad|marin/i.test(nombre)) return { Icono: Waves, tema: "" };
  if (/equipo/i.test(nombre)) return { Icono: Wrench, tema: "" };
  if (/mercanc|general/i.test(nombre)) return { Icono: Package, tema: "" };
  return { Icono: Tags, tema: "" };
}

export function Categories() {
  const [secciones, setSecciones] = useState<NodoCategoria[] | null>(null);

  useEffect(() => {
    publico
      .categorias()
      .then(setSecciones)
      .catch(() => setSecciones([]));
  }, []);

  if (secciones !== null && secciones.length === 0) return null;

  return (
    <section id="categorias" className="mx-auto max-w-7xl px-5 py-16 lg:px-8 lg:py-20">
      <div className="mb-8 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-ocean-700">Categorías</p>
          <h2
            className="mt-2 text-3xl font-bold text-abyss-900 sm:text-4xl"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Encontrá lo que tu acuario necesita
          </h2>
        </div>
        <Link href="/comprar" className="text-sm font-semibold text-ocean-700 underline-offset-4 hover:underline">
          Ver catálogo completo →
        </Link>
      </div>

      {/* En celular se desliza de lado; desde tablet es una rejilla. Mismo contenido en los dos. */}
      <div className="-mx-5 flex snap-x gap-4 overflow-x-auto px-5 pb-3 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4 [&::-webkit-scrollbar]:hidden">
        {(secciones ?? Array.from<undefined>({ length: 4 })).map((seccion, i) => {
          if (!seccion) {
            return <div key={i} className="h-56 min-w-[78%] animate-pulse rounded-2xl bg-mist-100 sm:min-w-0" />;
          }
          const { Icono, tema } = estiloDe(seccion.nombre);
          const visibles = seccion.hijos.slice(0, MAX_HIJAS);
          const resto = seccion.hijos.length - visibles.length;
          return (
            <motion.div
              key={seccion.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.5, delay: i * 0.06 }}
              className={`${tema} flex min-w-[78%] snap-start flex-col rounded-2xl bg-white p-5 ring-1 ring-abyss-900/8 transition-shadow hover:shadow-lg hover:shadow-ocean-800/10 sm:min-w-0`}
            >
              <Link href={`/comprar?categoria=${seccion.id}`} className="group flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-ocean-700 to-turquoise-500 text-white shadow-md">
                  <Icono className="h-5 w-5" />
                </span>
                <span>
                  <span className="block text-base font-bold text-abyss-900 group-hover:text-ocean-700">{seccion.nombre}</span>
                  <span className="block text-xs text-abyss-900/50">
                    {seccion.hijos.length > 0 ? `${seccion.hijos.length} categorías` : "Ver productos"}
                  </span>
                </span>
              </Link>

              {visibles.length > 0 && (
                <ul className="mt-4 divide-y divide-abyss-900/5 border-t border-abyss-900/5">
                  {visibles.map((hija) => (
                    <li key={hija.id}>
                      <Link
                        href={`/comprar?categoria=${hija.id}`}
                        className="flex items-center justify-between py-2 text-sm text-abyss-900/75 transition-colors hover:text-ocean-700"
                      >
                        {hija.nombre}
                        <ChevronRight className="h-3.5 w-3.5 text-abyss-900/30" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}

              <Link
                href={`/comprar?categoria=${seccion.id}`}
                className="mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-semibold text-ocean-700 hover:underline"
              >
                {resto > 0 ? `Ver todo (+${resto} más)` : "Ver todo"}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
