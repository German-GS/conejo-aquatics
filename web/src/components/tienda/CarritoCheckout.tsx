"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Minus, Plus, Trash2 } from "lucide-react";
import { formatColones } from "@/lib/format";
import { useCarrito } from "@/lib/carrito";
import { ErrorApi, publico, urlImagen, type PuntoRetiro } from "@/lib/api";
import { armarMapa, puntoPrincipal, puntosConStock, type MapaExistencias } from "@/lib/existencias";

const campo =
  "w-full rounded-xl border border-abyss-900/10 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-turquoise-500 focus:ring-2 focus:ring-turquoise-500/20";

export function CarritoCheckout({ puntos }: { puntos: PuntoRetiro[] }) {
  const router = useRouter();
  const { listo, lineas, subtotal, cambiarCantidad, quitar, cambiarPunto, vaciar } = useCarrito();
  const principal = puntoPrincipal(puntos);
  const [existencias, setExistencias] = useState<MapaExistencias | null>(null);
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [email, setEmail] = useState("");
  const [nota, setNota] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    publico
      .existencias()
      .then((filas) => setExistencias(armarMapa(filas)))
      .catch(() => setExistencias(new Map()));
  }, []);

  const puntoDe = (l: (typeof lineas)[number]) => l.ubicacionId ?? principal?.id ?? "";
  const nombrePunto = (id: string) => puntos.find((p) => p.id === id)?.nombre ?? "este punto";
  const hayEn = (l: (typeof lineas)[number]) => existencias?.get(l.itemId)?.get(puntoDe(l)) ?? 0;

  // Líneas que su punto no puede cubrir (hay que bajar la cantidad o cambiar de punto).
  const faltantes = lineas.filter((l) => existencias !== null && l.cantidad > hayEn(l));
  const puedeEnviar = lineas.length > 0 && existencias !== null && faltantes.length === 0 && !enviando;
  // Puntos distintos a los que va el carrito: cada uno será un pedido aparte.
  const puntosUsados = [...new Set(lineas.map(puntoDe))];

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      const pedido = await publico.crearPedido({
        ubicacionId: principal?.id ?? "",
        nombre,
        telefono,
        ...(email.trim() && { email: email.trim() }),
        ...(nota.trim() && { nota: nota.trim() }),
        lineas: lineas.map((l) => ({ itemId: l.itemId, cantidad: l.cantidad, ubicacionId: puntoDe(l) })),
      });
      vaciar();
      const otros = (pedido.pedidos ?? []).slice(1).map((x) => x.id);
      router.push(`/pedido/${pedido.id}${otros.length ? `?otros=${otros.join(",")}` : ""}`);
    } catch (err) {
      setError(err instanceof ErrorApi ? err.message : "No pudimos enviar el pedido. Intentá de nuevo.");
      setEnviando(false);
    }
  }

  if (!listo) {
    return <p className="py-16 text-center text-sm text-abyss-900/50">Cargando tu carrito…</p>;
  }

  if (lineas.length === 0) {
    return (
      <div className="rounded-2xl bg-white p-10 text-center ring-1 ring-abyss-900/5">
        <p className="text-lg font-semibold text-abyss-900">Tu carrito está vacío</p>
        <p className="mt-1 text-sm text-abyss-900/60">Agregá productos desde la tienda y los reservamos para que los retires.</p>
        <Link href="/comprar" className="mt-6 inline-block rounded-xl bg-ocean-700 px-5 py-2.5 text-sm font-semibold text-white">
          Ir a la tienda
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
      <section className="space-y-4">
        <h1 className="text-2xl font-bold text-abyss-900" style={{ fontFamily: "var(--font-display)" }}>
          Tu carrito
        </h1>
        <ul className="divide-y divide-abyss-900/5 rounded-2xl bg-white ring-1 ring-abyss-900/5">
          {lineas.map((l) => {
            const falta = existencias !== null && l.cantidad > hayEn(l);
            const opciones = l.retiroConsignacion && existencias ? puntosConStock(existencias, l.itemId, puntos) : [];
            return (
              <li key={l.itemId} className="flex items-center gap-4 p-4">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-mist-100">
                  {urlImagen(l.imagenUrl) ? (
                    <img src={urlImagen(l.imagenUrl)!} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span>📦</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-abyss-900">{l.nombre}</p>
                  <p className="text-sm text-abyss-900/60">{formatColones(l.precioDetalle)} c/u</p>
                  {falta && (
                    <p className="mt-1 text-xs font-semibold text-red-600">
                      En {nombrePunto(puntoDe(l))} solo hay {hayEn(l)}.
                    </p>
                  )}
                  {opciones.length > 1 ? (
                    <select
                      value={puntoDe(l)}
                      onChange={(e) => cambiarPunto(l.itemId, e.target.value)}
                      aria-label={`Dónde retirar ${l.nombre}`}
                      className="mt-1.5 rounded-lg border border-abyss-900/10 bg-white py-1 pl-2 pr-6 text-xs font-medium text-abyss-900 outline-none focus:border-turquoise-500"
                    >
                      {opciones.map((o) => (
                        <option key={o.id} value={o.id}>
                          Retirar en {o.nombre}
                        </option>
                      ))}
                    </select>
                  ) : (
                    puntos.length > 1 && <p className="mt-1 text-xs text-abyss-900/50">Retiro en {nombrePunto(puntoDe(l))}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Quitar uno"
                    onClick={() => cambiarCantidad(l.itemId, l.cantidad - 1)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-abyss-900/10 hover:bg-mist-100"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-8 text-center text-sm font-semibold">{l.cantidad}</span>
                  <button
                    type="button"
                    aria-label="Agregar uno"
                    onClick={() => cambiarCantidad(l.itemId, l.cantidad + 1)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-abyss-900/10 hover:bg-mist-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="w-24 text-right text-sm font-bold text-abyss-900">
                  {formatColones(l.cantidad * l.precioDetalle)}
                </p>
                <button type="button" aria-label="Quitar del carrito" onClick={() => quitar(l.itemId)} className="text-abyss-900/40 hover:text-red-600">
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center justify-between rounded-2xl bg-white p-5 ring-1 ring-abyss-900/5">
          <span className="text-sm text-abyss-900/65">Total a pagar al retirar</span>
          <span className="text-xl font-bold text-abyss-900">{formatColones(subtotal)}</span>
        </div>
      </section>

      <form onSubmit={enviar} className="space-y-5 rounded-2xl bg-white p-6 ring-1 ring-abyss-900/5" noValidate>
        <h2 className="text-lg font-bold text-abyss-900">Dónde retirás</h2>
        <ul className="-mt-2 space-y-1.5 text-sm">
          {puntosUsados.map((id) => {
            const p = puntos.find((x) => x.id === id);
            return (
              <li key={id} className="rounded-xl bg-mist-50 px-3.5 py-2.5">
                <span className="font-semibold text-abyss-900">{p?.nombre ?? "Punto de retiro"}</span>
                {p?.direccion && <span className="block text-xs text-abyss-900/55">{p.direccion}</span>}
              </li>
            );
          })}
        </ul>
        {puntosUsados.length > 1 && (
          <p className="-mt-2 text-xs text-abyss-900/60">
            Vas a retirar en {puntosUsados.length} puntos: se crea un pedido por cada uno, con su propio número.
          </p>
        )}

        <h2 className="text-lg font-bold text-abyss-900">Tus datos</h2>
        <div className="space-y-3">
          <input required value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre" className={campo} />
          <input required value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="Teléfono (para avisarte)" className={campo} inputMode="tel" />
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Correo (opcional)" type="email" className={campo} />
          <textarea value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Nota (opcional)" rows={2} className={campo} />
        </div>

        <p className="rounded-xl bg-mist-50 px-3.5 py-3 text-xs text-abyss-900/65">
          Pagás al retirar en el punto (SINPE o transferencia). Te contactamos cuando tu pedido esté listo.
        </p>

        {error && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>}
        {existencias === null && <p className="text-xs text-abyss-900/45">Revisando existencias…</p>}

        <button
          type="submit"
          disabled={!puedeEnviar || !nombre.trim() || !telefono.trim()}
          className="w-full rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 py-3 text-sm font-semibold text-white shadow-md shadow-turquoise-500/20 disabled:opacity-50"
        >
          {enviando ? "Enviando…" : "Hacer el pedido"}
        </button>
      </form>
    </div>
  );
}
