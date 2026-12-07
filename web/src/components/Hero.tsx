"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { urlImagen, type SitioConfig } from "@/lib/api";
import arrecife from "../../public/img/hero-arrecife.jpg";

// Hero con fotografía de arrecife a todo el ancho. El encabezado queda encima (por eso el margen negativo).
// En escritorio el texto va a la izquierda sobre un degradado oscuro; en celular el mismo contenido
// va dentro de un panel de vidrio sobre la foto.
const SEGUNDOS = 6;

// Fondo del hero: la foto de arrecife por defecto o, si se subieron fotos desde el panel, un carrusel que
// cambia solo (fundido). Se pausa con la pestaña oculta y no rota si la persona prefiere menos movimiento.
// natural: el banner marca su propia altura (la de la foto) en lugar de llenar un alto fijo; no se recorta.
function FondoHero({ fotos, natural = false }: { fotos: string[]; natural?: boolean }) {
  const [actual, setActual] = useState(0);
  const [pausado, setPausado] = useState(false);

  useEffect(() => {
    if (fotos.length < 2 || pausado) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setActual((i) => (i + 1) % fotos.length), SEGUNDOS * 1000);
    return () => clearInterval(t);
  }, [fotos.length, pausado]);

  useEffect(() => {
    const onVis = () => setPausado(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  if (fotos.length === 0) {
    return (
      <Image
        src={arrecife}
        alt="Acuario de arrecife con corales y peces de colores"
        fill
        priority
        sizes="100vw"
        className="-z-20 object-cover object-center"
      />
    );
  }

  return (
    <>
      <div className={natural ? "relative" : "absolute inset-0 -z-20"} aria-hidden={fotos.length > 1 && !natural}>
        {fotos.map((ruta, i) => (
          // Fotos subidas desde el panel: vienen de otro dominio, se sirven tal cual.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={ruta}
            src={urlImagen(ruta) ?? ""}
            alt="Portada de Conejo Aquatics"
            fetchPriority={i === 0 ? "high" : "low"}
            loading={i === 0 ? "eager" : "lazy"}
            className={`${natural && i === 0 ? "relative block h-auto w-full" : "absolute inset-0 h-full w-full object-cover object-center"} transition-opacity duration-1000 ${
              i === actual ? "opacity-100" : "opacity-0"
            }`}
          />
        ))}
      </div>
      {fotos.length > 1 && (
        <div className="absolute bottom-6 left-1/2 z-10 flex -translate-x-1/2 gap-2 lg:bottom-8 lg:left-auto lg:right-8 lg:translate-x-0">
          {fotos.map((ruta, i) => (
            <button
              key={ruta}
              type="button"
              aria-label={`Ver foto ${i + 1}`}
              onClick={() => setActual(i)}
              className={`h-2 rounded-full transition-all ${i === actual ? "w-6 bg-white" : "w-2 bg-white/50 hover:bg-white/80"}`}
            />
          ))}
        </div>
      )}
    </>
  );
}

export function Hero({ config }: { config: SitioConfig }) {
  const fotos = config.heroImagenes ?? [];
  // Banner con diseño propio: solo la(s) foto(s), completas, debajo del menú.
  if (fotos.length > 0 && !config.heroMostrarTexto) {
    return (
      <section className="relative isolate overflow-hidden bg-ocean-800">
        <FondoHero fotos={fotos} natural />
      </section>
    );
  }

  return (
    <section className="relative isolate -mt-20 overflow-hidden bg-ocean-800 text-white">
      <FondoHero fotos={fotos} />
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
            <Link
              href="/comprar"
              className="group inline-flex items-center justify-center gap-2 rounded-full bg-turquoise-500 px-7 py-3.5 text-sm font-bold text-abyss-900 shadow-lg shadow-abyss-950/30 transition hover:bg-turquoise-400"
            >
              {config.heroCta1Label}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
            <Link
              href="/#mayoreo"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-white/10 px-7 py-3.5 text-sm font-semibold text-white ring-1 ring-white/40 backdrop-blur transition hover:bg-white/20"
            >
              {config.heroCta2Label}
            </Link>
          </div>
        </motion.div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-white to-transparent" />
    </section>
  );
}
