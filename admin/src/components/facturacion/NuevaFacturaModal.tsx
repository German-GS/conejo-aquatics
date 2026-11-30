import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Gift,
  Loader2,
  Minus,
  Plus,
  Search,
  Store,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatColones, redondear } from "@/lib/format";
import { SelectorUbicacion } from "@/components/inventario/SelectorUbicacion";
import { principalDe, useUbicaciones } from "@/lib/ubicaciones";
import type { Cliente } from "@/lib/clientes";
import type { InventarioItem } from "@/lib/inventario";
import {
  METODOS_PAGO,
  METODO_PAGO_LABELS,
  numeroFactura,
  type CondicionPago,
  type Factura,
  type MetodoPago,
  type PoliticaDescuento,
  type TipoVenta,
} from "@/lib/facturas";
import { NuevoClienteModal } from "@/components/clientes/NuevoClienteModal";
import { ComprobanteCampo } from "@/components/pagos/ComprobanteCampo";
import { inputBase } from "@/lib/estilos";

const PLAZOS_CREDITO = [8, 15, 30, 45, 60];

function fechaVencimientoDesdeHoy(dias: number): string {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return d.toLocaleDateString("es-CR", { day: "numeric", month: "long", year: "numeric" });
}

// Un descuento se escribe en % o en ₡; al backend siempre viaja el monto en ₡.
type Descuento = { modo: "pct" | "mon"; valor: number };
const SIN_DESCUENTO: Descuento = { modo: "pct", valor: 0 };
const montoDescuento = (d: Descuento, base: number) =>
  Math.min(base, Math.max(0, redondear(d.modo === "pct" ? (base * d.valor) / 100 : d.valor)));

type LineaForm = {
  itemId: string;
  nombre: string;
  codigo: string | null;
  cantidad: number;
  precioDetalle: number;
  precioMayoreo: number;
  costo: number;
  descuento: Descuento;
  // Promoción al por mayor del producto («lleve N, regalan M»), si la tiene.
  promoLleve: number | null;
  promoRegalo: number | null;
};

type PagoForm = {
  clave: number;
  metodo: MetodoPago;
  monto: number;
  referencia: string;
  recibido: number | null;
  // Foto o PDF del comprobante (transferencia, SINPE, tarjeta…): se sube al crear la factura.
  comprobante: File | null;
};

const precioSegun = (tipo: TipoVenta, l: Pick<LineaForm, "precioDetalle" | "precioMayoreo">) =>
  tipo === "mayoreo" ? l.precioMayoreo : l.precioDetalle;

function DescuentoInput({
  valor,
  onChange,
  disabled,
  ancho = "w-20",
}: {
  valor: Descuento;
  onChange: (d: Descuento) => void;
  disabled?: boolean;
  ancho?: string;
}) {
  return (
    <div className="flex items-center gap-1">
      <input
        type="number"
        min={0}
        step={valor.modo === "pct" ? 0.5 : 100}
        disabled={disabled}
        value={valor.valor || ""}
        placeholder="0"
        onChange={(e) => onChange({ ...valor, valor: Math.max(0, Number(e.target.value)) })}
        className={`${ancho} rounded-lg border border-abyss-900/10 bg-white px-2 py-1.5 text-right text-sm disabled:opacity-40`}
      />
      <div className="flex overflow-hidden rounded-lg ring-1 ring-abyss-900/10">
        {(["pct", "mon"] as const).map((m) => (
          <button
            key={m}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ modo: m, valor: 0 })}
            className={`px-2 py-1.5 text-xs font-bold transition-colors disabled:opacity-40 ${
              valor.modo === m ? "bg-ocean-700 text-white" : "bg-white text-abyss-900/50 hover:bg-mist-100"
            }`}
          >
            {m === "pct" ? "%" : "₡"}
          </button>
        ))}
      </div>
    </div>
  );
}

export function NuevaFacturaModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (factura: Factura) => void;
}) {
  const { tienePermiso } = useAuth();
  const puedeCrearCliente = tienePermiso("clientes.gestionar");

  const [clientes, setClientes] = useState<Cliente[] | null>(null);
  const [items, setItems] = useState<InventarioItem[] | null>(null);
  const [politica, setPolitica] = useState<PoliticaDescuento>({ descuentoMaximoPct: 10, sinLimite: false });
  const [clienteId, setClienteId] = useState("");
  const [nombreCliente, setNombreCliente] = useState("");
  // Al por mayor o al detalle: se marca al facturar. Al elegir cliente arranca con
  // el tipo de ese cliente, pero se puede cambiar; no se puede facturar sin uno.
  const [tipoVenta, setTipoVenta] = useState<TipoVenta | null>(null);
  const eligioTipoAMano = useRef(false);
  const [condicion, setCondicion] = useState<CondicionPago>("contado");
  const [diasCredito, setDiasCredito] = useState(30);
  const [lineas, setLineas] = useState<LineaForm[]>([]);
  const [descuentoGlobal, setDescuentoGlobal] = useState<Descuento>(SIN_DESCUENTO);
  const [motivo, setMotivo] = useState("");
  const [nota, setNota] = useState("");

  // Pagos de contado: por defecto uno solo, en efectivo, por el total.
  const clavePago = useRef(1);
  const [pagos, setPagos] = useState<PagoForm[]>([
    { clave: 0, metodo: "efectivo", monto: 0, referencia: "", recibido: null, comprobante: null },
  ]);
  const pagoEditado = useRef(false);

  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  // La factura ya se emitió pero algún comprobante no subió: se avisa y se sale con «Continuar».
  const [facturaCreada, setFacturaCreada] = useState<Factura | null>(null);
  const [clienteNuevoAbierto, setClienteNuevoAbierto] = useState(false);

  // Buscador de productos
  const [busqueda, setBusqueda] = useState("");
  const [resaltado, setResaltado] = useState(0);
  const [buscadorAbierto, setBuscadorAbierto] = useState(false);
  const buscadorRef = useRef<HTMLInputElement>(null);

  // Selector de cliente
  const [clienteAbierto, setClienteAbierto] = useState(false);
  // De qué ubicación sale la mercancía (por defecto, el local principal) y cuánto hay allí.
  const { ubicaciones } = useUbicaciones();
  const [ubicacionElegida, setUbicacionElegida] = useState("");
  const ubicacionId = ubicacionElegida || principalDe(ubicaciones ?? null)?.id || "";
  const [stockEnUbicacion, setStockEnUbicacion] = useState<Map<string, number>>(new Map());
  const stockDe = (itemId: string) => stockEnUbicacion.get(itemId) ?? 0;
  const nombreUbicacionElegida = ubicaciones?.find((u) => u.id === ubicacionId)?.nombre ?? "la ubicación";

  useEffect(() => {
    if (!ubicacionId) return;
    api
      .get<{ itemId: string; cantidad: number }[]>(`/inventario/ubicaciones/${ubicacionId}/stock`)
      .then((filas) => setStockEnUbicacion(new Map(filas.map((f) => [f.itemId, f.cantidad]))))
      .catch(() => setStockEnUbicacion(new Map()));
  }, [ubicacionId]);
  const [busquedaCliente, setBusquedaCliente] = useState("");
  const clienteRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    Promise.all([
      api.get<Cliente[]>("/clientes"),
      api.get<InventarioItem[]>("/inventario/catalogo"),
      api.get<PoliticaDescuento>("/facturas/politica"),
    ])
      .then(([c, i, p]) => {
        setClientes(c);
        setItems(i);
        setPolitica(p);
        // Se arranca en el mostrador: es la venta más común y no pide datos.
        const mostrador = c.find((x) => x.tipoCliente === "anonimo");
        if (mostrador) {
          setClienteId(mostrador.id);
          elegirTipo("detalle", false);
        }
      })
      .catch((err) =>
        setError(err instanceof ApiError ? err.message : "No se pudo cargar clientes/productos."),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!clienteAbierto) return;
    const cerrar = (e: MouseEvent) => {
      if (clienteRef.current && !clienteRef.current.contains(e.target as Node)) setClienteAbierto(false);
    };
    document.addEventListener("mousedown", cerrar);
    return () => document.removeEventListener("mousedown", cerrar);
  }, [clienteAbierto]);

  const cliente = clientes?.find((c) => c.id === clienteId) ?? null;
  const esMostrador = cliente?.tipoCliente === "anonimo";

  function elegirTipo(tipo: TipoVenta, aMano = true) {
    if (aMano) eligioTipoAMano.current = true;
    setTipoVenta(tipo);
  }

  function elegirCliente(c: Cliente) {
    setClienteId(c.id);
    setClienteAbierto(false);
    setBusquedaCliente("");
    if (c.tipoCliente === "anonimo") {
      setCondicion("contado");
    } else {
      setNombreCliente("");
      if (!eligioTipoAMano.current) elegirTipo(c.tipoCliente === "mayorista" ? "mayoreo" : "detalle", false);
    }
  }

  const clientesFiltrados = useMemo(() => {
    const q = busquedaCliente.trim().toLowerCase();
    const reales = (clientes ?? []).filter((c) => c.tipoCliente !== "anonimo" && c.activo);
    const lista = q
      ? reales.filter(
          (c) =>
            c.nombre.toLowerCase().includes(q) ||
            (c.email ?? "").toLowerCase().includes(q) ||
            (c.telefono ?? "").includes(q),
        )
      : reales;
    return lista.slice(0, 30);
  }, [clientes, busquedaCliente]);

  // ---- Productos ----
  const resultados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!items || !q) return [];
    return items
      .filter((i) => i.nombre.toLowerCase().includes(q) || (i.codigo ?? "").toLowerCase().includes(q))
      .sort((a, b) => {
        // El código exacto va primero (lector de código de barras), luego lo que EMPIEZA con el texto.
        const ea = (a.codigo ?? "").toLowerCase() === q ? 0 : a.nombre.toLowerCase().startsWith(q) ? 1 : 2;
        const eb = (b.codigo ?? "").toLowerCase() === q ? 0 : b.nombre.toLowerCase().startsWith(q) ? 1 : 2;
        return ea - eb || a.nombre.localeCompare(b.nombre);
      })
      .slice(0, 8);
  }, [items, busqueda]);

  function agregarProducto(item: InventarioItem) {
    if (stockDe(item.id) <= 0) return;
    setLineas((prev) => {
      const existe = prev.find((l) => l.itemId === item.id);
      if (existe) {
        return prev.map((l) => (l.itemId === item.id ? { ...l, cantidad: l.cantidad + 1 } : l));
      }
      return [
        ...prev,
        {
          itemId: item.id,
          nombre: item.nombre,
          codigo: item.codigo,
          cantidad: 1,
          precioDetalle: Number(item.precioDetalle),
          precioMayoreo: Number(item.precioMayoreo),
          costo: Number(item.costoUnitario ?? 0),
          descuento: SIN_DESCUENTO,
          promoLleve: item.promoLleve,
          promoRegalo: item.promoRegalo,
        },
      ];
    });
    setBusqueda("");
    setResaltado(0);
    buscadorRef.current?.focus();
  }

  function teclasBuscador(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setResaltado((r) => Math.min(r + 1, Math.max(resultados.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setResaltado((r) => Math.max(r - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      // Los lectores de código de barras "escriben" el código y mandan Enter.
      const elegido = resultados[resaltado] ?? resultados[0];
      if (elegido) agregarProducto(elegido);
    } else if (e.key === "Escape") {
      setBusqueda("");
      setBuscadorAbierto(false);
    }
  }

  // Unidades que se regalan: solo en ventas al por mayor, por cada tramo completo de «lleve N».
  // El servidor las vuelve a calcular; esto es para mostrarlas antes de facturar.
  const bonificadas = (l: LineaForm) =>
    tipoVenta === "mayoreo" && l.promoLleve && l.promoRegalo
      ? Math.floor(l.cantidad / l.promoLleve) * l.promoRegalo
      : 0;

  function actualizarLinea(itemId: string, cambios: Partial<LineaForm>) {
    setLineas((prev) => prev.map((l) => (l.itemId === itemId ? { ...l, ...cambios } : l)));
  }

  // ---- Totales ----
  const calculo = useMemo(() => {
    const filas = lineas.map((l) => {
      const precio = tipoVenta ? precioSegun(tipoVenta, l) : 0;
      const bruto = redondear(precio * l.cantidad);
      const desc = montoDescuento(l.descuento, bruto);
      return { precio, bruto, desc, neto: redondear(bruto - desc) };
    });
    const brutoLista = redondear(filas.reduce((s, f) => s + f.bruto, 0));
    const descLineas = redondear(filas.reduce((s, f) => s + f.desc, 0));
    const sumaLineas = redondear(brutoLista - descLineas);
    const descGlobal = montoDescuento(descuentoGlobal, sumaLineas);
    const total = redondear(sumaLineas - descGlobal);
    const descTotal = redondear(descLineas + descGlobal);
    const pct = brutoLista > 0 ? (descTotal / brutoLista) * 100 : 0;
    return { filas, brutoLista, descLineas, sumaLineas, descGlobal, total, descTotal, pct };
  }, [lineas, tipoVenta, descuentoGlobal]);

  const excedeLimite = !politica.sinLimite && calculo.pct > politica.descuentoMaximoPct + 0.0001;
  const hayDescuento = calculo.descTotal > 0;

  // Línea por debajo del costo (descuento de línea + parte del descuento total).
  const proporcionGlobal = calculo.sumaLineas > 0 ? calculo.descGlobal / calculo.sumaLineas : 0;
  const bajoCosto = (i: number) => {
    const l = lineas[i];
    const f = calculo.filas[i];
    if (!l || !f || l.costo <= 0 || l.cantidad < 1) return false;
    return (f.neto * (1 - proporcionGlobal)) / l.cantidad < l.costo - 0.01;
  };
  const algunoBajoCosto = lineas.some((_, i) => bajoCosto(i));
  const bloqueadoPorCosto = algunoBajoCosto && !politica.sinLimite;

  // El pago único sigue al total hasta que se edite a mano.
  useEffect(() => {
    if (pagoEditado.current) return;
    setPagos((prev) => (prev.length === 1 ? [{ ...prev[0], monto: calculo.total }] : prev));
  }, [calculo.total]);

  const sumaPagos = redondear(pagos.reduce((s, p) => s + (Number(p.monto) || 0), 0));
  const faltaPagar = redondear(calculo.total - sumaPagos);

  function actualizarPago(clave: number, cambios: Partial<PagoForm>) {
    pagoEditado.current = true;
    setPagos((prev) => prev.map((p) => (p.clave === clave ? { ...p, ...cambios } : p)));
  }

  function dividirPago() {
    pagoEditado.current = true;
    setPagos((prev) => {
      const restante = Math.max(0, redondear(calculo.total - prev.reduce((s, p) => s + p.monto, 0)));
      // Si el pago único ya cubría todo, se parte a la mitad para que haya algo que repartir.
      if (restante === 0 && prev.length === 1) {
        const mitad = redondear(prev[0].monto / 2);
        return [
          { ...prev[0], monto: redondear(prev[0].monto - mitad), recibido: null, comprobante: null },
          { clave: clavePago.current++, metodo: "tarjeta", monto: mitad, referencia: "", recibido: null, comprobante: null },
        ];
      }
      return [
        ...prev,
        { clave: clavePago.current++, metodo: "tarjeta", monto: restante, referencia: "", recibido: null, comprobante: null },
      ];
    });
  }

  function quitarPago(clave: number) {
    setPagos((prev) => {
      const sig = prev.filter((p) => p.clave !== clave);
      if (sig.length === 1) {
        pagoEditado.current = false;
        return [{ ...sig[0], monto: calculo.total }];
      }
      return sig;
    });
  }

  async function handleSubmit() {
    if (!clienteId) return setError("Elegí un cliente (o el mostrador).");
    if (!tipoVenta) return setError("Marcá si la venta es al por mayor o al detalle.");
    if (lineas.length === 0) return setError("Agregá al menos un producto.");
    if (lineas.some((l) => l.cantidad < 1 || !Number.isInteger(l.cantidad))) {
      return setError("Las cantidades tienen que ser números enteros de 1 en adelante.");
    }
    const sinStock = lineas.find((l) => l.cantidad + bonificadas(l) > stockDe(l.itemId));
    if (sinStock) {
      return setError(
        `«${sinStock.nombre}»: solo hay ${stockDe(sinStock.itemId)} en ${nombreUbicacionElegida} (pedido: ${sinStock.cantidad + bonificadas(sinStock)}${bonificadas(sinStock) ? ", con la bonificación" : ""}).`,
      );
    }
    if (calculo.total <= 0) return setError("El total de la factura tiene que ser mayor a cero.");
    if (hayDescuento && motivo.trim().length < 3) return setError("Indicá el motivo del descuento.");
    if (excedeLimite) {
      return setError(
        `El descuento (${calculo.pct.toFixed(1)} %) supera el máximo de ${politica.descuentoMaximoPct} %. Pedí autorización a un administrador.`,
      );
    }
    if (bloqueadoPorCosto) return setError("Hay productos que quedarían por debajo de su costo. Bajá el descuento.");
    if (condicion === "credito" && (!Number.isInteger(diasCredito) || diasCredito < 1)) {
      return setError("Indicá en cuántos días vence el crédito.");
    }
    if (condicion === "contado") {
      if (Math.abs(faltaPagar) > 0.009) {
        return setError(
          faltaPagar > 0
            ? `Faltan ${formatColones(faltaPagar)} por cubrir con los pagos.`
            : `Los pagos se pasan por ${formatColones(-faltaPagar)}.`,
        );
      }
      const malRecibido = pagos.find((p) => p.metodo === "efectivo" && p.recibido !== null && p.recibido + 0.009 < p.monto);
      if (malRecibido) return setError("El efectivo recibido no puede ser menor que el monto del pago.");
    }

    setError(null);
    setGuardando(true);
    try {
      const factura = await api.post<Factura>("/facturas", {
        clienteId,
        tipoVenta,
        ubicacionId,
        condicionPago: condicion,
        ...(condicion === "credito"
          ? { diasCredito }
          : {
              pagos: pagos.map((p) => ({
                metodo: p.metodo,
                monto: p.monto,
                ...(p.referencia.trim() && { referencia: p.referencia.trim() }),
                ...(p.metodo === "efectivo" && p.recibido !== null && p.recibido > 0 && { recibido: p.recibido }),
              })),
            }),
        ...(calculo.descGlobal > 0 && { descuento: calculo.descGlobal }),
        ...(hayDescuento && { motivoDescuento: motivo.trim() }),
        ...(nota.trim() && { nota: nota.trim() }),
        ...(esMostrador && nombreCliente.trim() && { nombreCliente: nombreCliente.trim() }),
        lineas: lineas.map((l, i) => ({
          itemId: l.itemId,
          cantidad: l.cantidad,
          ...(calculo.filas[i].desc > 0 && { descuento: calculo.filas[i].desc }),
        })),
      });
      // Los comprobantes se suben cuando los pagos ya existen (así quedan ligados a su pago y su factura).
      // El servidor devuelve los pagos en el mismo orden en que se escribieron.
      const sinSubir: string[] = [];
      for (const [i, p] of pagos.entries()) {
        const creado = factura.pagos?.[i];
        if (!p.comprobante || p.metodo === "efectivo" || !creado) continue;
        try {
          await api.upload(`/pagos/${creado.id}/comprobante`, p.comprobante);
        } catch (err) {
          sinSubir.push(`${METODO_PAGO_LABELS[p.metodo]} ${formatColones(p.monto)}${err instanceof ApiError ? ` (${err.message})` : ""}`);
        }
      }
      if (sinSubir.length > 0) {
        setFacturaCreada(factura);
        setError(
          `La factura ${numeroFactura(factura.numeroConsecutivo)} ya quedó emitida, pero no se pudo subir el comprobante de: ${sinSubir.join("; ")}. Podés adjuntarlo después desde el detalle de la factura.`,
        );
        return;
      }
      onCreated(factura);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo crear la factura.");
    } finally {
      setGuardando(false);
    }
  }

  const cerrar = () => (facturaCreada ? onCreated(facturaCreada) : onClose());

  const puedeEnviar =
    !guardando && !!clienteId && !!tipoVenta && lineas.length > 0 && !excedeLimite && !bloqueadoPorCosto;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-abyss-950/40 px-3 sm:px-4">
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-abyss-900/5 px-5 py-4 sm:px-6">
          <h2 className="font-display text-lg font-bold text-abyss-900">Nueva factura de venta</h2>
          <button onClick={cerrar} className="rounded-full p-1.5 text-abyss-900/40 hover:bg-mist-100">
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {error && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>}

          {/* ---- Cliente y condición ---- */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div ref={clienteRef}>
              <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Cliente</label>
              <button
                type="button"
                onClick={() => setClienteAbierto((a) => !a)}
                className={`${inputBase} flex w-full items-center justify-between gap-2 text-left`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {esMostrador && <Store className="h-4 w-4 shrink-0 text-amber-600" />}
                  <span className="truncate">
                    {cliente ? (esMostrador ? "Mostrador (sin cliente registrado)" : cliente.nombre) : "Seleccioná un cliente…"}
                  </span>
                </span>
                <ChevronDown className="h-4 w-4 shrink-0 text-abyss-900/35" />
              </button>

              {clienteAbierto && (
                <div className="mt-1.5 overflow-hidden rounded-xl border border-abyss-900/10 bg-white shadow-md">
                  <div className="relative border-b border-abyss-900/5 p-2">
                    <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/30" />
                    <input
                      autoFocus
                      value={busquedaCliente}
                      onChange={(e) => setBusquedaCliente(e.target.value)}
                      placeholder="Buscar por nombre, correo o teléfono…"
                      className="w-full rounded-lg bg-mist-50 py-2 pl-8 pr-3 text-sm outline-none"
                    />
                  </div>
                  <div className="max-h-60 overflow-y-auto">
                    {clientes?.find((c) => c.tipoCliente === "anonimo") && !busquedaCliente && (
                      <button
                        type="button"
                        onClick={() => elegirCliente(clientes!.find((c) => c.tipoCliente === "anonimo")!)}
                        className="flex w-full items-center gap-2 border-b border-abyss-900/5 px-3.5 py-2.5 text-left text-sm hover:bg-amber-50"
                      >
                        <Store className="h-4 w-4 text-amber-600" />
                        <span>
                          <span className="font-semibold text-abyss-900">Mostrador</span>
                          <span className="block text-xs text-abyss-900/50">Venta sin cliente registrado · siempre de contado</span>
                        </span>
                      </button>
                    )}
                    {clientesFiltrados.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => elegirCliente(c)}
                        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm hover:bg-mist-50"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-abyss-900">{c.nombre}</span>
                          <span className="block truncate text-xs text-abyss-900/45">
                            {[c.telefono, c.email].filter(Boolean).join(" · ") || "Sin contacto"}
                          </span>
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            c.tipoCliente === "mayorista" ? "bg-ocean-700/10 text-ocean-700" : "bg-mist-100 text-abyss-900/55"
                          }`}
                        >
                          {c.tipoCliente === "mayorista" ? "Mayorista" : "Detalle"}
                        </span>
                      </button>
                    ))}
                    {clientesFiltrados.length === 0 && (
                      <p className="px-3.5 py-3 text-sm text-abyss-900/45">Ningún cliente coincide.</p>
                    )}
                  </div>
                  {puedeCrearCliente && (
                    <button
                      type="button"
                      onClick={() => {
                        setClienteAbierto(false);
                        setClienteNuevoAbierto(true);
                      }}
                      className="flex w-full items-center gap-2 border-t border-abyss-900/5 bg-mist-50/60 px-3.5 py-2.5 text-sm font-semibold text-ocean-700 hover:bg-mist-100"
                    >
                      <UserPlus className="h-4 w-4" />
                      Crear cliente nuevo
                    </button>
                  )}
                </div>
              )}

              {esMostrador && (
                <input
                  value={nombreCliente}
                  onChange={(e) => setNombreCliente(e.target.value)}
                  maxLength={120}
                  placeholder="A nombre de… (opcional)"
                  className={`${inputBase} mt-2 w-full`}
                />
              )}
              {cliente && !esMostrador && (
                <p className="mt-1.5 truncate text-xs text-abyss-900/45">
                  {[cliente.telefono, cliente.email, cliente.ubicacion].filter(Boolean).join(" · ")}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Condición de pago</label>
              <div className="flex gap-1.5 rounded-xl bg-mist-100 p-1">
                {(["contado", "credito"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    disabled={c === "credito" && esMostrador}
                    onClick={() => setCondicion(c)}
                    className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                      condicion === c ? "bg-white text-ocean-700 shadow-sm" : "text-abyss-900/55"
                    }`}
                  >
                    {c === "contado" ? "Contado" : "Crédito"}
                  </button>
                ))}
              </div>
              {esMostrador && (
                <p className="mt-1.5 text-xs text-abyss-900/45">
                  El mostrador paga siempre de contado. Para vender a crédito elegí un cliente registrado.
                </p>
              )}
            </div>
          </div>

          {/* ---- Tipo de venta ---- */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
              Tipo de venta <span className="text-red-500">*</span>
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  ["mayoreo", "Al por mayor", "Tiendas y distribuidores · precios de mayoreo", "#0e5c6b"],
                  ["detalle", "Al detalle", "Público en general · precios de detalle", "#14b8a6"],
                ] as const
              ).map(([clave, titulo, texto, color]) => {
                const activo = tipoVenta === clave;
                return (
                  <button
                    key={clave}
                    type="button"
                    aria-pressed={activo}
                    onClick={() => elegirTipo(clave)}
                    className={`flex items-start gap-3 rounded-xl border-2 px-4 py-3 text-left transition-colors ${
                      activo ? "bg-white shadow-sm" : "border-abyss-900/10 bg-mist-50 hover:bg-white"
                    }`}
                    style={activo ? { borderColor: color } : undefined}
                  >
                    <span
                      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2"
                      style={{ borderColor: activo ? color : "rgb(6 35 43 / 0.2)" }}
                    >
                      {activo && <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />}
                    </span>
                    <span>
                      <span className="block text-sm font-bold text-abyss-900">{titulo}</span>
                      <span className="block text-xs text-abyss-900/55">{texto}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            {cliente && !esMostrador && tipoVenta && (cliente.tipoCliente === "mayorista") !== (tipoVenta === "mayoreo") && (
              <p className="mt-1.5 text-xs font-medium text-amber-700">
                Ojo: este cliente está registrado como {cliente.tipoCliente === "mayorista" ? "mayorista" : "de detalle"}, pero
                la venta se marcó {tipoVenta === "mayoreo" ? "al por mayor" : "al detalle"}.
              </p>
            )}
          </div>

          {condicion === "credito" && (
            <div className="rounded-xl border border-abyss-900/5 bg-mist-50/60 p-4">
              <label className="mb-2 block text-sm font-medium text-abyss-900/80">Plazo para pagar</label>
              <div className="flex flex-wrap items-center gap-2">
                {PLAZOS_CREDITO.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDiasCredito(d)}
                    className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                      diasCredito === d
                        ? "bg-ocean-700 text-white"
                        : "bg-white text-abyss-900/60 ring-1 ring-abyss-900/10 hover:bg-mist-100"
                    }`}
                  >
                    {d} días
                  </button>
                ))}
                <span className="flex items-center gap-1.5 text-sm text-abyss-900/55">
                  otro:
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={diasCredito}
                    onChange={(e) => setDiasCredito(Number(e.target.value))}
                    className="w-20 rounded-lg border border-abyss-900/10 bg-white px-2 py-1.5 text-center text-sm"
                  />
                </span>
              </div>
              {Number.isInteger(diasCredito) && diasCredito >= 1 && (
                <p className="mt-2.5 text-xs text-abyss-900/50">
                  Vence el <strong>{fechaVencimientoDesdeHoy(diasCredito)}</strong>. El monto queda en cuentas por cobrar
                  hasta que se registre el pago.
                </p>
              )}
            </div>
          )}

          {/* ---- Productos ---- */}
          <div className={!tipoVenta ? "opacity-40" : ""}>
            {ubicaciones && (
              <div className="mb-4 max-w-xs">
                <SelectorUbicacion etiqueta="Sale desde" ubicaciones={ubicaciones} value={ubicacionId} onChange={setUbicacionElegida} />
              </div>
            )}
            <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
              Productos
              {tipoVenta && (
                <span className="ml-2 text-xs font-normal text-abyss-900/45">
                  (precios de {tipoVenta === "mayoreo" ? "mayoreo" : "detalle"})
                </span>
              )}
            </label>
            <div>
              <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/30" />
              <input
                ref={buscadorRef}
                disabled={!tipoVenta}
                value={busqueda}
                onChange={(e) => {
                  setBusqueda(e.target.value);
                  setResaltado(0);
                  setBuscadorAbierto(true);
                }}
                onFocus={() => setBuscadorAbierto(true)}
                onBlur={() => setTimeout(() => setBuscadorAbierto(false), 150)}
                onKeyDown={teclasBuscador}
                placeholder={items ? "Buscá por nombre o código — o escaneá el código de barras…" : "Cargando productos…"}
                className={`${inputBase} w-full pl-10`}
              />
              </div>
              {buscadorAbierto && busqueda.trim() && (
                <div className="mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-abyss-900/10 bg-white shadow-md">
                  {resultados.map((i, idx) => {
                    const precio = Number(tipoVenta === "mayoreo" ? i.precioMayoreo : i.precioDetalle);
                    return (
                      <button
                        key={i.id}
                        type="button"
                        disabled={stockDe(i.id) <= 0}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => agregarProducto(i)}
                        onMouseEnter={() => setResaltado(idx)}
                        className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm disabled:opacity-40 ${
                          idx === resaltado ? "bg-turquoise-50" : "hover:bg-mist-50"
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-abyss-900">{i.nombre}</span>
                          <span className="block text-xs text-abyss-900/45">
                            {i.codigo ? `${i.codigo} · ` : ""}
                            {stockDe(i.id) <= 0 ? "sin stock aquí" : `stock aquí: ${stockDe(i.id)}`}
                          </span>
                        </span>
                        <span className="shrink-0 font-semibold text-abyss-900">{formatColones(precio)}</span>
                      </button>
                    );
                  })}
                  {resultados.length === 0 && (
                    <p className="px-3.5 py-3 text-sm text-abyss-900/45">Ningún producto coincide con «{busqueda}».</p>
                  )}
                </div>
              )}
            </div>
            {!tipoVenta && (
              <p className="mt-1.5 text-xs text-abyss-900/40">
                Marcá el tipo de venta primero — el precio de cada producto depende de si es al por mayor o al detalle.
              </p>
            )}
          </div>

          {lineas.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-abyss-900/5">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="border-b border-abyss-900/5 bg-mist-50/60 text-xs font-semibold uppercase tracking-wide text-abyss-900/45">
                    <tr>
                      <th className="px-3.5 py-2">Producto</th>
                      <th className="px-3.5 py-2 text-center">Cant.</th>
                      <th className="px-3.5 py-2 text-right">Precio</th>
                      <th className="px-3.5 py-2 text-right">Descuento</th>
                      <th className="px-3.5 py-2 text-right">Subtotal</th>
                      <th className="w-10" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-abyss-900/5">
                    {lineas.map((l, i) => {
                      const f = calculo.filas[i];
                      const bono = bonificadas(l);
                      const disponible = stockDe(l.itemId);
                      const sinStock = l.cantidad + bono > disponible;
                      return (
                        <tr key={l.itemId} className="align-top">
                          <td className="px-3.5 py-2.5 font-medium text-abyss-900">
                            {l.nombre}
                            <span className="block text-xs font-normal text-abyss-900/40">
                              {l.codigo ? `${l.codigo} · ` : ""}stock aquí: {disponible}
                            </span>
                            {sinStock && <span className="block text-xs font-semibold text-red-600">Solo hay {disponible} aquí</span>}
                            {tipoVenta === "mayoreo" && l.promoLleve && l.promoRegalo ? (
                              <span
                                className={`mt-0.5 flex items-center gap-1 text-xs font-semibold ${
                                  bono > 0 ? "text-seafoam-600" : "text-abyss-900/45"
                                }`}
                              >
                                <Gift className="h-3 w-3" />
                                {bono > 0
                                  ? `+${bono} gratis (lleve ${l.promoLleve}, regalan ${l.promoRegalo})`
                                  : `Promo: lleve ${l.promoLleve} y regalan ${l.promoRegalo}`}
                              </span>
                            ) : null}
                            {bajoCosto(i) && (
                              <span className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-amber-700">
                                <AlertTriangle className="h-3 w-3" /> Por debajo del costo
                              </span>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => actualizarLinea(l.itemId, { cantidad: Math.max(1, l.cantidad - 1) })}
                                className="rounded-md p-1 text-abyss-900/40 hover:bg-mist-100"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <input
                                type="number"
                                min={1}
                                value={l.cantidad}
                                onChange={(e) => actualizarLinea(l.itemId, { cantidad: Math.floor(Number(e.target.value)) })}
                                className="w-14 rounded-lg border border-abyss-900/10 px-1.5 py-1.5 text-center text-sm"
                              />
                              <button
                                type="button"
                                onClick={() => actualizarLinea(l.itemId, { cantidad: l.cantidad + 1 })}
                                className="rounded-md p-1 text-abyss-900/40 hover:bg-mist-100"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5 text-right text-abyss-900/70">{formatColones(f.precio)}</td>
                          <td className="px-3.5 py-2.5">
                            <div className="flex flex-col items-end gap-0.5">
                              <DescuentoInput
                                valor={l.descuento}
                                onChange={(d) => actualizarLinea(l.itemId, { descuento: d })}
                              />
                              {f.desc > 0 && (
                                <span className="text-[11px] font-medium text-amber-700">−{formatColones(f.desc)}</span>
                              )}
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-semibold text-abyss-900">{formatColones(f.neto)}</td>
                          <td className="px-2 py-2.5">
                            <button
                              type="button"
                              onClick={() => setLineas((prev) => prev.filter((x) => x.itemId !== l.itemId))}
                              className="rounded-lg p-1.5 text-abyss-900/30 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {lineas.length > 0 && (
            <div className="grid gap-5 lg:grid-cols-2">
              {/* ---- Descuento total, notas ---- */}
              <div className="space-y-4">
                <div className="rounded-xl border border-abyss-900/5 bg-mist-50/60 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-sm font-medium text-abyss-900/80">Descuento sobre el total</label>
                    <DescuentoInput valor={descuentoGlobal} onChange={setDescuentoGlobal} ancho="w-24" />
                  </div>
                  {hayDescuento && (
                    <div className="mt-3">
                      <input
                        value={motivo}
                        onChange={(e) => setMotivo(e.target.value)}
                        maxLength={200}
                        placeholder="Motivo del descuento (obligatorio)"
                        className={`${inputBase} w-full bg-white`}
                      />
                    </div>
                  )}
                  <p className={`mt-2.5 text-xs ${excedeLimite ? "font-semibold text-red-600" : "text-abyss-900/50"}`}>
                    {hayDescuento && <>Descuento total: <strong>{calculo.pct.toFixed(1)} %</strong> · </>}
                    {politica.sinLimite
                      ? "Tenés autorización para descuentos sin límite."
                      : `Máximo sin autorización: ${politica.descuentoMaximoPct} %.`}
                    {excedeLimite && " Pedí a un administrador que lo autorice."}
                  </p>
                  {algunoBajoCosto && (
                    <p className="mt-1.5 flex items-start gap-1.5 text-xs font-semibold text-amber-700">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      {politica.sinLimite
                        ? "Hay productos por debajo de su costo (podés venderlos porque tenés autorización)."
                        : "Hay productos por debajo de su costo: bajá el descuento para poder facturar."}
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Observaciones (opcional)</label>
                  <textarea
                    value={nota}
                    onChange={(e) => setNota(e.target.value)}
                    maxLength={300}
                    rows={2}
                    placeholder="Se imprimen en la factura…"
                    className={`${inputBase} w-full resize-none`}
                  />
                </div>
              </div>

              {/* ---- Resumen y pago ---- */}
              <div className="space-y-3">
                <div className="space-y-1.5 rounded-xl border border-abyss-900/5 bg-white p-4 text-sm shadow-sm">
                  <div className="flex justify-between text-abyss-900/60">
                    <span>Subtotal</span>
                    <span>{formatColones(calculo.brutoLista)}</span>
                  </div>
                  {calculo.descTotal > 0 && (
                    <div className="flex justify-between text-amber-700">
                      <span>Descuentos</span>
                      <span>−{formatColones(calculo.descTotal)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between border-t border-abyss-900/5 pt-2">
                    <span className="font-medium text-abyss-900/70">Total</span>
                    <span className="font-display text-2xl font-bold text-abyss-900">{formatColones(calculo.total)}</span>
                  </div>
                </div>

                {condicion === "contado" && calculo.total > 0 && (
                  <div className="space-y-2.5 rounded-xl border border-abyss-900/5 bg-mist-50/60 p-4">
                    <p className="text-sm font-medium text-abyss-900/80">Pago</p>
                    {pagos.map((p) => {
                      const vuelto = p.metodo === "efectivo" && p.recibido !== null ? redondear(p.recibido - p.monto) : null;
                      return (
                        <div key={p.clave} className="space-y-2 rounded-lg bg-white p-2.5 ring-1 ring-abyss-900/5">
                          <div className="flex items-center gap-2">
                            <div className="relative flex-1">
                              <select
                                value={p.metodo}
                                onChange={(e) =>
                                  actualizarPago(p.clave, {
                                    metodo: e.target.value as MetodoPago,
                                    ...(e.target.value !== "efectivo" && { recibido: null }),
                                    ...(e.target.value === "efectivo" && { comprobante: null }),
                                  })
                                }
                                className={`${inputBase} w-full appearance-none bg-white py-2 pr-8`}
                              >
                                {METODOS_PAGO.map((m) => (
                                  <option key={m} value={m}>
                                    {METODO_PAGO_LABELS[m]}
                                  </option>
                                ))}
                              </select>
                              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/35" />
                            </div>
                            <input
                              type="number"
                              min={0}
                              value={p.monto || ""}
                              onChange={(e) => actualizarPago(p.clave, { monto: Number(e.target.value) })}
                              className="w-28 rounded-xl border border-abyss-900/10 px-2.5 py-2 text-right text-sm"
                            />
                            {pagos.length > 1 && (
                              <button
                                type="button"
                                onClick={() => quitarPago(p.clave)}
                                className="rounded-lg p-1.5 text-abyss-900/30 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                          {p.metodo === "efectivo" ? (
                            <div className="flex items-center gap-2 text-xs text-abyss-900/55">
                              <span>Recibido</span>
                              <input
                                type="number"
                                min={0}
                                value={p.recibido ?? ""}
                                onChange={(e) =>
                                  actualizarPago(p.clave, { recibido: e.target.value === "" ? null : Number(e.target.value) })
                                }
                                placeholder={String(p.monto || "")}
                                className="w-28 rounded-lg border border-abyss-900/10 px-2 py-1.5 text-right text-sm"
                              />
                              {vuelto !== null && (
                                <span className={`font-semibold ${vuelto < 0 ? "text-red-600" : "text-seafoam-600"}`}>
                                  {vuelto < 0 ? `Faltan ${formatColones(-vuelto)}` : `Vuelto: ${formatColones(vuelto)}`}
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-2">
                              <input
                                value={p.referencia}
                                onChange={(e) => actualizarPago(p.clave, { referencia: e.target.value })}
                                maxLength={80}
                                placeholder="Referencia (N.° de transferencia, SINPE…)"
                                className="w-full rounded-lg border border-abyss-900/10 px-2.5 py-1.5 text-xs"
                              />
                              <ComprobanteCampo
                                etiqueta="Comprobante (opcional)"
                                archivo={p.comprobante}
                                onChange={(f) => actualizarPago(p.clave, { comprobante: f })}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={dividirPago}
                        disabled={pagos.length >= 6}
                        className="flex items-center gap-1 text-xs font-semibold text-ocean-700 hover:underline disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" /> Dividir el pago (combinar métodos)
                      </button>
                      {Math.abs(faltaPagar) > 0.009 ? (
                        <span className="text-xs font-semibold text-red-600">
                          {faltaPagar > 0 ? `Faltan ${formatColones(faltaPagar)}` : `Sobran ${formatColones(-faltaPagar)}`}
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-xs font-semibold text-seafoam-600">
                          <Check className="h-3.5 w-3.5" /> Pago completo
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-abyss-900/5 px-5 py-4 sm:px-6">
          <p className="hidden text-sm text-abyss-900/55 sm:block">
            {lineas.length > 0 && (
              <>
                {lineas.reduce((s, l) => s + l.cantidad + bonificadas(l), 0)} unidades · Total{" "}
                <strong className="text-abyss-900">{formatColones(calculo.total)}</strong>
              </>
            )}
          </p>
          <div className="ml-auto flex items-center gap-3">
            <button
              onClick={cerrar}
              className="rounded-xl border border-abyss-900/10 px-4 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100"
            >
              Cancelar
            </button>
            <button
              onClick={facturaCreada ? () => onCreated(facturaCreada) : handleSubmit}
              disabled={facturaCreada ? false : !puedeEnviar}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-turquoise-500/20 disabled:opacity-60"
            >
              {guardando && <Loader2 className="h-4 w-4 animate-spin" />}
              {facturaCreada ? "Continuar" : "Crear factura"}
            </button>
          </div>
        </div>
      </div>

      {clienteNuevoAbierto && (
        <div className="absolute inset-0 z-[60]">
          <NuevoClienteModal
            onClose={() => setClienteNuevoAbierto(false)}
            onCreated={(nuevo) => {
              setClientes((prev) => (prev ? [nuevo, ...prev] : [nuevo]));
              setClienteNuevoAbierto(false);
              elegirCliente(nuevo);
            }}
          />
        </div>
      )}
    </div>
  );
}
