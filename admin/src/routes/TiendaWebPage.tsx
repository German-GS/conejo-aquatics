import { useCallback, useEffect, useState } from "react";
import { Loader2, Store } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatColones, formatFecha } from "@/lib/format";
import { Modal } from "@/components/Modal";
import { inputClase } from "@/lib/estilos";

type EstadoPedido = "pendiente" | "listo" | "entregado" | "cancelado";

type PedidoWeb = {
  id: string;
  numero: number;
  estado: EstadoPedido;
  total: string;
  nombre: string;
  telefono: string;
  email: string | null;
  nota: string | null;
  creadoEn: string;
  ubicacion: { id: string; nombre: string; direccion: string | null };
  lineas: { itemId: string; nombre: string; cantidad: number; precioUnitario: string; subtotal: string }[];
  factura: { id: string; numeroConsecutivo: number } | null;
};

const ESTADO_LABEL: Record<EstadoPedido, string> = {
  pendiente: "Pendiente",
  listo: "Listo para retirar",
  entregado: "Entregado",
  cancelado: "Cancelado",
};

const ESTADO_CLASE: Record<EstadoPedido, string> = {
  pendiente: "bg-amber-50 text-amber-700",
  listo: "bg-turquoise-500/15 text-ocean-700",
  entregado: "bg-seafoam-50 text-seafoam-600",
  cancelado: "bg-red-50 text-red-600",
};

const METODOS = [
  { valor: "sinpe", texto: "SINPE Móvil" },
  { valor: "transferencia", texto: "Transferencia" },
  { valor: "efectivo", texto: "Efectivo" },
  { valor: "tarjeta", texto: "Tarjeta" },
];

// Pedidos de la tienda en línea: se preparan, se marcan listos, y al entregarse
// se facturan como venta de contado en el punto de retiro.
export default function TiendaWebPage() {
  const { tienePermiso } = useAuth();
  const puedeGestionar = tienePermiso("facturacion.gestionar");
  const [filtro, setFiltro] = useState<EstadoPedido | "todos">("pendiente");
  const [pedidos, setPedidos] = useState<PedidoWeb[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [entregando, setEntregando] = useState<PedidoWeb | null>(null);
  const [accion, setAccion] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const query = filtro === "todos" ? "" : `?estado=${filtro}`;
      setPedidos(await api.get<PedidoWeb[]>(`/pedidos${query}`));
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudieron cargar los pedidos.");
    }
  }, [filtro]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  async function ejecutar(pedido: PedidoWeb, ruta: string, metodo: "patch" | "post" = "post") {
    setAccion(pedido.id);
    setError(null);
    try {
      if (metodo === "patch") await api.patch(`/pedidos/${pedido.id}/${ruta}`, {});
      else await api.post(`/pedidos/${pedido.id}/${ruta}`, {});
      cargar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo completar la acción.");
    } finally {
      setAccion(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-abyss-900">Tienda en línea</h1>
          <p className="mt-1 text-sm text-abyss-900/60">Pedidos para retirar en tienda. Al entregar se factura y se cobra.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(["pendiente", "listo", "entregado", "cancelado", "todos"] as const).map((e) => (
            <button
              key={e}
              onClick={() => setFiltro(e)}
              className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                filtro === e ? "bg-ocean-700 text-white" : "bg-mist-100 text-abyss-900/70 hover:bg-mist-200"
              }`}
            >
              {e === "todos" ? "Todos" : ESTADO_LABEL[e]}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="mb-4 rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>}
      {pedidos === null && !error && (
        <div className="flex items-center gap-2 text-sm text-abyss-900/50">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
        </div>
      )}
      {pedidos && pedidos.length === 0 && (
        <div className="rounded-2xl border border-dashed border-abyss-900/15 p-8 text-center text-sm text-abyss-900/55">
          No hay pedidos en esta lista.
        </div>
      )}

      <div className="space-y-4">
        {pedidos?.map((p) => (
          <div key={p.id} className="rounded-2xl border border-abyss-900/10 bg-white p-5 shadow-sm">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 font-display text-base font-bold text-abyss-900">
                  <Store className="h-4 w-4 text-turquoise-500" />
                  Pedido #{p.numero} · {p.nombre}
                </p>
                <p className="text-xs text-abyss-900/55">
                  {formatFecha(p.creadoEn)} · {p.telefono}
                  {p.email ? ` · ${p.email}` : ""} · Retira en {p.ubicacion.nombre}
                </p>
                {p.nota && <p className="mt-1 text-xs italic text-abyss-900/55">“{p.nota}”</p>}
              </div>
              <span className={`rounded-md px-2.5 py-1 text-xs font-semibold ${ESTADO_CLASE[p.estado]}`}>
                {ESTADO_LABEL[p.estado]}
              </span>
            </div>

            <ul className="mb-3 divide-y divide-abyss-900/5 text-sm">
              {p.lineas.map((l) => (
                <li key={l.itemId} className="flex justify-between py-1.5">
                  <span>
                    {l.cantidad} × {l.nombre}
                  </span>
                  <span className="font-semibold">{formatColones(Number(l.subtotal))}</span>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-abyss-900/5 pt-3">
              <p className="text-sm">
                Total <span className="font-bold text-abyss-900">{formatColones(Number(p.total))}</span>
                {p.factura && <span className="ml-3 text-xs text-abyss-900/50">Factura #{p.factura.numeroConsecutivo}</span>}
              </p>
              {puedeGestionar && (p.estado === "pendiente" || p.estado === "listo") && (
                <div className="flex gap-2">
                  {p.estado === "pendiente" && (
                    <button
                      disabled={accion === p.id}
                      onClick={() => ejecutar(p, "listo", "patch")}
                      className="rounded-xl bg-mist-100 px-3.5 py-2 text-sm font-semibold text-ocean-700 hover:bg-mist-200 disabled:opacity-60"
                    >
                      Marcar listo
                    </button>
                  )}
                  <button
                    disabled={accion === p.id}
                    onClick={() => setEntregando(p)}
                    className="rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 px-3.5 py-2 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    Entregar y cobrar
                  </button>
                  <button
                    disabled={accion === p.id}
                    onClick={() => ejecutar(p, "cancelar")}
                    className="rounded-xl px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
                  >
                    Cancelar
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {entregando && (
        <EntregarModal
          pedido={entregando}
          onClose={() => setEntregando(null)}
          onDone={() => {
            setEntregando(null);
            cargar();
          }}
        />
      )}
    </div>
  );
}

function EntregarModal({
  pedido,
  onClose,
  onDone,
}: {
  pedido: PedidoWeb;
  onClose: () => void;
  onDone: () => void;
}) {
  const [metodo, setMetodo] = useState("sinpe");
  const [referencia, setReferencia] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmar() {
    setEnviando(true);
    setError(null);
    try {
      await api.post(`/pedidos/${pedido.id}/entregar`, {
        metodoPago: metodo,
        ...(referencia.trim() && { referencia: referencia.trim() }),
      });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo entregar el pedido.");
      setEnviando(false);
    }
  }

  return (
    <Modal titulo={`Entregar pedido #${pedido.numero}`} icono={<Store className="h-4 w-4" />} ancho="sm" capa={60} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-abyss-900/65">
          Se factura {formatColones(Number(pedido.total))} de contado en {pedido.ubicacion.nombre} y la mercancía sale de ese punto.
        </p>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Cómo pagó</label>
          <select value={metodo} onChange={(e) => setMetodo(e.target.value)} className={`${inputClase} appearance-none`}>
            {METODOS.map((m) => (
              <option key={m.valor} value={m.valor}>
                {m.texto}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
            Referencia <span className="font-normal text-abyss-900/45">(opcional)</span>
          </label>
          <input value={referencia} onChange={(e) => setReferencia(e.target.value)} className={inputClase} placeholder="Número de SINPE o transferencia" />
        </div>
        {error && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>}
        <div className="flex gap-3">
          <button onClick={onClose} className="flex-1 rounded-xl border border-abyss-900/10 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100">
            Volver
          </button>
          <button
            onClick={confirmar}
            disabled={enviando}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {enviando && <Loader2 className="h-4 w-4 animate-spin" />}
            Facturar y entregar
          </button>
        </div>
      </div>
    </Modal>
  );
}
