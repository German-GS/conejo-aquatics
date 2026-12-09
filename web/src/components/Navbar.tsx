"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ChevronDown, Menu, Search, ShoppingCart, X } from "lucide-react";
import { publico, type NodoCategoria } from "@/lib/api";
import { CuentaMenu } from "@/components/CuentaMenu";
import { useCarrito } from "@/lib/carrito";
import logo from "../../public/logo.png";
import logoBlanco from "../../public/logo-blanco.png";

// sobreHero: el encabezado va transparente sobre la fotografía del hero (solo en la portada).
export function Navbar({ sobreHero = false }: { sobreHero?: boolean }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [secciones, setSecciones] = useState<NodoCategoria[]>([]);
  const [dropdownAbierto, setDropdownAbierto] = useState<string | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [termino, setTermino] = useState("");
  const router = useRouter();
  const { cantidadTotal } = useCarrito();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    publico
      .categorias()
      .then(setSecciones)
      .catch(() => setSecciones([]));
  }, []);

  function buscar(e: React.FormEvent) {
    e.preventDefault();
    const q = termino.trim();
    if (!q) return;
    setBuscando(false);
    setOpen(false);
    router.push(`/comprar?q=${encodeURIComponent(q)}`);
  }

  // Esc cierra el buscador.
  useEffect(() => {
    if (!buscando) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setBuscando(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [buscando]);

  const claro = sobreHero && !scrolled && !buscando;
  const enlace = claro ? "text-white/85 hover:text-white" : "text-abyss-900/70 hover:text-ocean-700";
  const icono = claro ? "text-white hover:bg-white/15" : "text-abyss-900/70 hover:bg-mist-100 hover:text-ocean-700";

  return (
    <header
      onMouseLeave={() => setDropdownAbierto(null)}
      className={`sticky top-0 z-50 transition-all duration-300 ${
        scrolled
          ? "bg-white/95 backdrop-blur-md shadow-[0_1px_0_0_rgba(6,35,43,0.06)]"
          : sobreHero
            ? "bg-gradient-to-b from-ocean-800/70 to-transparent"
            : "bg-transparent"
      }`}
    >
      <nav className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 lg:px-8">
        <Link href="/" className="flex items-center">
          <Image src={claro ? logoBlanco : logo} alt="Conejo Aquatics" priority className="h-12 w-auto" />
        </Link>

        <div className="hidden items-center gap-4 xl:gap-6 lg:flex">
          {secciones.map((seccion) => (
            <div key={seccion.id}>
              <Link
                href={`/comprar?categoria=${seccion.id}`}
                onMouseEnter={() => setDropdownAbierto(seccion.id)}
                className={`flex items-center gap-1 whitespace-nowrap py-2 text-sm font-medium transition-colors ${enlace}`}
              >
                {seccion.nombre}
                {seccion.hijos.length > 0 && <ChevronDown className="h-3.5 w-3.5" />}
              </Link>

              {seccion.hijos.length > 0 && dropdownAbierto === seccion.id && (
                // Panel a todo el ancho del encabezado: con muchas subcategorías se reparten en columnas
                // en vez de salirse de la pantalla.
                <div className="absolute inset-x-0 top-full border-t border-abyss-900/5 bg-white shadow-xl shadow-abyss-950/10">
                  <div className="mx-auto max-h-[70vh] max-w-7xl overflow-y-auto px-8 py-6">
                    <div className="mb-4 flex items-center justify-between border-b border-abyss-900/5 pb-3">
                      <span className="text-xs font-bold uppercase tracking-wider text-abyss-900/40">{seccion.nombre}</span>
                      <Link
                        href={`/comprar?categoria=${seccion.id}`}
                        onClick={() => setDropdownAbierto(null)}
                        className="text-sm font-semibold text-ocean-700 hover:underline"
                      >
                        Ver todo
                      </Link>
                    </div>
                    {/* Columnas que se llenan solas: cada grupo va completo y no quedan huecos entre filas. */}
                    <div className="columns-2 gap-x-8 lg:columns-4 xl:columns-5">
                      {seccion.hijos.map((sub) => (
                        <div key={sub.id} className="mb-5 break-inside-avoid">
                          <Link
                            href={`/comprar?categoria=${sub.id}`}
                            onClick={() => setDropdownAbierto(null)}
                            className="block text-sm font-semibold text-abyss-900 hover:text-ocean-700"
                          >
                            {sub.nombre}
                          </Link>
                          {sub.hijos.length > 0 && (
                            <ul className="mt-1.5 space-y-1 border-l-2 border-turquoise-500/30 pl-3">
                              {sub.hijos.map((nieto) => (
                                <li key={nieto.id}>
                                  <Link
                                    href={`/comprar?categoria=${nieto.id}`}
                                    onClick={() => setDropdownAbierto(null)}
                                    className="block text-sm text-abyss-900/60 hover:text-ocean-700"
                                  >
                                    {nieto.nombre}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
          <Link
            href="/comprar"
            className={`whitespace-nowrap text-sm font-medium transition-colors ${enlace}`}
          >
            Comprar en línea
          </Link>
          <Link
            href="/#mayoreo"
            className={`whitespace-nowrap text-sm font-medium transition-colors ${enlace}`}
          >
            Mayoreo
          </Link>
        </div>

        <div className="hidden items-center gap-1.5 lg:flex">
          <button
            aria-label={buscando ? "Cerrar búsqueda" : "Buscar"}
            aria-expanded={buscando}
            onClick={() => setBuscando((v) => !v)}
            className={`rounded-full p-2.5 transition-colors ${icono}`}
          >
            {buscando ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}
          </button>
          <CuentaMenu claro={claro} />
          <Link
            href="/carrito"
            aria-label="Carrito"
            className="relative rounded-full p-2.5 text-abyss-900/70 transition-colors hover:bg-mist-100 hover:text-ocean-700"
          >
            <ShoppingCart className="h-5 w-5" />
            {cantidadTotal > 0 && (
              <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-violeta-500 px-1 text-[10px] font-bold text-white">
                {cantidadTotal}
              </span>
            )}
          </Link>
        </div>

        <button
          aria-label="Abrir menú"
          className={`rounded-full p-2 lg:hidden ${claro ? "text-white" : "text-abyss-900"}`}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </nav>

      {buscando && (
        <form
          onSubmit={buscar}
          role="search"
          className="hidden border-t border-abyss-900/5 bg-white px-5 py-4 shadow-xl shadow-abyss-950/10 lg:block"
        >
          <div className="relative mx-auto max-w-2xl">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/35" />
            <input
              autoFocus
              value={termino}
              onChange={(e) => setTermino(e.target.value)}
              placeholder="Buscá un producto… (ej. sal, filtro, luces)"
              aria-label="Buscar productos"
              className="w-full rounded-full border border-abyss-900/10 bg-white py-3 pl-11 pr-28 text-sm text-abyss-900 outline-none focus:border-turquoise-500"
            />
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full bg-ocean-700 px-5 py-2 text-sm font-semibold text-white hover:bg-ocean-800"
            >
              Buscar
            </button>
          </div>
        </form>
      )}

      {open && (
        <div className="max-h-[70vh] overflow-y-auto border-t border-abyss-900/5 bg-white px-5 py-4 lg:hidden">
          <form onSubmit={buscar} role="search" className="relative mb-3">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/35" />
            <input
              value={termino}
              onChange={(e) => setTermino(e.target.value)}
              placeholder="Buscá un producto…"
              aria-label="Buscar productos"
              className="w-full rounded-xl border border-abyss-900/10 bg-white py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-turquoise-500"
            />
          </form>
          <div className="flex flex-col gap-1">
            {secciones.map((seccion) => (
              <div key={seccion.id}>
                <Link
                  href={`/comprar?categoria=${seccion.id}`}
                  onClick={() => setOpen(false)}
                  className="block rounded-lg px-3 py-2.5 text-sm font-semibold text-abyss-900 hover:bg-mist-100"
                >
                  {seccion.nombre}
                </Link>
                {seccion.hijos.map((sub) => (
                  <Link
                    key={sub.id}
                    href={`/comprar?categoria=${sub.id}`}
                    onClick={() => setOpen(false)}
                    className="block rounded-lg px-6 py-2 text-sm text-abyss-900/70 hover:bg-mist-100"
                  >
                    {sub.nombre}
                  </Link>
                ))}
              </div>
            ))}
            <Link
              href="/comprar"
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-2.5 text-sm font-medium text-abyss-900/80 hover:bg-mist-100"
            >
              Comprar en línea
            </Link>
            <Link
              href="/#mayoreo"
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-2.5 text-sm font-medium text-abyss-900/80 hover:bg-mist-100"
            >
              Mayoreo
            </Link>
            <div className="mt-2 border-t border-abyss-900/5 pt-3">
              <CuentaMenu variant="block" />
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
