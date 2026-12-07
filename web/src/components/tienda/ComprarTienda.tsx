"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Leaf, MapPin, Search, ShoppingCart, Store } from "lucide-react";
import { formatColones } from "@/lib/format";
import { useCarrito } from "@/lib/carrito";
import { publico, urlImagen, type Disponibilidad, type ProductoPublico, type PuntoRetiro } from "@/lib/api";

export function ComprarTienda({
  productos,
  puntos,
  filtroNombre,
}: {
  productos: ProductoPublico[];
  puntos: PuntoRetiro[];
  filtroNombre?: string;
}) {
  const { lineas, agregar, cantidadTotal } = useCarrito();
  const [puntoId, setPuntoId] = useState(puntos[0]?.id ?? "");
  const [disponibilidad, setDisponibilidad] = useState<Map<string, number> | null>(null);
  const [busqueda, setBusqueda] = useState("");

  useEffect(() => {
    if (!puntoId) return;
    setDisponibilidad(null);
    publico
      .disponibilidad(puntoId)
      .then((filas: Disponibilidad[]) => setDisponibilidad(new Map(filas.map((f) => [f.itemId, f.disponible]))))
      .catch(() => setDisponibilidad(new Map()));
  }, [puntoId]);

  const punto = puntos.find((p) => p.id === puntoId);
  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return productos.filter((p) => !q || p.nombre.toLowerCase().includes(q));
  }, [productos, busqueda]);

  if (puntos.length === 0) {
    return (
      <p className="rounded-2xl bg-white p-8 text-center text-abyss-900/70 ring-1 ring-abyss-900/5">
        La tienda en línea no está disponible en este momento. Escribinos por WhatsApp y te ayudamos.
      </p>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-abyss-900" style={{ fontFamily: "var(--font-display)" }}>
          Comprá en línea y retirá en tienda
        </h1>
        {filtroNombre && (
          <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-ocean-700 ring-1 ring-abyss-900/10">
            Categoría: {filtroNombre}
            <Link href="/comprar" className="text-abyss-900/50 underline-offset-2 hover:underline">
              quitar filtro
            </Link>
          </p>
        )}
        <p className="mt-2 max-w-2xl text-abyss-900/65">
          Elegí dónde querés retirar. Te mostramos lo que tiene en existencia ese punto. Pagás al retirar.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {puntos.map((p) => {
          const activo = p.id === puntoId;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setPuntoId(p.id)}
              aria-pressed={activo}
              className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-colors ${
                activo
                  ? "border-turquoise-500 bg-white shadow-md shadow-turquoise-500/10"
                  : "border-abyss-900/10 bg-white/70 hover:bg-white"
              }`}
            >
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-turquoise-500/10 text-ocean-700">
                {p.tipo === "propia" ? <Store className="h-4 w-4" /> : <MapPin className="h-4 w-4" />}
              </span>
              <span className="min-w-0">
                <span className="block font-semibold text-abyss-900">{p.nombre}</span>
                <span className="block truncate text-xs text-abyss-900/55">
                  {p.direccion ?? (p.tipo === "propia" ? "Local principal" : "Punto de retiro")}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/35" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscá un producto…"
            className="w-full rounded-xl border border-abyss-900/10 bg-white py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-turquoise-500"
          />
        </div>
        <Link
          href="/carrito"
          className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-turquoise-500/20"
        >
          <ShoppingCart className="h-4 w-4" />
          Ver carrito{cantidadTotal > 0 ? ` (${cantidadTotal})` : ""}
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
        {visibles.map((p) => {
          const esVivo = p.tipo === "animal_vivo";
          const disponible = disponibilidad?.get(p.id) ?? 0;
          const enCarrito = lineas.find((l) => l.itemId === p.id)?.cantidad ?? 0;
          const puedeAgregar = !esVivo && disponibilidad !== null && enCarrito < disponible;
          return (
            <div key={p.id} className="flex flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-abyss-900/5">
              <div className="flex aspect-square items-center justify-center overflow-hidden bg-gradient-to-br from-mist-100 to-turquoise-100/40 text-5xl">
                {urlImagen(p.imagenUrl) ? (
                  <img src={urlImagen(p.imagenUrl)!} alt={p.nombre} className="h-full w-full object-cover" />
                ) : (
                  <span>{esVivo ? "🐠" : "📦"}</span>
                )}
              </div>
              <div className="flex flex-1 flex-col p-4">
                <p className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold text-abyss-900">{p.nombre}</p>
                <p className="mt-1 text-base font-bold text-ocean-700">{formatColones(Number(p.precioDetalle))}</p>
                <div className="mt-auto pt-3">
                  {esVivo ? (
                    <p className="flex items-center gap-1.5 text-xs text-seafoam-600">
                      <Leaf className="h-3.5 w-3.5" /> Consultanos por WhatsApp
                    </p>
                  ) : disponibilidad === null ? (
                    <p className="text-xs text-abyss-900/40">Revisando existencias…</p>
                  ) : disponible <= 0 ? (
                    <p className="text-xs font-semibold text-abyss-900/45">Sin existencias en este punto</p>
                  ) : (
                    <button
                      type="button"
                      disabled={!puedeAgregar}
                      onClick={() =>
                        agregar({
                          itemId: p.id,
                          nombre: p.nombre,
                          precioDetalle: Number(p.precioDetalle),
                          imagenUrl: p.imagenUrl,
                        })
                      }
                      className="w-full rounded-xl bg-ocean-700 py-2 text-sm font-semibold text-white transition-colors hover:bg-ocean-800 disabled:bg-abyss-900/15 disabled:text-abyss-900/50"
                    >
                      {enCarrito > 0 ? `En tu carrito: ${enCarrito} · sumar 1` : "Agregar al carrito"}
                    </button>
                  )}
                  {!esVivo && disponibilidad !== null && disponible > 0 && (
                    <p className="mt-1.5 text-[11px] text-abyss-900/45">
                      Quedan {disponible} en {punto?.nombre ?? "este punto"}
                    </p>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        {visibles.length === 0 && (
          <p className="col-span-full py-10 text-center text-sm text-abyss-900/55">No encontramos productos con ese nombre.</p>
        )}
      </div>
    </div>
  );
}
