import { useCallback, useEffect, useState } from "react";
import { Loader2, Phone, X } from "lucide-react";
import { ApiError } from "@/lib/api";
import { formatColones } from "@/lib/format";
import {
  abrirRemito,
  avanzarPedido,
  cancelarPedido,
  detallePedido,
  ETAPA_COLOR,
  ETAPA_TEXTO,
  formatFechaHora,
  type DetallePedido,
  type TipoPedido,
} from "@/lib/seguimiento";
import { crearEnlaceEntrega } from "@/lib/acuarioPortal";
import { EntregarPedidoModal } from "./EntregarPedidoModal";
import { EnlaceCopiable } from "@/components/consignacion/EnlaceCopiable";

const inputNumero = "w-20 rounded-lg border border-abyss-900/10 px-2 py-1 text-right text-sm";

// Detalle de un pedido: contacto, productos, siguiente paso, historial y firma.
export function PedidoDrawer({
  tipo,
  id,
  onClose,
  onCambio,
}: {
  tipo: TipoPedido;
  id: string;
  onClose: () => void;
  onCambio: () => void;
}) {
  const [d, setD] = useState<DetallePedido | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const [cantidades, setCantidades] = useState<Record<string, number>>({});
  const [nota, setNota] = useState("");
  const [confirmando, setConfirmando] = useState<"avanzar" | "cancelar" | null>(null);
  const [entregando, setEntregando] = useState(false);
  const [enlaceEntrega, setEnlaceEntrega] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const det = await detallePedido(tipo, id);
      setD(det);
      setCantidades(Object.fromEntries(det.lineas.map((l) => [l.itemId, l.enviada ?? l.cantidad])));
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cargar el pedido.");
    }
  }, [tipo, id]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // Salir de la reposición mueve mercancía: se pide confirmar. Avanzar a listo también fija cantidades.
  const pideConfirmar = d?.tipo === "acuario" && d.acciones.siguiente === "en_camino";

  async function avanzar() {
    if (!d?.acciones.siguiente) return;
    if (pideConfirmar && confirmando !== "avanzar") {
      setConfirmando("avanzar");
      return;
    }
    setTrabajando(true);
    setError(null);
    try {
      await avanzarPedido(d.tipo, d.id, {
        etapa: d.acciones.siguiente,
        ...(nota.trim() && { nota: nota.trim() }),
        ...(d.acciones.requiereCantidades && {
          lineas: d.lineas.map((l) => ({ itemId: l.itemId, cantidad: cantidades[l.itemId] ?? 0 })),
        }),
      });
      setNota("");
      setConfirmando(null);
      await cargar();
      onCambio();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo avanzar el pedido.");
    } finally {
      setTrabajando(false);
    }
  }

  async function cancelar() {
    if (!d) return;
    if (confirmando !== "cancelar") {
      setConfirmando("cancelar");
      return;
    }
    setTrabajando(true);
    setError(null);
    try {
      await cancelarPedido(d.tipo, d.id);
      setConfirmando(null);
      await cargar();
      onCambio();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cancelar el pedido.");
    } finally {
      setTrabajando(false);
    }
  }

  async function generarEnlaceEntrega() {
    setError(null);
    setTrabajando(true);
    try {
      setEnlaceEntrega((await crearEnlaceEntrega(id)).url);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo generar el enlace.");
    } finally {
      setTrabajando(false);
    }
  }

  async function verRemito() {
    const ventana = window.open("", "_blank");
    try {
      const blob = await abrirRemito(id);
      const url = URL.createObjectURL(blob);
      if (ventana) ventana.location.href = url;
      else window.open(url, "_blank");
    } catch (err) {
      ventana?.close();
      setError(err instanceof ApiError ? err.message : "No se pudo generar el remito.");
    }
  }

  const telefono = d?.contacto?.telefono.replace(/\D/g, "") ?? "";
  const whatsapp = telefono ? `https://wa.me/${telefono.length === 8 ? "506" : ""}${telefono}` : null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-abyss-900/30" onClick={onClose}>
      <aside className="flex h-full w-full max-w-lg flex-col overflow-y-auto bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <header className="flex items-start justify-between gap-3 border-b border-abyss-900/5 p-5">
          <div className="min-w-0">
            <p className="font-display text-lg font-bold text-abyss-900">{d?.referencia ?? "Pedido"}</p>
            <p className="truncate text-sm text-abyss-900/60">{d?.cliente}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-abyss-900/50 hover:bg-mist-100" aria-label="Cerrar">
            <X className="h-5 w-5" />
          </button>
        </header>

        {!d && !error && (
          <div className="flex items-center gap-2 p-6 text-sm text-abyss-900/50">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
          </div>
        )}

        {d && (
          <div className="space-y-6 p-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ${ETAPA_COLOR[d.etapa]}`}>{ETAPA_TEXTO[d.etapa]}</span>
              <span className="text-xs text-abyss-900/55">desde {formatFechaHora(d.etapaEn)}</span>
            </div>

            <section className="space-y-1 text-sm">
              <p className="text-abyss-900/60">{d.tipo === "web" ? "Retira o recibe en" : "Acuario"}: <span className="font-semibold text-abyss-900">{d.ubicacion.nombre}</span></p>
              {d.ubicacion.direccion && <p className="text-abyss-900/55">{d.ubicacion.direccion}</p>}
              {d.contacto && (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <span className="text-abyss-900/80">{d.contacto.telefono}</span>
                  {d.contacto.email && <span className="text-abyss-900/60">{d.contacto.email}</span>}
                  {whatsapp && (
                    <a href={whatsapp} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-ocean-700 hover:underline">
                      <Phone className="h-3.5 w-3.5" /> Escribir por WhatsApp
                    </a>
                  )}
                </div>
              )}
              {d.nota && <p className="pt-1 text-xs italic text-abyss-900/60">“{d.nota}”</p>}
              <p className="text-xs text-abyss-900/50">Creado {formatFechaHora(d.creadoEn)}</p>
            </section>

            <section>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-abyss-900/45">Productos</p>
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-abyss-900/55">
                  <tr>
                    <th className="py-1 font-medium">Producto</th>
                    <th className="py-1 text-right font-medium">{d.tipo === "web" ? "Cant." : "Pedido"}</th>
                    {d.acciones.requiereCantidades && <th className="py-1 text-right font-medium">Enviar</th>}
                    {d.tipo === "acuario" && !d.acciones.requiereCantidades && <th className="py-1 text-right font-medium">Enviado</th>}
                    {d.tipo === "acuario" && (d.etapa === "enviado" || d.etapa === "confirmado") && <th className="py-1 text-right font-medium">Recibido</th>}
                    {d.tipo === "web" && <th className="py-1 text-right font-medium">Subtotal</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-abyss-900/5">
                  {d.lineas.map((l) => (
                    <tr key={l.itemId}>
                      <td className="py-2">{l.nombre}</td>
                      <td className="py-2 text-right">{l.cantidad}</td>
                      {d.acciones.requiereCantidades && (
                        <td className="py-2 text-right">
                          <input
                            type="number"
                            min={0}
                            max={l.cantidad}
                            value={cantidades[l.itemId] ?? 0}
                            onChange={(e) =>
                              setCantidades((prev) => ({
                                ...prev,
                                [l.itemId]: Math.min(l.cantidad, Math.max(0, Math.floor(Number(e.target.value) || 0))),
                              }))
                            }
                            className={inputNumero}
                          />
                        </td>
                      )}
                      {d.tipo === "acuario" && !d.acciones.requiereCantidades && <td className="py-2 text-right">{l.enviada ?? "—"}</td>}
                      {d.tipo === "acuario" && (d.etapa === "enviado" || d.etapa === "confirmado") && (
                        <td className="py-2 text-right">{l.recibida ?? "—"}</td>
                      )}
                      {d.tipo === "web" && <td className="py-2 text-right">{l.subtotal ? formatColones(Number(l.subtotal)) : "—"}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
              {d.total && (
                <p className="mt-2 text-right text-sm">
                  Total <span className="font-bold text-abyss-900">{formatColones(Number(d.total))}</span>
                  {d.factura && <span className="ml-3 text-xs text-abyss-900/50">Factura #{d.factura.numero}</span>}
                </p>
              )}
            </section>

            {d.firma && (
              <section className="rounded-xl bg-emerald-50/70 p-4 text-sm">
                <p className="font-semibold text-emerald-800">Recibido y firmado</p>
                <p className="text-emerald-900/80">
                  {d.firma.nombre}{d.firma.cedula ? ` · cédula ${d.firma.cedula}` : ""} · {formatFechaHora(d.firma.fecha)}
                </p>
                {d.firma.observacion && <p className="mt-1 text-xs text-emerald-900/70">Observación: {d.firma.observacion}</p>}
              </section>
            )}

            {d.acciones.esperaFirma && (
              <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
                Esperando la firma de recibido. La pone el acuario desde el enlace de entrega.
              </p>
            )}

            {d.acciones.siguiente && (
              <section className="space-y-3 rounded-xl border border-abyss-900/10 p-4">
                <p className="text-sm font-semibold text-abyss-900">Siguiente paso: {d.acciones.siguienteTexto}</p>
                {d.acciones.requiereCantidades && (
                  <p className="text-xs text-abyss-900/60">Indicá arriba cuánto sale de cada producto. Luego, al pasar a «En camino», se traslada del local principal.</p>
                )}
                {pideConfirmar && confirmando === "avanzar" && (
                  <p className="rounded-lg bg-amber-50 p-2.5 text-sm text-amber-800">
                    Al pasar a «En camino» se traslada la mercancía del local principal al acuario. ¿Confirmás?
                  </p>
                )}
                <input
                  value={nota}
                  onChange={(e) => setNota(e.target.value)}
                  placeholder="Nota (opcional)"
                  className="w-full rounded-lg border border-abyss-900/10 px-3 py-2 text-sm"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={avanzar}
                    disabled={trabajando || (d.acciones.requiereCantidades && Object.values(cantidades).every((c) => c === 0))}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    {trabajando && <Loader2 className="h-4 w-4 animate-spin" />}
                    {pideConfirmar && confirmando === "avanzar" ? "Sí, pasar a en camino" : `Pasar a: ${d.acciones.siguienteTexto}`}
                  </button>
                </div>
              </section>
            )}

            {d.acciones.puedeEntregar && (
              <button onClick={() => setEntregando(true)} className="w-full rounded-xl bg-ocean-700 py-2.5 text-sm font-semibold text-white">
                Entregar y cobrar
              </button>
            )}

            {d.tipo === "acuario" && d.etapa !== "confirmado" && d.etapa !== "cancelado" && (
              <section className="space-y-2 rounded-xl border border-abyss-900/10 p-4">
                <p className="text-sm font-semibold text-abyss-900">Enlace para el acuario</p>
                <p className="text-xs text-abyss-900/60">
                  Para mandárselo cuando le avisás que vas para allá: ve lo que recibe y confirma con su firma. Generar uno nuevo
                  deja sin efecto el anterior.
                </p>
                {enlaceEntrega ? (
                  <EnlaceCopiable url={enlaceEntrega} />
                ) : (
                  <button onClick={generarEnlaceEntrega} disabled={trabajando} className="text-sm font-semibold text-ocean-700 hover:underline disabled:opacity-60">
                    Generar enlace de entrega
                  </button>
                )}
              </section>
            )}

            <div className="flex flex-wrap gap-3 text-sm">
              {d.puedeRemito && (
                <button onClick={verRemito} className="font-semibold text-ocean-700 hover:underline">
                  Ver remito (PDF)
                </button>
              )}
              {d.acciones.puedeCancelar && (
                <button
                  onClick={cancelar}
                  disabled={trabajando}
                  className="font-semibold text-red-600 hover:underline disabled:opacity-60"
                >
                  {confirmando === "cancelar" ? "Confirmar cancelación" : "Cancelar pedido"}
                </button>
              )}
            </div>

            {error && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>}

            <section>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-abyss-900/45">Historial</p>
              {d.eventos.length === 0 ? (
                <p className="text-sm text-abyss-900/55">Sin cambios registrados todavía.</p>
              ) : (
                <ol className="space-y-2.5 border-l-2 border-abyss-900/10 pl-4">
                  {d.eventos.map((e, i) => (
                    <li key={i} className="text-sm">
                      <p className="font-medium text-abyss-900">
                        {e.etapaAnterior ? `${ETAPA_TEXTO[e.etapaAnterior as keyof typeof ETAPA_TEXTO] ?? e.etapaAnterior} → ` : ""}
                        {ETAPA_TEXTO[e.etapaNueva as keyof typeof ETAPA_TEXTO] ?? e.etapaNueva}
                      </p>
                      <p className="text-xs text-abyss-900/55">
                        {formatFechaHora(e.creadoEn)}
                        {e.usuarioNombre ? ` · ${e.usuarioNombre}` : ""}
                      </p>
                      {e.nota && <p className="text-xs text-abyss-900/65">{e.nota}</p>}
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        )}

        {entregando && d && d.tipo === "web" && (
          <EntregarPedidoModal
            pedidoId={d.id}
            referencia={d.referencia}
            total={d.total ?? "0"}
            ubicacion={d.ubicacion.nombre}
            onClose={() => setEntregando(false)}
            onDone={() => {
              setEntregando(false);
              cargar();
              onCambio();
            }}
          />
        )}
      </aside>
    </div>
  );
}
