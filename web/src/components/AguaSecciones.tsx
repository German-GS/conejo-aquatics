"use client";

import { useEffect, useState } from "react";
import Image, { type StaticImageData } from "next/image";
import { ArrowRight } from "lucide-react";
import { publico, type NodoCategoria, type ProductoPublico } from "@/lib/api";
import { TarjetaProducto } from "@/components/TarjetaProducto";
import aguaDulce from "../../public/img/agua-dulce.jpg";
import arrecife from "../../public/img/hero-arrecife.jpg";

// Busca en el árbol del catálogo la sección que corresponde (por nombre), a cualquier profundidad.
function buscar(arbol: NodoCategoria[], regex: RegExp): NodoCategoria | undefined {
  for (const nodo of arbol) {
    if (regex.test(nodo.nombre) || regex.test(nodo.slug)) return nodo;
    const hijo = buscar(nodo.hijos, regex);
    if (hijo) return hijo;
  }
  return undefined;
}

// Agua dulce y agua salada: dos secciones de la portada con su propia ambientación.
// Dulce usa la paleta verde azulada (clase tema-dulce); marina usa la paleta azul-violeta de la marca.
export function AguaSecciones() {
  const [arbol, setArbol] = useState<NodoCategoria[]>([]);

  useEffect(() => {
    publico.categorias().then(setArbol).catch(() => setArbol([]));
  }, []);

  return (
    <>
      <Seccion
        tema="dulce"
        eyebrow="Agua dulce"
        titulo="Jardines acuáticos llenos de vida"
        texto="Peces tropicales, plantas, sustratos y todo para un acuario plantado estable, con trazabilidad por lote."
        imagen={aguaDulce}
        alt="Acuario plantado de agua dulce con discos, escalares y neones"
        categoria={buscar(arbol, /dulce/i)}
      />
      <Seccion
        tema="marino"
        eyebrow="Agua salada"
        titulo="Arrecifes que se sienten vivos"
        texto="Peces marinos, corales e invertebrados con cuarentena verificada, y el equipo para mantenerlos."
        imagen={arrecife}
        alt="Acuario de arrecife con corales y peces marinos"
        categoria={buscar(arbol, /salad|marin/i)}
        invertir
      />
    </>
  );
}

function Seccion({
  tema,
  eyebrow,
  titulo,
  texto,
  imagen,
  alt,
  categoria,
  invertir = false,
}: {
  tema: "dulce" | "marino";
  eyebrow: string;
  titulo: string;
  texto: string;
  imagen: StaticImageData;
  alt: string;
  categoria?: NodoCategoria;
  invertir?: boolean;
}) {
  const [productos, setProductos] = useState<ProductoPublico[]>([]);
  const oscuro = tema === "marino";
  const id = categoria ? `seccion-${categoria.slug}` : tema === "dulce" ? "agua-dulce" : "agua-salada";

  useEffect(() => {
    if (!categoria) return;
    publico
      .productos(categoria.id)
      .then((lista) => setProductos(lista.filter((p) => p.stock > 0).slice(0, 4)))
      .catch(() => setProductos([]));
  }, [categoria]);

  return (
    <section id={id} className={`${tema === "dulce" ? "tema-dulce" : ""} px-5 py-6 lg:px-8 lg:py-8`}>
      <div
        className={`mx-auto max-w-7xl overflow-hidden rounded-3xl ring-1 ring-abyss-900/5 ${
          oscuro ? "bg-abyss-950 text-white" : "bg-mist-50"
        }`}
      >
        <div className={`grid lg:grid-cols-2 ${invertir ? "lg:[&>*:first-child]:order-2" : ""}`}>
          <div className="relative min-h-[260px] lg:min-h-[460px]">
            <Image src={imagen} alt={alt} fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" />
            <div
              className={`absolute inset-0 ${
                oscuro
                  ? "bg-gradient-to-t from-abyss-950/70 via-transparent to-transparent lg:bg-gradient-to-l lg:from-abyss-950/60"
                  : "bg-gradient-to-t from-abyss-950/40 via-transparent to-transparent lg:bg-gradient-to-r lg:from-abyss-950/30"
              }`}
            />
          </div>

          <div className="flex flex-col justify-center p-7 sm:p-10 lg:p-12">
            <p className={`text-sm font-semibold uppercase tracking-wider ${oscuro ? "text-turquoise-300" : "text-ocean-700"}`}>
              {eyebrow}
            </p>
            <h2
              className={`mt-2 text-3xl font-bold sm:text-4xl ${oscuro ? "text-white" : "text-abyss-900"}`}
              style={{ fontFamily: "var(--font-display)" }}
            >
              {titulo}
            </h2>
            <p className={`mt-3 max-w-md text-sm leading-relaxed sm:text-base ${oscuro ? "text-white/75" : "text-abyss-900/65"}`}>
              {texto}
            </p>

            {productos.length > 0 && (
              <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
                {productos.map((p, i) => (
                  <TarjetaProducto key={p.id} producto={p} indice={i} />
                ))}
              </div>
            )}

            <a
              href={categoria ? `#seccion-${categoria.slug}` : "#catalogo"}
              className={`group mt-7 inline-flex w-fit items-center gap-2 rounded-full px-6 py-3 text-sm font-bold transition ${
                oscuro
                  ? "bg-turquoise-500 text-abyss-900 hover:bg-turquoise-400"
                  : "bg-ocean-700 text-white hover:bg-ocean-800"
              }`}
            >
              Ver {eyebrow.toLowerCase()}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
