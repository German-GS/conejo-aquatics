import { useCallback, useEffect, useMemo, useState } from "react";
import { Handshake, Loader2, Plus, Store } from "lucide-react";
import { Link } from "react-router-dom";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatColones, formatFecha } from "@/lib/format";
import { Modal } from "@/components/Modal";
import { RegistrarVentaConsignacionModal } from "@/components/consignacion/RegistrarVentaConsignacionModal";
import { useUbicaciones } from "@/lib/ubicaciones";
import { MovimientoAcuarioModal } from "@/components/consignacion/MovimientoAcuarioModal";
import { ConteoAcuarioModal } from "@/components/consignacion/ConteoAcuarioModal";
import { LiquidacionAcuarioModal } from "@/components/consignacion/LiquidacionAcuarioModal";
import { EnlacePortalModal } from "@/components/consignacion/EnlacePortalModal";
import { NuevaConsignacionModal } from "@/components/consignacion/NuevaConsignacionModal";
import {
  resumenConsignacion,
  ventasConsignacion,
  type AcuarioConsignacion,
  type VentaConsignacion,
} from "@/lib/consignacion";

// Casilla de saldo con su acción (cobro o pago).
function SaldoCaja({
  titulo,
  monto,
  accion,
  onAccion,
}: {
  titulo: string;
  monto: number;
  accion: string | null;
  onAccion: () => void;
}) {
  return (
    <div className="rounded-xl bg-mist-50 px-3.5 py-2.5">
      <p className="text-xs text-abyss-900/50">{titulo}</p>
      <p className="font-semibold text-abyss-900">{formatColones(monto)}</p>
      {accion && (
        <button onClick={onAccion} className="mt-1 text-xs font-semibold text-ocean-700 hover:underline">
          {accion}
        </button>
      )}
    </div>
  );
}

export default function ConsignacionPage() {
  const { tienePermiso } = useAuth();
  const puedeEditar = tienePermiso("inventario.editar");
  const { ubicaciones, recargar: recargarUbicaciones } = useUbicaciones();
  const [acuarios, setAcuarios] = useState<AcuarioConsignacion[] | null>(null);
  const [ventas, setVentas] = useState<VentaConsignacion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [registrando, setRegistrando] = useState(false);
  const [anulando, setAnulando] = useState<VentaConsignacion | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [errorAnular, setErrorAnular] = useState<string | null>(null);
  const [movimiento, setMovimiento] = useState<{ tipo: "cobro" | "pago"; acuario: AcuarioConsignacion } | null>(null);
  const [conteoDe, setConteoDe] = useState<AcuarioConsignacion | null>(null);
  const [liquidacionDe, setLiquidacionDe] = useState<AcuarioConsignacion | null>(null);
  const [portalDe, setPortalDe] = useState<AcuarioConsignacion | null>(null);
  const [nuevaConsignacion, setNuevaConsignacion] = useState(false);
  const [sinAcuarios, setSinAcuarios] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [r, v] = await Promise.all([resumenConsignacion(), ventasConsignacion()]);
      setAcuarios(r);
      setVentas(v);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cargar la consignación.");
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const acuariosActivos = useMemo(
    () => (ubicaciones ?? []).filter((u) => u.tipo === "consignataria" && u.activa),
    [ubicaciones],
  );

  async function confirmarAnular() {
    if (!anulando) return;
    setOcupado(true);
    setErrorAnular(null);
    try {
      await api.post(`/consignacion/ventas/${anulando.id}/anular`, {});
      setAnulando(null);
      cargar();
    } catch (err) {
      setErrorAnular(err instanceof ApiError ? err.message : "No se pudo anular la venta.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-abyss-900">Consignación</h1>
          <p className="mt-1 text-sm text-abyss-900/60">
            Mercancía de Conejo Aquatics que los acuarios venden a cambio de comisión.
          </p>
        </div>
        {puedeEditar && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => (acuariosActivos.length > 0 ? setNuevaConsignacion(true) : setSinAcuarios((v) => !v))}
              className="flex items-center gap-2 rounded-xl border border-ocean-700/30 bg-white px-4 py-2.5 text-sm font-semibold text-ocean-700 shadow-sm hover:bg-mist-50"
            >
              <Handshake className="h-4 w-4" />
              Nueva consignación
            </button>
            {acuariosActivos.length > 0 && (
            <button
              onClick={() => setRegistrando(true)}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm"
            >
              <Plus className="h-4 w-4" />
              Registrar venta
            </button>
            )}
          </div>
        )}
      </div>

      {sinAcuarios && acuariosActivos.length === 0 && (
        <p className="mb-4 rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
          Para crear una consignación primero hace falta un acuario en consignación. Activá la consignación del cliente mayorista en{" "}
          <Link to="/clientes" className="font-semibold underline">Clientes</Link> y creá el acuario en{" "}
          <Link to="/inventario" className="font-semibold underline">Inventario → Ubicaciones</Link>.
        </p>
      )}

      {error && <p className="mb-4 rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>}

      {acuarios === null && !error && (
        <div className="flex items-center gap-2 text-sm text-abyss-900/50">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
        </div>
      )}

      {acuarios && acuarios.length === 0 && (
        <div className="rounded-2xl border border-dashed border-abyss-900/15 p-8 text-center text-sm text-abyss-900/55">
          Todavía no hay acuarios en consignación. Creálos desde Inventario → Ubicaciones.
        </div>
      )}

      {acuarios && acuarios.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {acuarios.map((a) => {
            const porCobrar = Number(a.porCobrar);
            const porPagar = Number(a.porPagar);
            return (
              <div key={a.id} className={`rounded-2xl border border-abyss-900/10 bg-white p-5 shadow-sm ${a.activa ? "" : "opacity-60"}`}>
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 truncate font-display text-base font-bold text-abyss-900">
                      <Store className="h-4 w-4 shrink-0 text-turquoise-500" />
                      {a.nombre}
                    </p>
                    {a.direccion && <p className="truncate text-xs text-abyss-900/50">{a.direccion}</p>}
                  </div>
                  {!a.activa && <span className="shrink-0 rounded-md bg-mist-100 px-2 py-1 text-xs font-semibold text-abyss-900/60">Inactivo</span>}
                </div>
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="text-xs text-abyss-900/50">Vendido en su local</dt>
                    <dd className="font-semibold text-abyss-900">{a.unidadesLocal} unidades</dd>
                    <dd className="text-xs text-abyss-900/50">{formatColones(Number(a.ventasLocal))} a su precio</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-abyss-900/50">Vendido por la web</dt>
                    <dd className="font-semibold text-abyss-900">{a.unidadesWeb} unidades</dd>
                    <dd className="text-xs text-abyss-900/50">{formatColones(Number(a.ventasWeb))} cobrados por nosotros</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-abyss-900/50">En existencia</dt>
                    <dd className="font-semibold text-abyss-900">{a.enExistencia} unidades</dd>
                    <dd className="text-xs text-abyss-900/50">a costo {formatColones(Number(a.valorExistencia))}</dd>
                  </div>
                </dl>
                <div className="mt-3 flex gap-4">
                  {puedeEditar && a.activa && (
                    <button onClick={() => setConteoDe(a)} className="text-xs font-semibold text-ocean-700 hover:underline">
                      Conteo y liquidación
                    </button>
                  )}
                  <button onClick={() => setLiquidacionDe(a)} className="text-xs font-semibold text-ocean-700 hover:underline">
                    Documento de liquidación (PDF)
                  </button>
                  <Link to={`/seguimiento?tipo=acuario&ubicacion=${a.id}`} className="text-xs font-semibold text-ocean-700 hover:underline">
                    Pedidos de reposición
                  </Link>
                  {puedeEditar && a.activa && (
                    <button onClick={() => setPortalDe(a)} className="text-xs font-semibold text-ocean-700 hover:underline">
                      Enlace del acuario
                    </button>
                  )}
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <SaldoCaja
                    titulo={porCobrar >= 0 ? "Nos debe" : "Le pagamos de más"}
                    monto={Math.abs(porCobrar)}
                    accion={porCobrar > 0 && puedeEditar && a.activa ? "Registrar cobro" : null}
                    onAccion={() => setMovimiento({ tipo: "cobro", acuario: a })}
                  />
                  <SaldoCaja
                    titulo={porPagar >= 0 ? "Le debemos" : "Nos debe"}
                    monto={Math.abs(porPagar)}
                    accion={porPagar > 0 && puedeEditar && a.activa ? "Registrar pago" : null}
                    onAccion={() => setMovimiento({ tipo: "pago", acuario: a })}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {ventas && (
        <div className="mt-10">
          <h2 className="mb-3 font-display text-lg font-bold text-abyss-900">Ventas registradas por los acuarios</h2>
          {ventas.length === 0 ? (
            <p className="rounded-xl border border-dashed border-abyss-900/15 p-6 text-center text-sm text-abyss-900/50">
              Todavía no se registró ninguna venta de consignación.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-abyss-900/10 bg-white">
              <table className="w-full text-sm">
                <thead className="bg-mist-50 text-left text-xs uppercase tracking-wide text-abyss-900/50">
                  <tr>
                    <th className="whitespace-nowrap px-3 py-3 font-semibold">Fecha</th>
                    <th className="whitespace-nowrap px-3 py-3 font-semibold">Acuario</th>
                    <th className="whitespace-nowrap px-3 py-3 font-semibold">Producto</th>
                    <th className="whitespace-nowrap px-3 py-3 text-right font-semibold">Cant.</th>
                    <th className="whitespace-nowrap px-3 py-3 text-right font-semibold">Total</th>
                    <th className="hidden xl:table-cell whitespace-nowrap px-3 py-3 font-semibold">Factura acuario</th>
                    <th className="whitespace-nowrap px-3 py-3 font-semibold">Estado</th>
                    <th className="px-3 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-abyss-900/5">
                  {ventas.map((v) => (
                    <tr key={v.id} className={v.anulada ? "text-abyss-900/40 line-through" : ""}>
                      <td className="whitespace-nowrap px-3 py-2.5">{formatFecha(v.fechaVenta)}</td>
                      <td className="px-3 py-2.5">{v.ubicacionNombre}</td>
                      <td className="min-w-[10rem] px-3 py-2.5">{v.itemNombre}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">{v.cantidad}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">{formatColones(Number(v.total))}</td>
                      <td className="hidden whitespace-nowrap px-3 py-2.5 xl:table-cell">{v.facturaAcuario ?? "—"}</td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        {v.anulada ? (
                          <span className="rounded-md bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-600 no-underline">Anulada</span>
                        ) : (
                          <span className="rounded-md bg-seafoam-50 px-2 py-0.5 text-xs font-semibold text-seafoam-600">Vigente</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        {!v.anulada && puedeEditar && (
                          <button onClick={() => setAnulando(v)} className="text-xs font-semibold text-red-600 hover:underline">
                            Anular
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {liquidacionDe && (
        <LiquidacionAcuarioModal
          ubicacionId={liquidacionDe.id}
          nombre={liquidacionDe.nombre}
          onClose={() => setLiquidacionDe(null)}
        />
      )}

      {nuevaConsignacion && (
        <NuevaConsignacionModal
          acuarios={acuariosActivos.map((a) => ({ id: a.id, nombre: a.nombre }))}
          onClose={() => setNuevaConsignacion(false)}
          onCreado={cargar}
        />
      )}

      {portalDe && (
        <EnlacePortalModal ubicacionId={portalDe.id} nombre={portalDe.nombre} onClose={() => setPortalDe(null)} />
      )}

      {conteoDe && (
        <ConteoAcuarioModal
          ubicacionId={conteoDe.id}
          nombre={conteoDe.nombre}
          onClose={() => setConteoDe(null)}
          onChanged={cargar}
        />
      )}

      {movimiento && (
        <MovimientoAcuarioModal
          tipo={movimiento.tipo}
          ubicacionId={movimiento.acuario.id}
          nombre={movimiento.acuario.nombre}
          saldo={Number(movimiento.tipo === "cobro" ? movimiento.acuario.porCobrar : movimiento.acuario.porPagar)}
          onClose={() => setMovimiento(null)}
          onSaved={() => {
            setMovimiento(null);
            cargar();
          }}
        />
      )}

      {registrando && (
        <RegistrarVentaConsignacionModal
          acuarios={acuariosActivos}
          onClose={() => setRegistrando(false)}
          onSaved={() => {
            setRegistrando(false);
            cargar();
            recargarUbicaciones();
          }}
        />
      )}

      {anulando && (
        <Modal titulo="Anular venta" icono={<Handshake className="h-4 w-4" />} tono="ambar" ancho="sm" capa={60} onClose={() => setAnulando(null)}>
          <div className="space-y-4">
            <p className="text-sm text-abyss-900/70">
              Se anula la venta de {anulando.cantidad} × {anulando.itemNombre} en {anulando.ubicacionNombre}. La mercancía vuelve al acuario y el asiento se reversa.
            </p>
            {errorAnular && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{errorAnular}</p>}
            <div className="flex gap-3">
              <button onClick={() => setAnulando(null)} className="flex-1 rounded-xl border border-abyss-900/10 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100">
                Volver
              </button>
              <button onClick={confirmarAnular} disabled={ocupado} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
                {ocupado && <Loader2 className="h-4 w-4 animate-spin" />}
                Anular venta
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
