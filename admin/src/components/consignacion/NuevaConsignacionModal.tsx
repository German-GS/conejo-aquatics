import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Handshake, Loader2, Search } from "lucide-react";
import { ApiError } from "@/lib/api";
import { Modal } from "@/components/Modal";
import { crearPedidoReposicion, productosPedido, type ProductoPedido } from "@/lib/acuarioPortal";
import { EnlaceCopiable } from "./EnlaceCopiable";

const campo = "w-full rounded-lg border border-abyss-900/10 bg-white px-3 py-2 text-sm outline-none focus:border-turquoise-500";
const MAX_FILAS = 40;

// Nueva consignación a mano: Conejo arma el pedido de un acuario (qué se le lleva y cuánto) y recibe un
// enlace para mandárselo cuando le avisa que va para allá. El acuario lo abre, ve lo que va a recibir y,
// al entregarse, confirma lo que le llegó y firma.
export function NuevaConsignacionModal({
  acuarios,
  inicial,
  onClose,
  onCreado,
}: {
  acuarios: { id: string; nombre: string }[];
  inicial?: string;
  onClose: () => void;
  onCreado: () => void;
}) {
  const [acuarioId, setAcuarioId] = useState(inicial ?? acuarios[0]?.id ?? "");
  const [productos, setProductos] = useState<ProductoPedido[] | null>(null);
  const [cantidades, setCantidades] = useState<Record<string, number>>({});
  const [busqueda, setBusqueda] = useState("");
  const [nota, setNota] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [resultado, setResultado] = useState<{ numero: number; url: string } | null>(null);

  useEffect(() => {
    if (!acuarioId) return;
    setProductos(null);
    setCantidades({});
    productosPedido(acuarioId)
      .then(setProductos)
      .catch((err) => setError(err instanceof ApiError ? err.message : "No se pudieron cargar los productos."));
  }, [acuarioId]);

  const lineas = Object.entries(cantidades).filter(([, c]) => c > 0).map(([itemId, cantidad]) => ({ itemId, cantidad }));
  const unidades = lineas.reduce((n, l) => n + l.cantidad, 0);

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const lista = (productos ?? []).filter((p) => !q || p.nombre.toLowerCase().includes(q) || (p.codigo ?? "").toLowerCase().includes(q));
    // Lo ya elegido siempre se ve, aunque no coincida con la búsqueda.
    const elegidos = (productos ?? []).filter((p) => (cantidades[p.itemId] ?? 0) > 0 && !lista.includes(p));
    return [...elegidos, ...lista].slice(0, MAX_FILAS + elegidos.length);
  }, [productos, busqueda, cantidades]);

  function poner(p: ProductoPedido, valor: number) {
    const v = Math.min(p.disponible, Math.max(0, Math.floor(valor || 0)));
    setCantidades((prev) => ({ ...prev, [p.itemId]: v }));
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setGuardando(true);
    try {
      const r = await crearPedidoReposicion(acuarioId, lineas, nota.trim() || undefined);
      setResultado({ numero: r.numero, url: r.url });
      onCreado();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo crear el pedido.");
    } finally {
      setGuardando(false);
    }
  }

  if (resultado) {
    const nombre = acuarios.find((a) => a.id === acuarioId)?.nombre ?? "";
    return (
      <Modal titulo={`Pedido #${resultado.numero} creado`} subtitulo={nombre} icono={<Handshake className="h-4 w-4" />} ancho="md" onClose={onClose}>
        <div className="space-y-4">
          <p className="text-sm text-abyss-900/65">
            El pedido quedó en <strong>Pedidos</strong> para prepararlo y enviarlo. Este es el enlace para el acuario: mandáselo
            por WhatsApp cuando le avises que vas para allá. Desde ahí ve lo que le llevás y, al entregárselo, confirma lo que
            le llegó y firma.
          </p>
          <EnlaceCopiable url={resultado.url} nota="El sistema no lo envía solo. Si lo perdés, en el detalle del pedido podés generar uno nuevo (el anterior deja de funcionar)." />
          <div className="flex items-center justify-between gap-3">
            <Link to={`/seguimiento?tipo=acuario&ubicacion=${acuarioId}`} onClick={onClose} className="text-sm font-semibold text-ocean-700 hover:underline">
              Ir a Pedidos
            </Link>
            <button onClick={onClose} className="rounded-xl bg-ocean-700 px-4 py-2 text-sm font-semibold text-white">
              Listo
            </button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal titulo="Nueva consignación" subtitulo="Armá lo que le vas a llevar al acuario" icono={<Handshake className="h-4 w-4" />} ancho="md" onClose={onClose}>
      <form onSubmit={guardar} className="space-y-4" noValidate>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Acuario</label>
          <select value={acuarioId} onChange={(e) => setAcuarioId(e.target.value)} className={campo}>
            {acuarios.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nombre}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Productos</label>
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/40" />
            <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar por nombre o código" className={`${campo} pl-9`} />
          </div>
          {productos === null && !error && (
            <p className="flex items-center gap-2 text-sm text-abyss-900/50">
              <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
            </p>
          )}
          {productos && productos.length === 0 && <p className="text-sm text-abyss-900/60">No hay productos con existencia libre en el local principal.</p>}
          <div className="max-h-72 divide-y divide-abyss-900/5 overflow-y-auto rounded-xl border border-abyss-900/10">
            {visibles.map((p) => (
              <div key={p.itemId} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className="truncate text-abyss-900">{p.nombre}</p>
                  <p className="text-xs text-abyss-900/50">
                    Disponible: {p.disponible} · En el acuario: {p.enAcuario}
                  </p>
                </div>
                <input
                  type="number"
                  min={0}
                  max={p.disponible}
                  value={cantidades[p.itemId] || ""}
                  placeholder="0"
                  onChange={(e) => poner(p, Number(e.target.value))}
                  aria-label={`Cantidad de ${p.nombre}`}
                  className="w-20 shrink-0 rounded-lg border border-abyss-900/10 px-2 py-1 text-right text-sm"
                />
              </div>
            ))}
          </div>
          {productos && productos.length > MAX_FILAS && !busqueda && (
            <p className="mt-1 text-xs text-abyss-900/50">Se muestran los primeros {MAX_FILAS}. Usá la búsqueda para encontrar los demás.</p>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Nota (opcional)</label>
          <textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={2} className={campo} />
        </div>

        {error && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={lineas.length === 0 || guardando}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {guardando && <Loader2 className="h-4 w-4 animate-spin" />}
          {lineas.length === 0 ? "Elegí al menos un producto" : `Crear pedido (${unidades} unidades) y generar enlace`}
        </button>
      </form>
    </Modal>
  );
}
