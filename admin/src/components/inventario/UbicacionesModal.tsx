import { useEffect, useState, type FormEvent } from "react";
import { Loader2, MapPin, Plus } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { Modal } from "@/components/Modal";
import { Interruptor } from "@/components/Interruptor";
import { inputClase } from "@/lib/estilos";
import { TIPO_UBICACION_LABELS, type TipoUbicacion, type Ubicacion } from "@/lib/ubicaciones";

// Administra los puntos donde hay mercancía: el local y los acuarios en consignación.
export function UbicacionesModal({
  ubicaciones,
  puedeEditar,
  onClose,
  onChanged,
}: {
  ubicaciones: Ubicacion[];
  puedeEditar: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [nuevo, setNuevo] = useState(false);
  const [nombre, setNombre] = useState("");
  const [tipo, setTipo] = useState<TipoUbicacion>("consignataria");
  const [direccion, setDireccion] = useState("");
  const [clienteId, setClienteId] = useState("");
  const [clientes, setClientes] = useState<{ id: string; nombre: string }[]>([]);
  const [editClienteId, setEditClienteId] = useState("");
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editNombre, setEditNombre] = useState("");
  const [editDireccion, setEditDireccion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  // Mayoristas con la consignación habilitada: de ellos se elige el dueño de un acuario.
  useEffect(() => {
    if (!puedeEditar) return;
    api
      .get<{ id: string; nombre: string }[]>("/inventario/ubicaciones/clientes-consignacion")
      .then(setClientes)
      .catch(() => setClientes([]));
  }, [puedeEditar]);

  async function ejecutar(accion: () => Promise<unknown>, mensajeError: string) {
    setError(null);
    setOcupado(true);
    try {
      await accion();
      onChanged();
      return true;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : mensajeError);
      return false;
    } finally {
      setOcupado(false);
    }
  }

  async function crear(e: FormEvent) {
    e.preventDefault();
    const ok = await ejecutar(
      () =>
        api.post("/inventario/ubicaciones", {
          nombre,
          tipo,
          direccion: direccion || undefined,
          clienteId: tipo === "consignataria" ? clienteId : undefined,
        }),
      "No se pudo crear la ubicación.",
    );
    if (ok) {
      setNombre("");
      setDireccion("");
      setClienteId("");
      setNuevo(false);
    }
  }

  async function guardarEdicion(u: Ubicacion) {
    const ok = await ejecutar(
      () =>
        api.patch(`/inventario/ubicaciones/${u.id}`, {
          nombre: editNombre,
          direccion: editDireccion,
          ...(u.tipo === "consignataria" && editClienteId && editClienteId !== u.clienteId ? { clienteId: editClienteId } : {}),
        }),
      "No se pudo guardar la ubicación.",
    );
    if (ok) setEditandoId(null);
  }

  function cambiarActiva(u: Ubicacion) {
    ejecutar(() => api.patch(`/inventario/ubicaciones/${u.id}`, { activa: !u.activa }), "No se pudo cambiar la ubicación.");
  }

  return (
    <Modal titulo="Ubicaciones" icono={<MapPin className="h-4 w-4" />} ancho="md" capa={60} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-abyss-900/60">
          Dónde está la mercancía: el local y los acuarios que tienen producto en consignación.
        </p>

        <ul className="divide-y divide-abyss-900/5 rounded-xl border border-abyss-900/10">
          {ubicaciones.map((u) => (
            <li key={u.id} className="px-4 py-3">
              {editandoId === u.id ? (
                <div className="space-y-2">
                  <input
                    value={editNombre}
                    onChange={(e) => setEditNombre(e.target.value)}
                    className={inputClase}
                    aria-label="Nombre"
                  />
                  <input
                    value={editDireccion}
                    onChange={(e) => setEditDireccion(e.target.value)}
                    placeholder="Dirección (opcional)"
                    className={inputClase}
                    aria-label="Dirección"
                  />
                  {u.tipo === "consignataria" && (
                    <select value={editClienteId} onChange={(e) => setEditClienteId(e.target.value)} className={`${inputClase} appearance-none`} aria-label="Cliente">
                      <option value="">{u.clienteNombre ? `Cliente: ${u.clienteNombre}` : "Sin cliente asignado"}</option>
                      {clientes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nombre}
                        </option>
                      ))}
                    </select>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setEditandoId(null)}
                      className="rounded-lg border border-abyss-900/10 px-3 py-1.5 text-xs font-semibold text-abyss-900/70 hover:bg-mist-100"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={ocupado || editNombre.trim().length < 2}
                      onClick={() => guardarEdicion(u)}
                      className="rounded-lg bg-ocean-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                    >
                      Guardar
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={!puedeEditar}
                    onClick={() => {
                      setEditandoId(u.id);
                      setEditNombre(u.nombre);
                      setEditDireccion(u.direccion ?? "");
                      setEditClienteId("");
                    }}
                    className="min-w-0 text-left disabled:cursor-default"
                  >
                    <p className="truncate text-sm font-semibold text-abyss-900">
                      {u.nombre}
                      {u.esPrincipal && (
                        <span className="ml-2 rounded-md bg-turquoise-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-ocean-700">
                          Principal
                        </span>
                      )}
                    </p>
                    <p className="truncate text-xs text-abyss-900/55">
                      {TIPO_UBICACION_LABELS[u.tipo]}
                      {u.direccion ? ` · ${u.direccion}` : ""}
                    </p>
                    {u.tipo === "consignataria" && (
                      <p className={`truncate text-xs ${u.clienteNombre ? "text-abyss-900/55" : "text-amber-700"}`}>
                        {u.clienteNombre ? `Cliente: ${u.clienteNombre}` : "Sin cliente asignado (tocá para asignarlo)"}
                      </p>
                    )}
                  </button>
                  {!u.esPrincipal && puedeEditar && (
                    <Interruptor activo={u.activa} onClick={() => cambiarActiva(u)} disabled={ocupado} etiqueta={u.activa ? "Activa" : "Inactiva"} />
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>

        {puedeEditar && !nuevo && (
          <button
            type="button"
            onClick={() => setNuevo(true)}
            className="flex items-center gap-2 rounded-xl border border-dashed border-abyss-900/20 px-4 py-2.5 text-sm font-semibold text-ocean-700 hover:bg-mist-50"
          >
            <Plus className="h-4 w-4" />
            Nueva ubicación
          </button>
        )}

        {puedeEditar && nuevo && (
          <form onSubmit={crear} className="space-y-3 rounded-xl bg-mist-50 p-4" noValidate>
            <input
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Nombre, por ejemplo: Acuario Marino Centro"
              className={inputClase}
              aria-label="Nombre de la ubicación"
            />
            <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoUbicacion)} className={`${inputClase} appearance-none`} aria-label="Tipo">
              <option value="consignataria">Acuario en consignación</option>
              <option value="propia">Local propio</option>
            </select>
            {tipo === "consignataria" && (
              <div>
                <select value={clienteId} onChange={(e) => setClienteId(e.target.value)} className={`${inputClase} appearance-none`} aria-label="Cliente dueño del acuario">
                  <option value="">Elegí el cliente mayorista…</option>
                  {clientes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-abyss-900/55">
                  {clientes.length === 0
                    ? "Todavía no hay clientes con consignación. Habilitala en Clientes (solo mayoristas)."
                    : "Solo aparecen los mayoristas con la consignación habilitada en Clientes."}
                </p>
              </div>
            )}
            <input
              value={direccion}
              onChange={(e) => setDireccion(e.target.value)}
              placeholder="Dirección (opcional)"
              className={inputClase}
              aria-label="Dirección"
            />
            <div className="flex gap-2">
              <button type="button" onClick={() => setNuevo(false)} className="flex-1 rounded-xl border border-abyss-900/10 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-white">
                Cancelar
              </button>
              <button
                type="submit"
                disabled={ocupado || nombre.trim().length < 2 || (tipo === "consignataria" && !clienteId)}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
              >
                {ocupado && <Loader2 className="h-4 w-4 animate-spin" />}
                Crear
              </button>
            </div>
          </form>
        )}

        {error && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>}
      </div>
    </Modal>
  );
}
