"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Leaf, MapPin, Search, ShoppingCart } from "lucide-react";
import { formatColones } from "@/lib/format";
import { useCarrito } from "@/lib/carrito";
import { publico, rutaProducto, urlImagen, type ProductoTienda, type PuntoRetiro } from "@/lib/api";
import { armarMapa, puntoPrincipal, puntosConStock, type MapaExistencias } from "@/lib/existencias";

function FotoProducto({ src, alt, vivo }: { src: string | null; alt: string; vivo: boolean }) {
  const [rota, setRota] = useState(false);
  return src && !rota ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} onError={() => setRota(true)} className="h-full w-full object-cover" />
  ) : (
    <span>{vivo ? "🐠" : "📦"}</span>
  );
}

export function ComprarTienda({
  productos,
  puntos,
  filtroNombre,
  categoriaActiva,
  busquedaInicial = "",
  atajos = [],
  ocultarAgotados = false,
  marcas = [],
  marcaActiva,
}: {
  productos: ProductoTienda[];
  puntos: PuntoRetiro[];
  filtroNombre?: string;
  categoriaActiva?: string;
  busquedaInicial?: string;
  atajos?: { id: string; nombre: string }[];
  ocultarAgotados?: boolean;
  marcas?: { id: string; nombre: string; slug: string }[];
  marcaActiva?: string;
}) {
  const router = useRouter();
  const { lineas, agregar, cantidadTotal } = useCarrito();
  const [existencias, setExistencias] = useState<MapaExistencias | null>(null);
  const [eleccion, setEleccion] = useState<Record<string, string>>({});
  const [busqueda, setBusqueda] = useState(busquedaInicial);
  // Si llega otra búsqueda desde el menú (misma página), se actualiza el cuadro.
  useEffect(() => setBusqueda(busquedaInicial), [busquedaInicial]);
  const [limite, setLimite] = useState(48);
  useEffect(() => setLimite(48), [busqueda, productos]);
  const principal = puntoPrincipal(puntos);

  useEffect(() => {
    publico
      .existencias()
      .then((filas) => setExistencias(armarMapa(filas)))
      .catch(() => setExistencias(new Map()));
  }, []);

  const visibles = useMemo(() => {
    const sinTildes = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const q = sinTildes(busqueda.trim());
    return productos.filter((p) => {
      if (q && !sinTildes(p.nombre).includes(q)) return false;
      // Con «ocultar agotados», sin existencia en ningún punto de retiro el producto no se muestra (los animales vivos se consultan por WhatsApp).
      if (ocultarAgotados && existencias && p.tipo !== "animal_vivo" && puntosConStock(existencias, p.id, puntos).length === 0) return false;
      return true;
    });
  }, [productos, busqueda, ocultarAgotados, existencias, puntos]);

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
        <p className="mt-2 max-w-2xl text-abyss-900/65">
          Retirás en nuestro local y pagás al retirar. Algunos productos también se pueden retirar en acuarios aliados:
          ahí vas a ver la opción para elegir dónde.
        </p>
        {filtroNombre && (
          <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-ocean-700 ring-1 ring-abyss-900/10">
            Categoría: {filtroNombre}
            <Link href="/comprar" className="text-abyss-900/50 underline-offset-2 hover:underline">
              quitar filtro
            </Link>
          </p>
        )}
      </div>

      {atajos.length > 0 && (
        <nav aria-label="Categorías" className="-mt-2 flex flex-wrap gap-2">
          <Link
            href="/comprar"
            className={`rounded-full px-4 py-1.5 text-sm font-medium ring-1 transition ${
              !categoriaActiva ? "bg-ocean-700 text-white ring-ocean-700" : "bg-white text-abyss-900/70 ring-abyss-900/10 hover:bg-mist-100"
            }`}
          >
            Todo
          </Link>
          {atajos.map((a) => (
            <Link
              key={a.id}
              href={`/comprar?categoria=${a.id}`}
              className={`rounded-full px-4 py-1.5 text-sm font-medium ring-1 transition ${
                a.id === categoriaActiva
                  ? "bg-ocean-700 text-white ring-ocean-700"
                  : "bg-white text-abyss-900/70 ring-abyss-900/10 hover:bg-mist-100"
              }`}
            >
              {a.nombre}
            </Link>
          ))}
        </nav>
      )}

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
        {marcas.length > 0 && (
          <label className="flex items-center gap-2 text-sm text-abyss-900/65">
            Marca
            <select
              value={marcaActiva ?? ""}
              onChange={(e) => {
                const params = new URLSearchParams();
                if (categoriaActiva) params.set("categoria", categoriaActiva);
                if (e.target.value) params.set("marca", e.target.value);
                const qs = params.toString();
                router.push(qs ? `/comprar?${qs}` : "/comprar");
              }}
              className="rounded-xl border border-abyss-900/10 bg-white px-3 py-2.5 text-sm text-abyss-900 outline-none focus:border-turquoise-500"
            >
              <option value="">Todas</option>
              {marcas.map((m) => (
                <option key={m.id} value={m.slug}>
                  {m.nombre}
                </option>
              ))}
            </select>
          </label>
        )}
        <Link
          href="/carrito"
          className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-turquoise-500/20"
        >
          <ShoppingCart className="h-4 w-4" />
          Ver carrito{cantidadTotal > 0 ? ` (${cantidadTotal})` : ""}
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
        {visibles.slice(0, limite).map((p) => {
          const esVivo = p.tipo === "animal_vivo";
          const enLinea = lineas.find((l) => l.itemId === p.id);
          const enCarrito = enLinea?.cantidad ?? 0;
          // Puntos donde se puede retirar con existencias (el local y, si el producto lo permite, acuarios).
          const opciones = existencias ? puntosConStock(existencias, p.id, puntos) : [];
          const puntoId =
            eleccion[p.id] && opciones.some((o) => o.id === eleccion[p.id])
              ? eleccion[p.id]
              : enLinea?.ubicacionId && opciones.some((o) => o.id === enLinea.ubicacionId)
                ? enLinea.ubicacionId
                : opciones[0]?.id;
          const punto = opciones.find((o) => o.id === puntoId);
          const disponible = (puntoId && existencias?.get(p.id)?.get(puntoId)) || 0;
          const enCarritoAqui = enLinea && (enLinea.ubicacionId ?? principal?.id) === puntoId ? enCarrito : 0;
          const puedeAgregar = !esVivo && existencias !== null && enCarritoAqui < disponible;
          return (
            <div key={p.id} className="flex flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-abyss-900/5">
              <div className="flex aspect-square items-center justify-center overflow-hidden bg-gradient-to-br from-mist-100 to-turquoise-100/40 text-5xl">
                <Link href={rutaProducto(p)} className="flex h-full w-full items-center justify-center" aria-label={`Ver ${p.nombre}`}>
                  <FotoProducto src={urlImagen(p.imagenUrl)} alt={p.nombre} vivo={esVivo} />
                </Link>
              </div>
              <div className="flex flex-1 flex-col p-4">
                {p.marca && <p className="mb-0.5 truncate text-[11px] font-semibold uppercase tracking-wide text-ocean-700/80">{p.marca.nombre}</p>}
                <Link href={rutaProducto(p)} className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold text-abyss-900 hover:text-ocean-700">{p.nombre}</Link>
                {p.descripcion && <p className="mt-1 line-clamp-2 text-xs leading-snug text-abyss-900/55">{p.descripcion}</p>}
                <p className="mt-1 text-base font-bold text-ocean-700">{formatColones(Number(p.precioDetalle))}</p>
                <div className="mt-auto pt-3">
                  {esVivo ? (
                    <p className="flex items-center gap-1.5 text-xs text-seafoam-600">
                      <Leaf className="h-3.5 w-3.5" /> Consultanos por WhatsApp
                    </p>
                  ) : existencias === null ? (
                    <p className="text-xs text-abyss-900/40">Revisando existencias…</p>
                  ) : opciones.length === 0 ? (
                    <p className="inline-block rounded-full bg-red-50 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-red-600">Fuera de stock</p>
                  ) : (
                    <>
                      {opciones.length > 1 && (
                        <label className="mb-2 block">
                          <span className="mb-1 flex items-center gap-1 text-[11px] font-medium text-abyss-900/55">
                            <MapPin className="h-3 w-3" /> Retirar en
                          </span>
                          <select
                            value={puntoId}
                            onChange={(e) => setEleccion((m) => ({ ...m, [p.id]: e.target.value }))}
                            className="w-full rounded-lg border border-abyss-900/10 bg-white py-1.5 pl-2.5 pr-7 text-xs font-medium text-abyss-900 outline-none focus:border-turquoise-500"
                          >
                            {opciones.map((o) => (
                              <option key={o.id} value={o.id}>
                                {o.nombre}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      <button
                        type="button"
                        disabled={!puedeAgregar}
                        onClick={() =>
                          agregar({
                            itemId: p.id,
                            nombre: p.nombre,
                            precioDetalle: Number(p.precioDetalle),
                            imagenUrl: p.imagenUrl,
                            ubicacionId: puntoId,
                            retiroConsignacion: p.retiroConsignacion ?? false,
                          })
                        }
                        className="w-full rounded-xl bg-ocean-700 py-2 text-sm font-semibold text-white transition-colors hover:bg-ocean-800 disabled:bg-abyss-900/15 disabled:text-abyss-900/50"
                      >
                        {enCarritoAqui > 0 ? `En tu carrito: ${enCarritoAqui} · sumar 1` : "Agregar al carrito"}
                      </button>
                      <p className="mt-1.5 text-[11px] text-abyss-900/45">
                        {opciones.length > 1 || !punto?.esPrincipal
                          ? `Quedan ${disponible} en ${punto?.nombre}`
                          : "Retiro en el local"}
                      </p>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        {visibles.length === 0 && (
          <p className="col-span-full py-10 text-center text-sm text-abyss-900/55">
            {busqueda.trim() ? (
              "No encontramos productos con ese nombre."
            ) : filtroNombre ? (
              <>
                Todavía no hay productos en {filtroNombre}.{" "}
                <Link href="/comprar" className="font-semibold text-ocean-700 underline-offset-2 hover:underline">
                  Ver todo el catálogo
                </Link>
              </>
            ) : (
              "No hay productos disponibles por ahora."
            )}
          </p>
        )}
      </div>

      {visibles.length > limite && (
        <div className="text-center">
          <button
            onClick={() => setLimite((l) => l + 48)}
            className="rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-ocean-700 ring-1 ring-abyss-900/10 hover:bg-mist-100"
          >
            Ver más productos ({visibles.length - limite} restantes)
          </button>
        </div>
      )}
    </div>
  );
}
