import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { FileText, Layers, Loader2, Package, Search, User, X } from "lucide-react";
import { api } from "@/lib/api";

type Resultado = {
  tipo: "producto" | "lote" | "cliente" | "factura";
  id: string;
  titulo: string;
  detalle: string;
  to: string;
};

const GRUPOS = {
  producto: { titulo: "Productos", icono: Package },
  lote: { titulo: "Lotes", icono: Layers },
  cliente: { titulo: "Clientes", icono: User },
  factura: { titulo: "Facturas", icono: FileText },
} as const;

// Búsqueda global de la barra superior: productos, lotes, clientes y facturas
// (cada persona ve solo lo de las áreas a las que tiene acceso). Se abre con "/"
// o Ctrl/⌘+K, se navega con las flechas y Enter abre el resultado.
export function BuscadorGlobal({
  autoFocus = false,
  onCerrar,
}: {
  autoFocus?: boolean;
  onCerrar?: () => void;
}) {
  const navigate = useNavigate();
  const ubicacion = useLocation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [resultados, setResultados] = useState<Resultado[]>([]);
  const [cargando, setCargando] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(0);
  const [buscado, setBuscado] = useState("");

  // Búsqueda con pausa de 250 ms; ignora respuestas viejas si se sigue escribiendo.
  useEffect(() => {
    const texto = q.trim();
    if (texto.length < 2) {
      setResultados([]);
      setBuscado("");
      setCargando(false);
      return;
    }
    let vigente = true;
    setCargando(true);
    const t = setTimeout(() => {
      api
        .get<Resultado[]>(`/busqueda?q=${encodeURIComponent(texto)}`)
        .then((r) => {
          if (!vigente) return;
          setResultados(r);
          setActivo(0);
          setBuscado(texto);
        })
        .catch(() => vigente && setResultados([]))
        .finally(() => vigente && setCargando(false));
    }, 250);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [q]);

  // Al CAMBIAR de pantalla se cierra y se limpia (no al montarse: en celular el
  // panel se monta justo al abrirlo y se cerraría solo).
  const rutaAnterior = useRef(ubicacion.pathname + ubicacion.search);
  useEffect(() => {
    const ruta = ubicacion.pathname + ubicacion.search;
    if (ruta === rutaAnterior.current) return;
    rutaAnterior.current = ruta;
    setAbierto(false);
    setQ("");
    onCerrar?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ubicacion.pathname, ubicacion.search]);

  // Atajos globales: "/" y Ctrl/⌘+K enfocan la búsqueda.
  useEffect(() => {
    function alTeclear(e: KeyboardEvent) {
      const el = document.activeElement;
      const escribiendo =
        el instanceof HTMLInputElement ||
        el instanceof HTMLTextAreaElement ||
        el instanceof HTMLSelectElement ||
        (el as HTMLElement | null)?.isContentEditable;
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !escribiendo)) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    }
    document.addEventListener("keydown", alTeclear);
    return () => document.removeEventListener("keydown", alTeclear);
  }, []);

  const ir = useCallback(
    (r: Resultado) => {
      navigate(r.to);
      setAbierto(false);
      setQ("");
      inputRef.current?.blur();
    },
    [navigate],
  );

  function alTeclearEnInput(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      setAbierto(false);
      inputRef.current?.blur();
      onCerrar?.();
    } else if (e.key === "ArrowDown" && resultados.length > 0) {
      e.preventDefault();
      setActivo((a) => (a + 1) % resultados.length);
    } else if (e.key === "ArrowUp" && resultados.length > 0) {
      e.preventDefault();
      setActivo((a) => (a - 1 + resultados.length) % resultados.length);
    } else if (e.key === "Enter" && resultados[activo]) {
      e.preventDefault();
      ir(resultados[activo]);
    }
  }

  const hayTexto = q.trim().length >= 2;
  const mostrarPanel = abierto && hayTexto;

  // Resultados agrupados por tipo, pero con un índice global para el teclado.
  let indice = -1;
  const grupos = (Object.keys(GRUPOS) as (keyof typeof GRUPOS)[])
    .map((tipo) => ({ tipo, items: resultados.filter((r) => r.tipo === tipo) }))
    .filter((g) => g.items.length > 0);

  return (
    <div className="relative w-full">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/35" />
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-expanded={mostrarPanel}
        aria-autocomplete="list"
        autoFocus={autoFocus}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setAbierto(true);
        }}
        onFocus={() => setAbierto(true)}
        onKeyDown={alTeclearEnInput}
        placeholder="Buscar producto, lote, cliente, factura…"
        className="w-full rounded-full border border-abyss-900/10 bg-mist-50 py-2 pl-9 pr-16 text-sm outline-none transition-colors placeholder:text-abyss-900/35 focus:border-turquoise-500 focus:bg-white focus:ring-2 focus:ring-turquoise-500/15"
      />
      <span className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center">
        {cargando ? (
          <Loader2 className="h-4 w-4 animate-spin text-abyss-900/35" />
        ) : q ? (
          <button
            type="button"
            aria-label="Borrar búsqueda"
            onClick={() => {
              setQ("");
              inputRef.current?.focus();
            }}
            className="rounded-full p-0.5 text-abyss-900/40 hover:bg-mist-100"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <kbd className="hidden rounded border border-abyss-900/10 bg-white px-1.5 text-[10px] font-semibold text-abyss-900/35 sm:block">
            /
          </kbd>
        )}
      </span>

      {mostrarPanel && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setAbierto(false)} />
          <div className="absolute left-0 right-0 z-20 mt-2 max-h-[70vh] min-w-[18rem] overflow-y-auto rounded-2xl border border-abyss-900/5 bg-white py-1.5 shadow-xl shadow-abyss-950/10">
            {cargando && resultados.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-abyss-900/40">Buscando…</p>
            ) : buscado === q.trim() && resultados.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-abyss-900/45">
                Sin resultados para «{q.trim()}».
              </p>
            ) : (
              grupos.map((g) => {
                const Icono = GRUPOS[g.tipo].icono;
                return (
                  <div key={g.tipo}>
                    <p className="px-4 pb-1 pt-2.5 text-[11px] font-semibold uppercase tracking-wide text-abyss-900/40">
                      {GRUPOS[g.tipo].titulo}
                    </p>
                    {g.items.map((r) => {
                      indice += 1;
                      const i = indice;
                      return (
                        <button
                          key={`${r.tipo}-${r.id}`}
                          type="button"
                          onMouseEnter={() => setActivo(i)}
                          onClick={() => ir(r)}
                          className={`flex w-full items-center gap-3 px-4 py-2 text-left ${
                            i === activo ? "bg-mist-100" : ""
                          }`}
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-mist-100 text-ocean-700">
                            <Icono className="h-4 w-4" />
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-abyss-900">{r.titulo}</span>
                            <span className="block truncate text-xs text-abyss-900/50">{r.detalle}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
}
