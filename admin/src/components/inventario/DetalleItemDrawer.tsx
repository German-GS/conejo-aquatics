import { useEffect, useRef, useState } from "react";
import {
  Boxes,
  Camera,
  CheckCircle2,
  ClipboardPaste,
  ImageOff,
  ClipboardList,
  Loader2,
  Pencil,
  PackagePlus,
  Skull,
  X,
} from "lucide-react";
import { api, ApiError, API_URL } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatColones } from "@/lib/format";
import {
  leerImagenDelPortapapeles,
  prepararImagen,
  puedeLeerPortapapeles,
  usePegarImagen,
} from "@/lib/imagen";
import {
  ESTADO_LOTE_LABELS,
  ORIGEN_LOTE_ES_ACTIVO_BIOLOGICO,
  TIPO_ITEM_LABELS,
  TIPO_MOVIMIENTO_LABELS,
  type InventarioItem,
  type Lote,
  type MovimientoInventario,
} from "@/lib/inventario";
import { SeccionesInput } from "./SeccionesInput";
import { aplanarArbol, type NodoCategoria } from "@/lib/categorias";
import { IngresarLoteModal } from "./IngresarLoteModal";
import { MortalidadModal } from "./MortalidadModal";
import { IngresoStockModal } from "./IngresoStockModal";
import { AjusteStockModal } from "./AjusteStockModal";
import { TrasladoModal } from "./TrasladoModal";
import { useUbicaciones, TIPO_UBICACION_LABELS, type ExistenciaUbicacion } from "@/lib/ubicaciones";

const ESTADO_BADGE: Record<string, string> = {
  cuarentena: "bg-amber-50 text-amber-600",
  disponible: "bg-seafoam-50 text-seafoam-600",
  agotado: "bg-mist-100 text-abyss-900/40",
};

export function DetalleItemDrawer({
  item,
  onClose,
  onChanged,
}: {
  item: InventarioItem;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { tienePermiso } = useAuth();
  const puedeCrear = tienePermiso("inventario.crear");
  const puedeEditar = tienePermiso("inventario.editar");

  const [itemActual, setItemActual] = useState(item);
  const [lotes, setLotes] = useState<Lote[] | null>(null);
  const [movimientos, setMovimientos] = useState<MovimientoInventario[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [modalLote, setModalLote] = useState(false);
  const [modalIngreso, setModalIngreso] = useState(false);
  const [modalAjuste, setModalAjuste] = useState(false);
  const [modalTraslado, setModalTraslado] = useState(false);
  const [existencias, setExistencias] = useState<ExistenciaUbicacion[]>([]);
  const { ubicaciones } = useUbicaciones();
  const [loteMortalidad, setLoteMortalidad] = useState<Lote | null>(null);
  const [accionEnCurso, setAccionEnCurso] = useState<string | null>(null);
  const [subiendoFoto, setSubiendoFoto] = useState(false);
  const inputFotoRef = useRef<HTMLInputElement>(null);
  const [fotoRota, setFotoRota] = useState(false);
  const [opcionesSecc, setOpcionesSecc] = useState<ReturnType<typeof aplanarArbol>>([]);
  const [guardandoSecc, setGuardandoSecc] = useState(false);
  const [marcas, setMarcas] = useState<{ id: string; nombre: string }[]>([]);
  const [seccGuardada, setSeccGuardada] = useState(false);
  // Nombre y descripción editables aquí mismo (el nombre a veces viene del Excel como un código).
  const [editandoNombre, setEditandoNombre] = useState(false);
  const [nombreTemp, setNombreTemp] = useState("");
  const [codigoTemp, setCodigoTemp] = useState("");
  const [descTemp, setDescTemp] = useState<string | null>(null); // null = sin cambios
  const [guardandoDatos, setGuardandoDatos] = useState(false);
  const [datosGuardados, setDatosGuardados] = useState<string | null>(null);

  async function guardarDatos(cuerpo: { nombre?: string; codigo?: string | null; descripcion?: string | null; marcaId?: string | null; ventaMayoreo?: boolean }, que: string) {
    setGuardandoDatos(true);
    setError(null);
    try {
      await api.patch(`/inventario/${item.id}`, cuerpo);
      setEditandoNombre(false);
      setDescTemp(null);
      setDatosGuardados(que);
      setTimeout(() => setDatosGuardados(null), 2500);
      refrescar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo guardar.");
    } finally {
      setGuardandoDatos(false);
    }
  }

  useEffect(() => {
    api.get<NodoCategoria[]>("/categorias").then((a) => setOpcionesSecc(aplanarArbol(a))).catch(() => undefined);
    api.get<{ id: string; nombre: string }[]>("/marcas").then(setMarcas).catch(() => undefined);
  }, []);

  // Se guarda solo al cambiar las tarjetas; si falla, se vuelve a cargar lo que hay guardado.
  async function guardarSecciones(ids: string[]) {
    setGuardandoSecc(true);
    setSeccGuardada(false);
    setError(null);
    try {
      await api.patch(`/inventario/${item.id}`, { categoriaId: ids[0] ?? null, categoriasExtraIds: ids.slice(1) });
      setSeccGuardada(true);
      setTimeout(() => setSeccGuardada(false), 2500);
      refrescar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudieron guardar las secciones.");
      cargarTodo();
    } finally {
      setGuardandoSecc(false);
    }
  }

  const esAnimal = itemActual.tipo === "animal_vivo";

  async function cargarTodo() {
    try {
      const [itemFresco, movs, ubicados] = await Promise.all([
        api.get<InventarioItem>(`/inventario/${item.id}`),
        api.get<MovimientoInventario[]>(`/inventario/${item.id}/movimientos`),
        api.get<ExistenciaUbicacion[]>(`/inventario/${item.id}/existencias`),
      ]);
      setItemActual(itemFresco);
      setMovimientos(movs);
      setExistencias(ubicados);
      if (esAnimal) {
        setLotes(await api.get<Lote[]>(`/inventario/${item.id}/lotes`));
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cargar el detalle.");
    }
  }

  useEffect(() => {
    cargarTodo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id]);

  function refrescar() {
    onChanged();
    cargarTodo();
  }

  async function subirFoto(original: File) {
    if (!puedeEditar) return;
    setSubiendoFoto(true);
    setError(null);
    try {
      const archivo = await prepararImagen(original);
      const actualizado = await api.upload<InventarioItem>(
        `/inventario/${item.id}/imagen`,
        archivo,
      );
      setItemActual(actualizado);
      setFotoRota(false);
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo subir la foto.");
    } finally {
      setSubiendoFoto(false);
    }
  }

  // Pegar con Ctrl/⌘+V mientras el panel está abierto (y no hay otra
  // ventana encima, como el ingreso de lote).
  usePegarImagen(
    subirFoto,
    puedeEditar && !subiendoFoto && !modalLote && !modalIngreso && !modalAjuste && !loteMortalidad,
  );

  async function pegarDesdePortapapeles() {
    setError(null);
    try {
      const archivo = await leerImagenDelPortapapeles();
      if (!archivo) {
        setError("No hay ninguna imagen en el portapapeles. Copiá la foto primero.");
        return;
      }
      await subirFoto(archivo);
    } catch {
      setError("No se pudo leer el portapapeles. Probá con Ctrl+V (⌘+V en Mac) o subí el archivo.");
    }
  }

  async function marcarDisponible(lote: Lote) {
    setAccionEnCurso(lote.id);
    setError(null);
    try {
      await api.post(`/inventario/lotes/${lote.id}/disponible`);
      refrescar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo pasar el lote a disponible.");
    } finally {
      setAccionEnCurso(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-abyss-950/40">
      <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-abyss-900/5 px-6 py-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-abyss-900/40">
              {TIPO_ITEM_LABELS[itemActual.tipo]}
            </p>
            {editandoNombre ? (
              <form
                className="space-y-2.5 pr-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const n = nombreTemp.trim();
                  const c = codigoTemp.trim();
                  if (!n) return;
                  const cuerpo: { nombre?: string; codigo?: string | null } = {};
                  if (n !== itemActual.nombre) cuerpo.nombre = n;
                  if (c !== (itemActual.codigo ?? "")) cuerpo.codigo = c === "" ? null : c;
                  if (Object.keys(cuerpo).length > 0) void guardarDatos(cuerpo, "Nombre y código guardados");
                  else setEditandoNombre(false);
                }}
              >
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-abyss-900/55">Nombre comercial (se muestra en la página)</span>
                  <input
                    autoFocus
                    value={nombreTemp}
                    onChange={(e) => setNombreTemp(e.target.value)}
                    onKeyDown={(e) => e.key === "Escape" && setEditandoNombre(false)}
                    className="w-full min-w-0 rounded-lg border border-turquoise-500 px-2.5 py-1.5 text-base font-bold text-abyss-900 outline-none"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-abyss-900/55">Código (interno y facturación, no se publica)</span>
                  <input
                    value={codigoTemp}
                    onChange={(e) => setCodigoTemp(e.target.value)}
                    onKeyDown={(e) => e.key === "Escape" && setEditandoNombre(false)}
                    className="w-full min-w-0 rounded-lg border border-abyss-900/15 px-2.5 py-1.5 text-sm text-abyss-900 outline-none focus:border-turquoise-500"
                  />
                </label>
                <div className="flex gap-2">
                  <button disabled={guardandoDatos || !nombreTemp.trim()} className="rounded-lg bg-ocean-700 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50">
                    {guardandoDatos ? "Guardando…" : "Guardar"}
                  </button>
                  <button type="button" onClick={() => setEditandoNombre(false)} className="rounded-lg px-3 py-1.5 text-sm font-medium text-abyss-900/55 hover:bg-mist-100">
                    Cancelar
                  </button>
                </div>
              </form>
            ) : (
              <h2 className="font-display text-lg font-bold text-abyss-900">
                {itemActual.nombre}
                {puedeEditar && (
                  <button
                    aria-label="Cambiar nombre"
                    title="Cambiar nombre"
                    onClick={() => {
                      setNombreTemp(itemActual.nombre);
                      // Si no tiene código, el nombre actual (que suele ser el código del Excel) se conserva como código.
                      setCodigoTemp(itemActual.codigo ?? itemActual.nombre);
                      setEditandoNombre(true);
                    }}
                    className="ml-1.5 inline-flex rounded-full p-1 align-middle text-abyss-900/35 hover:bg-mist-100 hover:text-ocean-700"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                )}
                {itemActual.codigo && (
                  <span className="ml-1.5 text-sm font-normal text-abyss-900/40">
                    · {itemActual.codigo}
                  </span>
                )}
              </h2>
            )}
            {!editandoNombre && !itemActual.codigo && puedeEditar && (
              <p className="mt-0.5 text-xs text-amber-600">Sin código interno: usá el lápiz para registrarlo.</p>
            )}
            {datosGuardados && (
              <p className="mt-1 flex items-center gap-1 text-xs font-medium text-seafoam-600">
                <CheckCircle2 className="h-3.5 w-3.5" /> {datosGuardados}
              </p>
            )}
            <div className="mt-1.5 flex items-center gap-3 text-sm text-abyss-900/60">
              <span>{formatColones(Number(itemActual.precioDetalle))} detalle</span>
              <span>·</span>
              {itemActual.ventaMayoreo === false ? (
                <span className="text-abyss-900/40">No se vende al por mayor</span>
              ) : (
                <span>{formatColones(Number(itemActual.precioMayoreo))} mayoreo</span>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-abyss-900/40 hover:bg-mist-100"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <div
            className="mb-6 flex items-center gap-4"
            onDragOver={puedeEditar ? (e) => e.preventDefault() : undefined}
            onDrop={
              puedeEditar
                ? (e) => {
                    e.preventDefault();
                    const archivo = e.dataTransfer.files?.[0];
                    if (archivo) subirFoto(archivo);
                  }
                : undefined
            }
          >
            <button
              type="button"
              onClick={() => inputFotoRef.current?.click()}
              disabled={!puedeEditar || subiendoFoto}
              className="group relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-mist-50 ring-1 ring-abyss-900/5 disabled:cursor-not-allowed"
            >
              {itemActual.imagenUrl && fotoRota ? (
                <ImageOff className="h-6 w-6 text-amber-600/70" />
              ) : itemActual.imagenUrl ? (
                <img
                  key={itemActual.imagenUrl}
                  src={`${API_URL}${itemActual.imagenUrl}`}
                  alt={itemActual.nombre}
                  onError={() => setFotoRota(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Camera className="h-6 w-6 text-abyss-900/25" />
              )}
              {puedeEditar && (
                <span className="absolute inset-0 flex items-center justify-center bg-abyss-950/0 text-white opacity-0 transition-all group-hover:bg-abyss-950/50 group-hover:opacity-100">
                  {subiendoFoto ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Camera className="h-5 w-5" />
                  )}
                </span>
              )}
            </button>
            <input
              ref={inputFotoRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={(e) => {
                const archivo = e.target.files?.[0];
                if (archivo) subirFoto(archivo);
                e.target.value = "";
              }}
            />
            <div className="text-xs text-abyss-900/45">
              {puedeEditar ? (
                <>
                  <p>
                    <strong className="font-semibold text-abyss-900/65">Pegá la foto</strong> con
                    Ctrl+V (⌘+V en Mac), arrastrala acá o hacé click para elegir el archivo.
                  </p>
                  <p className="mt-0.5">
                    Sirve copiarla directo desde WhatsApp. Se ajusta sola de tamaño.
                  </p>
                  {fotoRota && (
                    <p className="mt-1 font-semibold text-amber-600">
                      La foto anterior de este producto se perdió — subí una nueva.
                    </p>
                  )}
                  {puedeLeerPortapapeles && (
                    <button
                      type="button"
                      onClick={pegarDesdePortapapeles}
                      disabled={subiendoFoto}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-mist-100 px-3 py-1.5 text-xs font-semibold text-abyss-900/70 hover:bg-mist-200 disabled:opacity-50"
                    >
                      <ClipboardPaste className="h-3.5 w-3.5" />
                      Pegar desde el portapapeles
                    </button>
                  )}
                </>
              ) : (
                "Foto del producto."
              )}
            </div>
          </div>

          <div className="mb-6 flex items-center justify-between rounded-xl bg-mist-50 px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              <Boxes className="h-4 w-4 text-abyss-900/40" />
              <span className="text-sm text-abyss-900/60">Stock actual</span>
            </div>
            <span className="text-lg font-bold text-abyss-900">
              {itemActual.stock}
              {itemActual.unidadMedida !== "unidad" && (
                <span className="ml-1 text-sm font-normal text-abyss-900/40">
                  {itemActual.unidadMedida}
                </span>
              )}
            </span>
          </div>

          <div className="mb-6">
            <div className="mb-1.5 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-abyss-900">Secciones del sitio</h3>
              {guardandoSecc && <span className="flex items-center gap-1 text-xs text-abyss-900/50"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Guardando…</span>}
              {seccGuardada && <span className="flex items-center gap-1 text-xs font-medium text-seafoam-600"><CheckCircle2 className="h-3.5 w-3.5" /> Guardado</span>}
            </div>
            <SeccionesInput
              opciones={opcionesSecc}
              ids={[...(itemActual.categoria ? [itemActual.categoria.id] : []), ...(itemActual.categoriasExtra?.map((c) => c.id) ?? [])]}
              disabled={!puedeEditar}
              ocupado={guardandoSecc}
              onChange={guardarSecciones}
            />
          </div>

          <div className="mb-6">
            <h3 className="mb-1.5 font-display text-sm font-bold text-abyss-900">Marca</h3>
            <select
              value={itemActual.marca?.id ?? ""}
              disabled={!puedeEditar || guardandoDatos}
              onChange={(e) => void guardarDatos({ marcaId: e.target.value || null }, "Marca guardada")}
              aria-label="Marca"
              className="h-11 w-full rounded-xl border border-abyss-900/10 bg-mist-50 px-3.5 text-sm text-abyss-900 outline-none focus:border-turquoise-500 focus:bg-white disabled:opacity-60"
            >
              <option value="">Sin marca</option>
              {marcas.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nombre}
                </option>
              ))}
            </select>
            <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-sm text-abyss-900/80">
              <input
                type="checkbox"
                checked={itemActual.ventaMayoreo !== false}
                disabled={!puedeEditar || guardandoDatos}
                onChange={(e) => void guardarDatos({ ventaMayoreo: e.target.checked }, e.target.checked ? "Se vende al por mayor" : "Ya no se vende al por mayor")}
                className="mt-0.5 h-4 w-4 accent-ocean-700"
              />
              <span>
                Se vende al por mayor
                {itemActual.ventaMayoreo === false && (
                  <span className="block text-xs text-abyss-900/45">Los mayoristas pagan el precio de detalle.</span>
                )}
                {itemActual.ventaMayoreo !== false && Number(itemActual.precioMayoreo) >= Number(itemActual.precioDetalle) && (
                  <span className="block text-xs text-amber-600">Falta fijar su precio de mayoreo: editalo con el lápiz de la lista de Inventario.</span>
                )}
              </span>
            </label>
          </div>

          {puedeEditar ? (
            <div className="mb-6">
              <h3 className="mb-1.5 font-display text-sm font-bold text-abyss-900">Descripción</h3>
              <textarea
                value={descTemp ?? itemActual.descripcion ?? ""}
                onChange={(e) => setDescTemp(e.target.value)}
                rows={3}
                placeholder="Detalles del producto: color, tamaño, cuidados, para qué sirve…"
                className="w-full resize-y rounded-xl border border-abyss-900/10 bg-mist-50 px-3.5 py-2.5 text-sm outline-none focus:border-turquoise-500 focus:bg-white focus:ring-2 focus:ring-turquoise-500/20"
              />
              {descTemp !== null && descTemp !== (itemActual.descripcion ?? "") && (
                <div className="mt-2 flex gap-2">
                  <button
                    disabled={guardandoDatos}
                    onClick={() => guardarDatos({ descripcion: descTemp.trim() === "" ? null : descTemp.trim() }, "Descripción guardada")}
                    className="rounded-lg bg-ocean-700 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-ocean-800 disabled:opacity-50"
                  >
                    {guardandoDatos ? "Guardando…" : "Guardar descripción"}
                  </button>
                  <button onClick={() => setDescTemp(null)} className="rounded-lg px-3 py-1.5 text-sm font-medium text-abyss-900/55 hover:bg-mist-100">
                    Descartar
                  </button>
                </div>
              )}
            </div>
          ) : (
            itemActual.descripcion && <p className="mb-6 text-sm text-abyss-900/60">{itemActual.descripcion}</p>
          )}

          {error && (
            <p className="mb-4 rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">
              {error}
            </p>
          )}

          {esAnimal ? (
            <div className="mb-8">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-abyss-900">
                  Lotes
                </h3>
                {puedeCrear && (
                  <button
                    onClick={() => setModalLote(true)}
                    className="flex items-center gap-1.5 rounded-lg bg-mist-50 px-2.5 py-1.5 text-xs font-semibold text-ocean-700 hover:bg-mist-100"
                  >
                    <PackagePlus className="h-3.5 w-3.5" />
                    Ingresar lote
                  </button>
                )}
              </div>

              {!lotes ? (
                <p className="text-sm text-abyss-900/40">Cargando…</p>
              ) : lotes.length === 0 ? (
                <p className="rounded-xl border border-dashed border-abyss-900/10 px-4 py-6 text-center text-sm text-abyss-900/45">
                  Todavía no hay lotes ingresados.
                </p>
              ) : (
                <div className="space-y-2">
                  {lotes.map((lote) => (
                    <div
                      key={lote.id}
                      className="rounded-xl border border-abyss-900/5 p-3.5"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-semibold text-abyss-900">
                            {lote.numeroLote}
                            {lote.proveedor && (
                              <span className="ml-1.5 font-normal text-abyss-900/45">
                                · {lote.proveedor}
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-abyss-900/45">
                            {lote.cantidadDisponible} de {lote.cantidadIngresada} disponibles
                          </p>
                          <span
                            className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                              ORIGEN_LOTE_ES_ACTIVO_BIOLOGICO[lote.origen]
                                ? "bg-turquoise-50 text-turquoise-600"
                                : "bg-mist-100 text-abyss-900/45"
                            }`}
                          >
                            {lote.origen === "produccion_propia"
                              ? "Producción propia · NIIF 41"
                              : lote.origen === "compra_engorde"
                                ? "En engorde · NIIF 41"
                                : "Comprado · NIC 2"}
                          </span>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${ESTADO_BADGE[lote.estado]}`}
                        >
                          {ESTADO_LOTE_LABELS[lote.estado]}
                        </span>
                      </div>

                      {puedeEditar && lote.estado !== "agotado" && (
                        <div className="mt-3 flex gap-2">
                          {lote.estado === "cuarentena" && (
                            <button
                              onClick={() => marcarDisponible(lote)}
                              disabled={accionEnCurso === lote.id}
                              className="flex items-center gap-1.5 rounded-lg bg-seafoam-50 px-2.5 py-1.5 text-xs font-semibold text-seafoam-600 hover:bg-seafoam-100 disabled:opacity-50"
                            >
                              {accionEnCurso === lote.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              )}
                              Marcar disponible
                            </button>
                          )}
                          <button
                            onClick={() => setLoteMortalidad(lote)}
                            className="flex items-center gap-1.5 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-100"
                          >
                            <Skull className="h-3.5 w-3.5" />
                            Mortalidad
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="mb-8">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-abyss-900">
                  Stock
                </h3>
                <div className="flex gap-2">
                  {puedeCrear && (
                    <button
                      onClick={() => setModalIngreso(true)}
                      className="flex items-center gap-1.5 rounded-lg bg-mist-50 px-2.5 py-1.5 text-xs font-semibold text-ocean-700 hover:bg-mist-100"
                    >
                      <PackagePlus className="h-3.5 w-3.5" />
                      Ingresar
                    </button>
                  )}
                  {puedeEditar && (
                    <button
                      onClick={() => setModalAjuste(true)}
                      className="flex items-center gap-1.5 rounded-lg bg-mist-50 px-2.5 py-1.5 text-xs font-semibold text-ocean-700 hover:bg-mist-100"
                    >
                      <ClipboardList className="h-3.5 w-3.5" />
                      Ajustar
                    </button>
                  )}
                </div>
              </div>
              <p className="text-xs text-abyss-900/45">
                Mercancía general — sin lotes ni cuarentena.
              </p>
              {existencias.length > 0 && (
                <ul className="mt-3 divide-y divide-abyss-900/5 rounded-xl border border-abyss-900/10">
                  {existencias.map((x) => (
                    <li key={x.ubicacionId} className="flex items-center justify-between px-3.5 py-2 text-sm">
                      <span className="text-abyss-900/75">
                        {x.nombre}
                        <span className="ml-2 text-xs text-abyss-900/45">{TIPO_UBICACION_LABELS[x.tipo]}</span>
                      </span>
                      <span className="font-semibold text-abyss-900">{x.cantidad}</span>
                    </li>
                  ))}
                </ul>
              )}
              {puedeEditar && existencias.some((x) => x.cantidad > 0) && (
                <button
                  onClick={() => setModalTraslado(true)}
                  className="mt-3 flex items-center gap-1.5 rounded-lg bg-mist-50 px-2.5 py-1.5 text-xs font-semibold text-ocean-700 hover:bg-mist-100"
                >
                  Trasladar entre ubicaciones
                </button>
              )}
            </div>
          )}

          <div>
            <h3 className="mb-3 font-display text-sm font-bold text-abyss-900">
              Movimientos
            </h3>
            {!movimientos ? (
              <p className="text-sm text-abyss-900/40">Cargando…</p>
            ) : movimientos.length === 0 ? (
              <p className="rounded-xl border border-dashed border-abyss-900/10 px-4 py-6 text-center text-sm text-abyss-900/45">
                Sin movimientos todavía.
              </p>
            ) : (
              <div className="divide-y divide-abyss-900/5">
                {movimientos.map((m) => (
                  <div key={m.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="text-sm text-abyss-900">
                        {TIPO_MOVIMIENTO_LABELS[m.tipo] ?? m.tipo}
                        {m.lote && (
                          <span className="text-abyss-900/40"> · {m.lote.numeroLote}</span>
                        )}
                        {m.ubicacion && (
                          <span className="text-abyss-900/40"> · {m.ubicacion.nombre}</span>
                        )}
                      </p>
                      <p className="text-xs text-abyss-900/40">
                        {new Date(m.creadoEn).toLocaleString("es-CR")}
                        {m.creadoPor && ` · ${m.creadoPor.nombre}`}
                      </p>
                    </div>
                    <span
                      className={`text-sm font-semibold ${
                        m.cantidad >= 0 ? "text-seafoam-600" : "text-red-500"
                      }`}
                    >
                      {m.cantidad >= 0 ? "+" : ""}
                      {m.cantidad}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {modalLote && (
        <IngresarLoteModal
          itemId={item.id}
          onClose={() => setModalLote(false)}
          onSaved={() => {
            setModalLote(false);
            refrescar();
          }}
        />
      )}

      {modalIngreso && (
        <IngresoStockModal
          itemId={item.id}
          onClose={() => setModalIngreso(false)}
          onSaved={() => {
            setModalIngreso(false);
            refrescar();
          }}
        />
      )}

      {modalTraslado && ubicaciones && (
        <TrasladoModal
          itemId={item.id}
          itemNombre={itemActual.nombre}
          ubicaciones={ubicaciones}
          onClose={() => setModalTraslado(false)}
          onSaved={() => {
            setModalTraslado(false);
            refrescar();
          }}
        />
      )}

      {modalAjuste && (
        <AjusteStockModal
          itemId={item.id}
          stockActual={itemActual.stock}
          onClose={() => setModalAjuste(false)}
          onSaved={() => {
            setModalAjuste(false);
            refrescar();
          }}
        />
      )}

      {loteMortalidad && (
        <MortalidadModal
          loteId={loteMortalidad.id}
          numeroLote={loteMortalidad.numeroLote}
          cantidadDisponible={loteMortalidad.cantidadDisponible}
          onClose={() => setLoteMortalidad(null)}
          onSaved={() => {
            setLoteMortalidad(null);
            refrescar();
          }}
        />
      )}
    </div>
  );
}
