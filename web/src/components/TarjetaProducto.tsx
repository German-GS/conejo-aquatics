"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Leaf, Plus } from "lucide-react";
import { formatColones } from "@/lib/format";
import { urlImagen, type ProductoPublico } from "@/lib/api";

// Tarjeta de producto de la portada. Sin producto muestra el esqueleto de carga.
export function TarjetaProducto({ producto, indice }: { producto?: ProductoPublico; indice: number }) {
  // Si la foto ya no existe en el servidor, se muestra el icono en lugar de la imagen rota.
  const [fotoRota, setFotoRota] = useState(false);
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.5, delay: indice * 0.05 }}
      className="group flex h-full w-full flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-abyss-900/5 transition-shadow hover:shadow-xl hover:shadow-ocean-800/15"
    >
      <div className="relative flex aspect-square items-center justify-center overflow-hidden bg-gradient-to-br from-mist-100 to-mist-50 text-5xl">
        {!producto ? (
          <div className="h-full w-full animate-pulse bg-mist-100" />
        ) : (
          <>
            {producto.tipo === "animal_vivo" && (
              <span className="absolute right-2.5 top-2.5 flex items-center gap-1 rounded-full bg-white/90 px-2 py-1 text-[10px] font-semibold text-seafoam-600 ring-1 ring-seafoam-500/20">
                <Leaf className="h-2.5 w-2.5" /> Vivo
              </span>
            )}
            {producto.stock === 0 && (
              <span className="absolute left-2.5 top-2.5 rounded-full bg-red-600 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white shadow">
                Fuera de stock
              </span>
            )}
            {urlImagen(producto.imagenUrl) && !fotoRota ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={urlImagen(producto.imagenUrl)!}
                alt={producto.nombre}
                onError={() => setFotoRota(true)}
                className="h-full w-full object-cover transition-transform group-hover:scale-110"
              />
            ) : (
              <span className="transition-transform group-hover:scale-110">{producto.tipo === "animal_vivo" ? "🐠" : "📦"}</span>
            )}
          </>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        {producto ? (
          <>
            <p className="h-4 truncate text-[11px] font-medium uppercase leading-4 tracking-wide text-abyss-900/45">{producto.categoria?.nombre ?? ""}</p>
            <h3 className="mt-1 line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-5 text-abyss-900">{producto.nombre}</h3>
            <div className="mt-auto flex pt-3 items-center justify-between">
              <span className="text-sm font-bold text-ocean-700">{formatColones(Number(producto.precioDetalle))}</span>
              <Link
                href={`/comprar?q=${encodeURIComponent(producto.nombre)}`}
                aria-label={`Ver ${producto.nombre} en la tienda`}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-abyss-900 text-white transition-colors hover:bg-turquoise-500 hover:text-abyss-900"
              >
                <Plus className="h-4 w-4" />
              </Link>
            </div>
          </>
        ) : (
          <div className="space-y-2">
            <div className="h-2.5 w-16 animate-pulse rounded bg-mist-100" />
            <div className="h-3 w-24 animate-pulse rounded bg-mist-100" />
          </div>
        )}
      </div>
    </motion.div>
  );
}
