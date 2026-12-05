import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Loader2, Store, Handshake } from "lucide-react";
import { ApiError } from "@/lib/api";
import { formatColones } from "@/lib/format";
import { useUbicaciones } from "@/lib/ubicaciones";
import {
  ETAPA_COLOR,
  tablero,
  tiempoEnEtapa,
  type ColumnaTablero,
  type Etapa,
  type TarjetaPedido,
  type TipoPedido,
} from "@/lib/seguimiento";
import { PedidoDrawer } from "@/components/seguimiento/PedidoDrawer";

// Etapas que se muestran como columnas (el cancelado aparece solo si se pide).
const ETAPAS_COLUMNA: Etapa[] = ["recibido", "preparacion", "listo_envio", "en_camino", "enviado", "confirmado"];

// Tablero de pedidos: tienda en línea y reposiciones de acuarios, por etapa, el más antiguo primero.
export default function SeguimientoPage() {
  const [params, setParams] = useSearchParams();
  const tipo = (params.get("tipo") as TipoPedido | null) ?? undefined;
  const ubicacionId = params.get("ubicacion") ?? "";
  const [mostrarCancelados, setMostrarCancelados] = useState(false);
  const [columnas, setColumnas] = useState<ColumnaTablero[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [abierto, setAbierto] = useState<{ tipo: TipoPedido; id: string } | null>(null);
  const { ubicaciones } = useUbicaciones();

  const cargar = useCallback(async () => {
    try {
      const r = await tablero({ tipo, ubicacionId: ubicacionId || undefined });
      setColumnas(r.columnas);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cargar el tablero.");
    }
  }, [tipo, ubicacionId]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  function cambiarFiltro(clave: "tipo" | "ubicacion", valor: string) {
    const nuevo = new URLSearchParams(params);
    if (valor) nuevo.set(clave, valor);
    else nuevo.delete(clave);
    setParams(nuevo);
  }

  const visibles = (columnas ?? []).filter((c) => ETAPAS_COLUMNA.includes(c.etapa) || (mostrarCancelados && c.etapa === "cancelado"));
  const totalActivos = (columnas ?? []).filter((c) => c.etapa !== "confirmado" && c.etapa !== "cancelado").reduce((n, c) => n + c.pedidos.length, 0);

  return (
    <div className="mx-auto max-w-[1400px] px-6 py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-abyss-900">Pedidos</h1>
          <p className="mt-1 text-sm text-abyss-900/60">
            {columnas ? `${totalActivos} en curso` : "Cargando…"} · tienda en línea y reposiciones de acuarios, del más antiguo al más reciente.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {[
            { valor: "", texto: "Todos" },
            { valor: "web", texto: "Tienda" },
            { valor: "acuario", texto: "Acuarios" },
          ].map((o) => (
            <button
              key={o.valor}
              onClick={() => cambiarFiltro("tipo", o.valor)}
              className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                (tipo ?? "") === o.valor ? "bg-ocean-700 text-white" : "bg-mist-100 text-abyss-900/70 hover:bg-mist-200"
              }`}
            >
              {o.texto}
            </button>
          ))}
          <select
            value={ubicacionId}
            onChange={(e) => cambiarFiltro("ubicacion", e.target.value)}
            className="rounded-full border border-abyss-900/10 bg-white px-3 py-1.5 text-sm"
          >
            <option value="">Todos los puntos</option>
            {(ubicaciones ?? []).map((u) => (
              <option key={u.id} value={u.id}>
                {u.nombre}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-sm text-abyss-900/70">
            <input type="checkbox" checked={mostrarCancelados} onChange={(e) => setMostrarCancelados(e.target.checked)} />
            Mostrar cancelados
          </label>
        </div>
      </div>

      {error && <p className="mb-4 rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>}
      {!columnas && !error && (
        <div className="flex items-center gap-2 text-sm text-abyss-900/50">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
        </div>
      )}

      {columnas && (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {visibles.map((c) => (
            <div key={c.etapa} className="flex w-64 min-w-[16rem] flex-col rounded-2xl bg-mist-50/70 p-3">
              <div className="mb-3 flex items-center justify-between px-1">
                <p className="text-sm font-semibold text-abyss-900">{c.texto}</p>
                <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-abyss-900/60 ring-1 ring-abyss-900/10">
                  {c.pedidos.length}
                </span>
              </div>
              <div className="space-y-2.5">
                {c.pedidos.length === 0 && <p className="px-1 py-4 text-center text-xs text-abyss-900/40">Sin pedidos</p>}
                {c.pedidos.map((p) => (
                  <Tarjeta key={`${p.tipo}-${p.id}`} pedido={p} onAbrir={() => setAbierto({ tipo: p.tipo, id: p.id })} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {abierto && (
        <PedidoDrawer
          tipo={abierto.tipo}
          id={abierto.id}
          onClose={() => setAbierto(null)}
          onCambio={cargar}
        />
      )}
    </div>
  );
}

function Tarjeta({ pedido: p, onAbrir }: { pedido: TarjetaPedido; onAbrir: () => void }) {
  const urgente = p.etapa === "recibido" ? p.horasEnEtapa >= 4 : p.horasEnEtapa >= 48;
  const Icono = p.tipo === "web" ? Store : Handshake;
  return (
    <button
      onClick={onAbrir}
      className={`w-full rounded-xl bg-white p-3.5 text-left shadow-sm ring-1 transition hover:shadow-md ${
        urgente ? "ring-amber-300" : "ring-abyss-900/5"
      }`}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-abyss-900/60">
          <Icono className="h-3.5 w-3.5 text-turquoise-500" />
          {p.referencia}
        </span>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${urgente ? "bg-amber-50 text-amber-700 ring-amber-200" : "bg-mist-50 text-abyss-900/55 ring-abyss-900/5"}`}>
          {tiempoEnEtapa(p.horasEnEtapa)}
        </span>
      </div>
      <p className="truncate text-sm font-semibold text-abyss-900">{p.cliente}</p>
      <p className="truncate text-xs text-abyss-900/55">
        {p.tipo === "web" ? `Retira en ${p.ubicacion}` : "Reposición de consignación"}
      </p>
      <div className="mt-2 flex items-center justify-between text-xs text-abyss-900/65">
        <span>{p.unidades} unidades</span>
        {p.total && <span className="font-semibold text-abyss-900">{formatColones(Number(p.total))}</span>}
      </div>
      {p.etapa === "recibido" && <span className={`mt-2 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ring-1 ${ETAPA_COLOR.recibido}`}>Por preparar</span>}
    </button>
  );
}
