"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { urlImagen, type SitioConfig } from "@/lib/api";
import arrecife from "../../public/img/hero-arrecife.jpg";

// Hero con fotografía de arrecife a todo el ancho. El encabezado queda encima (por eso el margen negativo).
// En escritorio el texto va a la izquierda sobre un degradado oscuro; en celular el mismo contenido
// va dentro de un panel de vidrio sobre la foto.
export function Hero({ config }: { config: SitioConfig }) {
  return (
    <section className="relative isolate -mt-20 overflow-hidden bg-ocean-800 text-white">
      {config.heroImagenUrl ? (
        // Foto subida desde el panel: viene de otro dominio, se sirve tal cual.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={urlImagen(config.heroImagenUrl) ?? ""}
          alt="Portada de Conejo Aquatics"
          fetchPriority="high"
          className="absolute inset-0 -z-20 h-full w-full object-cover object-center"
        />
      ) : (
        <Image
          src={arrecife}
          alt="Acuario de arrecife con corales y peces de colores"
          fill
          priority
          sizes="100vw"
          className="-z-20 object-cover object-center"
        />
      )}
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-ocean-800/95 via-ocean-800/70 to-ocean-800/5 max-lg:bg-gradient-to-t max-lg:from-ocean-800/95 max-lg:via-ocean-800/45 max-lg:to-ocean-800/10" />

      <div className="relative mx-auto flex min-h-[620px] max-w-7xl flex-col justify-end px-5 pb-16 pt-32 lg:min-h-[680px] lg:justify-center lg:px-8 lg:pb-28">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          className="max-w-xl rounded-3xl bg-ocean-800/35 p-6 ring-1 ring-white/15 backdrop-blur-md lg:bg-transparent lg:p-0 lg:ring-0 lg:backdrop-blur-none"
        >
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-sm font-medium text-turquoise-300 ring-1 ring-white/20 backdrop-blur">
            {config.heroInsignia}
          </span>

          <h1
            className="mt-5 text-4xl font-extrabold leading-[1.08] sm:text-5xl lg:text-6xl"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {config.heroTitulo}
            <br />
            <span className="text-turquoise-300">{config.heroTituloDestacado}</span>
          </h1>

          <p className="mt-5 text-base leading-relaxed text-white/80 lg:text-lg">{config.heroSubtitulo}</p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:gap-4">
            <a
              href="#catalogo"
              className="group inline-flex items-center justify-center gap-2 rounded-full bg-turquoise-500 px-7 py-3.5 text-sm font-bold text-abyss-900 shadow-lg shadow-abyss-950/30 transition hover:bg-turquoise-400"
            >
              {config.heroCta1Label}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </a>
            <a
              href="#mayoreo"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-white/10 px-7 py-3.5 text-sm font-semibold text-white ring-1 ring-white/40 backdrop-blur transition hover:bg-white/20"
            >
              {config.heroCta2Label}
            </a>
          </div>
        </motion.div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-white to-transparent" />
    </section>
  );
}
