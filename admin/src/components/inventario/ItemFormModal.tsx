import { useEffect, useRef, useState, type FormEvent } from "react";
import { Camera, ChevronDown, Loader2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { prepararImagen, usePegarImagen } from "@/lib/imagen";
import {
  TIPO_ITEM_LABELS,
  TIPOS_ITEM,
  UNIDADES_MEDIDA,
  UNIDAD_MEDIDA_LABELS,
  type InventarioItem,
  type TipoItem,
  type UnidadMedida,
} from "@/lib/inventario";
import { SeccionesInput } from "./SeccionesInput";
import { aplanarArbol, type NodoCategoria } from "@/lib/categorias";
import { Modal } from "@/components/Modal";
import { Interruptor } from "@/components/Interruptor";

const TAMANO_MAXIMO_FOTO = 5 * 1024 * 1024;

export function ItemFormModal({
  item,
  onClose,
  onSaved,
}: {
  item?: InventarioItem;
  onClose: () => void;
  onSaved: () => void;
}) {
  const editando = !!item;

  const [nombre, setNombre] = useState(item?.nombre ?? "");
  const [codigo, setCodigo] = useState(item?.codigo ?? "");
  const [descripcion, setDescripcion] = useState(item?.descripcion ?? "");
  const [unidadMedida, setUnidadMedida] = useState<UnidadMedida>(
    item?.unidadMedida ?? "unidad",
  );
  const [tipo, setTipo] = useState<TipoItem>(item?.tipo ?? "animal_vivo");
  const [precioDetalle, setPrecioDetalle] = useState(item?.precioDetalle ?? "");
  const [precioMayoreo, setPrecioMayoreo] = useState(item?.precioMayoreo ?? "");
  const [ventaMayoreo, setVentaMayoreo] = useState(item?.ventaMayoreo ?? true);
  const [costoUnitario, setCostoUnitario] = useState(item?.costoUnitario ?? "");
  const [precioAcuario, setPrecioAcuario] = useState(item?.precioAcuario ?? "");
  const [categoriaId, setCategoriaId] = useState(item?.categoria?.id ?? "");
  const [marcaId, setMarcaId] = useState(item?.marca?.id ?? "");
  const [marcas, setMarcas] = useState<{ id: string; nombre: string }[]>([]);
  const [retiroConsignacion, setRetiroConsignacion] = useState(item?.retiroConsignacion ?? false);
  const [extrasIds, setExtrasIds] = useState<string[]>(item?.categoriasExtra?.map((c) => c.id) ?? []);
  // Promoción al por mayor (opcional): «lleve N, regalan M».
  const [conPromo, setConPromo] = useState(!!item?.promoLleve);
  const [promoLleve, setPromoLleve] = useState(item?.promoLleve ? String(item.promoLleve) : "3");
  const [promoRegalo, setPromoRegalo] = useState(item?.promoRegalo ? String(item.promoRegalo) : "1");
  const [opcionesCategoria, setOpcionesCategoria] = useState<
    ReturnType<typeof aplanarArbol> | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Solo aplica al crear: la foto necesita el id del ítem, así que se sube
  // justo después de crearlo. Si esa subida falla, guardamos el ítem ya
  // creado acá para que un reintento no lo vuelva a crear por duplicado.
  const [creado, setCreado] = useState<InventarioItem | null>(null);
  const [foto, setFoto] = useState<File | null>(null);
  const [fotoPreview, setFotoPreview] = useState<string | null>(null);
  const inputFotoRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api
      .get<NodoCategoria[]>("/categorias")
      .then((arbol) => setOpcionesCategoria(aplanarArbol(arbol)))
      .catch(() => setOpcionesCategoria([]));
    api.get<{ id: string; nombre: string }[]>("/marcas").then(setMarcas).catch(() => setMarcas([]));
  }, []);

  useEffect(() => {
    if (!foto) {
      setFotoPreview(null);
      return;
    }
    const url = URL.createObjectURL(foto);
    setFotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [foto]);

  async function elegirFoto(original: File | undefined) {
    if (!original) return;
    if (!original.type.startsWith("image/")) {
      setError("Solo se aceptan imágenes (JPG, PNG, WEBP, GIF).");
      return;
    }
    try {
      const archivo = await prepararImagen(original);
      if (archivo.size > TAMANO_MAXIMO_FOTO) {
        setError("La foto no puede pesar más de 5 MB.");
        return;
      }
      setError(null);
      setFoto(archivo);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo leer la imagen.");
    }
  }

  // Pegar con Ctrl/⌘+V (solo al crear: al editar la foto se cambia desde el detalle).
  usePegarImagen(elegirFoto, !editando);

  // El mayoreo (distribuidores) siempre tiene que ser MENOR que el detalle. Se
  // exige solo cuando se crea o cuando se cambia algún precio: un producto
  // antiguo con precios iguales se puede seguir editando (nombre, foto, etc.)
  // sin tocarlos, y ahí solo se avisa.
  const preciosCambiaron =
    !editando ||
    Number(precioDetalle) !== Number(item?.precioDetalle) ||
    Number(precioMayoreo) !== Number(item?.precioMayoreo) ||
    ventaMayoreo !== (item?.ventaMayoreo ?? true);
  // Sin venta al por mayor no hay precio de mayoreo que validar: se usa el de detalle.
  const mayoreoNoMenor =
    ventaMayoreo && precioDetalle !== "" && precioMayoreo !== "" && Number(precioMayoreo) >= Number(precioDetalle);
  const mayoreoExcede = mayoreoNoMenor && preciosCambiaron;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (mayoreoExcede) {
      setError("El precio al mayoreo debe ser menor que el precio al detalle.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      let itemId = editando ? item.id : creado?.id;

      if (!itemId) {
        const body = {
          nombre,
          codigo: codigo.trim() === "" ? undefined : codigo.trim(),
          descripcion: descripcion.trim() === "" ? undefined : descripcion.trim(),
          unidadMedida,
          tipo,
          precioDetalle: Number(precioDetalle),
          precioMayoreo: ventaMayoreo ? Number(precioMayoreo) : Number(precioDetalle),
          ventaMayoreo,
          costoUnitario: costoUnitario === "" ? undefined : Number(costoUnitario),
          precioAcuario: precioAcuario === "" ? undefined : Number(precioAcuario),
          categoriaId: categoriaId === "" ? undefined : categoriaId,
          retiroConsignacion,
          categoriasExtraIds: extrasIds.filter((id) => id !== categoriaId),
          marcaId: marcaId === "" ? null : marcaId,
          ...(conPromo && { promoLleve: Number(promoLleve), promoRegalo: Number(promoRegalo) }),
        };
        const nuevo = await api.post<InventarioItem>("/inventario", body);
        setCreado(nuevo);
        itemId = nuevo.id;
      } else if (editando) {
        const body = {
          nombre,
          codigo: codigo.trim() === "" ? undefined : codigo.trim(),
          descripcion: descripcion.trim() === "" ? undefined : descripcion.trim(),
          unidadMedida,
          tipo,
          precioDetalle: Number(precioDetalle),
          precioMayoreo: ventaMayoreo ? Number(precioMayoreo) : Number(precioDetalle),
          ventaMayoreo,
          costoUnitario: costoUnitario === "" ? undefined : Number(costoUnitario),
          precioAcuario: precioAcuario === "" ? null : Number(precioAcuario),
          categoriaId: categoriaId === "" ? null : categoriaId,
          retiroConsignacion,
          categoriasExtraIds: extrasIds.filter((id) => id !== categoriaId),
          marcaId: marcaId === "" ? null : marcaId,
          promoLleve: conPromo ? Number(promoLleve) : null,
          promoRegalo: conPromo ? Number(promoRegalo) : null,
        };
        await api.patch(`/inventario/${item.id}`, body);
      }

      if (foto && itemId) {
        await api.upload(`/inventario/${itemId}/imagen`, foto);
      }

      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo guardar el ítem.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal titulo={editando ? "Editar ítem" : "Agregar al inventario"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
            Nombre
          </label>
          <input
            required
            disabled={!!creado}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Ej. Betta macho, cola de velo"
            className="w-full rounded-xl border border-abyss-900/10 bg-mist-50 px-3.5 py-2.5 text-sm outline-none focus:border-turquoise-500 focus:bg-white focus:ring-2 focus:ring-turquoise-500/20 disabled:opacity-60"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
            Código
          </label>
          <input
            disabled={!!creado}
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            placeholder="Opcional — ej. BET-COL-01"
            className="w-full rounded-xl border border-abyss-900/10 bg-mist-50 px-3.5 py-2.5 text-sm outline-none focus:border-turquoise-500 focus:bg-white focus:ring-2 focus:ring-turquoise-500/20 disabled:opacity-60"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
            Descripción
          </label>
          <textarea
            disabled={!!creado}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="Opcional — detalles de color, tamaño, cuidados, etc."
            rows={2}
            className="w-full resize-none rounded-xl border border-abyss-900/10 bg-mist-50 px-3.5 py-2.5 text-sm outline-none focus:border-turquoise-500 focus:bg-white focus:ring-2 focus:ring-turquoise-500/20 disabled:opacity-60"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
            Tipo
          </label>
          <div className="grid grid-cols-2 gap-2">
            {TIPOS_ITEM.map((t) => (
              <button
                type="button"
                key={t}
                disabled={editando || !!creado}
                onClick={() => setTipo(t)}
                className={`rounded-xl border px-2 py-2.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  tipo === t
                    ? "border-turquoise-500 bg-turquoise-50 text-ocean-700"
                    : "border-abyss-900/10 bg-mist-50 text-abyss-900/60 hover:bg-mist-100"
                }`}
              >
                {TIPO_ITEM_LABELS[t]}
              </button>
            ))}
          </div>
          {editando && (
            <p className="mt-1.5 text-xs text-abyss-900/40">
              El tipo no se puede cambiar una vez creado el ítem.
            </p>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
            Unidad de medida
          </label>
          <div className="relative">
            <select
              disabled={!!creado}
              value={unidadMedida}
              onChange={(e) => setUnidadMedida(e.target.value as UnidadMedida)}
              className="w-full appearance-none rounded-xl border border-abyss-900/10 bg-mist-50 px-3.5 py-2.5 pr-9 text-sm text-abyss-900 outline-none focus:border-turquoise-500 focus:bg-white focus:ring-2 focus:ring-turquoise-500/20 disabled:opacity-60"
            >
              {UNIDADES_MEDIDA.map((u) => (
                <option key={u} value={u}>
                  {UNIDAD_MEDIDA_LABELS[u]}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/35" />
          </div>
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-mist-50 p-3.5 text-sm text-abyss-900/80">
          <input
            type="checkbox"
            disabled={!!creado}
            checked={ventaMayoreo}
            onChange={(e) => setVentaMayoreo(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-ocean-700"
          />
          <span>
            <span className="font-semibold text-abyss-900">Se vende al por mayor</span>
            <span className="mt-0.5 block text-xs text-abyss-900/55">
              Apagado: el producto no tiene precio de mayoreo y los clientes mayoristas pagan el precio de detalle.
            </span>
          </span>
        </label>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
              Precio detalle (₡)
            </label>
            <input
              required
              disabled={!!creado}
              type="number"
              min={1}
              step="1"
              value={precioDetalle}
              onChange={(e) => setPrecioDetalle(e.target.value)}
              className="w-full rounded-xl border border-abyss-900/10 bg-mist-50 px-3.5 py-2.5 text-sm outline-none focus:border-turquoise-500 focus:bg-white focus:ring-2 focus:ring-turquoise-500/20 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
              Precio mayoreo (₡)
            </label>
            <input
              required={ventaMayoreo}
              disabled={!!creado || !ventaMayoreo}
              type="number"
              min={1}
              step="1"
              value={ventaMayoreo ? precioMayoreo : precioDetalle}
              onChange={(e) => setPrecioMayoreo(e.target.value)}
              aria-invalid={mayoreoExcede}
              className={`w-full rounded-xl border bg-mist-50 px-3.5 py-2.5 text-sm outline-none focus:bg-white focus:ring-2 disabled:opacity-60 ${
                mayoreoExcede
                  ? "border-red-300 focus:border-red-400 focus:ring-red-200"
                  : "border-abyss-900/10 focus:border-turquoise-500 focus:ring-turquoise-500/20"
              }`}
            />
          </div>
        </div>
        {mayoreoExcede ? (
          <p className="-mt-2 text-xs font-medium text-red-600">
            El mayoreo debe ser menor que el precio al detalle.
          </p>
        ) : mayoreoNoMenor ? (
          <p className="-mt-2 text-xs font-medium text-amber-600">
            Este producto tiene el mayoreo igual al detalle. Corregilo cuando puedas: el mayoreo
            debe ser menor.
          </p>
        ) : ventaMayoreo ? (
          <p className="-mt-2 text-xs text-abyss-900/40">
            El precio al mayoreo (distribuidores) debe ser menor que el del detalle.
          </p>
        ) : (
          <p className="-mt-2 text-xs text-abyss-900/40">Este producto no se vende al por mayor: el precio de mayoreo queda igual al de detalle.</p>
        )}

        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
            Costo unitario (₡)
          </label>
          <input
            disabled={!!creado}
            type="number"
            min={0}
            step="1"
            value={costoUnitario}
            onChange={(e) => setCostoUnitario(e.target.value)}
            placeholder="Opcional"
            className="w-full rounded-xl border border-abyss-900/10 bg-mist-50 px-3.5 py-2.5 text-sm outline-none focus:border-turquoise-500 focus:bg-white focus:ring-2 focus:ring-turquoise-500/20 disabled:opacity-60"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
            Precio para el acuario (₡) <span className="font-normal text-abyss-900/45">(solo si se consigna)</span>
          </label>
          <input
            type="number"
            min={0}
            step="1"
            value={precioAcuario}
            onChange={(e) => setPrecioAcuario(e.target.value)}
            placeholder="Lo que nos paga el acuario por unidad"
            className="w-full rounded-xl border border-abyss-900/10 bg-mist-50 px-3.5 py-2.5 text-sm outline-none focus:border-turquoise-500 focus:bg-white focus:ring-2 focus:ring-turquoise-500/20"
          />
        </div>

        <div className="rounded-xl border border-abyss-900/5 bg-mist-50/60 p-3.5">
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span>
              <span className="block text-sm font-medium text-abyss-900/80">
                Se puede retirar en acuarios de consignación
              </span>
              <span className="block text-xs text-abyss-900/45">
                En la tienda en línea el cliente podrá elegir retirarlo en un acuario que lo tenga. Sin esto solo se retira en el local.
              </span>
            </span>
            <Interruptor activo={retiroConsignacion} disabled={!!creado} onClick={() => setRetiroConsignacion((v) => !v)} />
          </label>
        </div>

        <div className="rounded-xl border border-abyss-900/5 bg-mist-50/60 p-3.5">
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span>
              <span className="block text-sm font-medium text-abyss-900/80">Promoción al por mayor</span>
              <span className="block text-xs text-abyss-900/45">
                Regala unidades cuando se vende al por mayor en cantidad. Opcional.
              </span>
            </span>
            <Interruptor activo={conPromo} disabled={!!creado} onClick={() => setConPromo((v) => !v)} />
          </label>
          {conPromo && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-abyss-900/70">
              Por cada
              <input
                type="number"
                min={1}
                max={1000}
                disabled={!!creado}
                value={promoLleve}
                onChange={(e) => setPromoLleve(e.target.value)}
                className="w-20 rounded-lg border border-abyss-900/10 bg-white px-2 py-1.5 text-center"
              />
              que lleve, regalan
              <input
                type="number"
                min={1}
                max={1000}
                disabled={!!creado}
                value={promoRegalo}
                onChange={(e) => setPromoRegalo(e.target.value)}
                className="w-20 rounded-lg border border-abyss-900/10 bg-white px-2 py-1.5 text-center"
              />
            </div>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
            Secciones del sitio <span className="font-normal text-abyss-900/45">(se administran en Configuración → Página)</span>
          </label>
          <SeccionesInput
            opciones={opcionesCategoria ?? []}
            ids={[...(categoriaId ? [categoriaId] : []), ...extrasIds]}
            disabled={!!creado || !opcionesCategoria}
            onChange={(ids) => {
              setCategoriaId(ids[0] ?? "");
              setExtrasIds(ids.slice(1));
            }}
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
            Marca <span className="font-normal text-abyss-900/45">(opcional; se administran en Configuración → Página)</span>
          </label>
          <div className="relative">
            <select
              disabled={!!creado}
              value={marcaId}
              onChange={(e) => setMarcaId(e.target.value)}
              className="w-full appearance-none rounded-xl border border-abyss-900/10 bg-mist-50 px-3.5 py-2.5 pr-9 text-sm text-abyss-900 outline-none focus:border-turquoise-500 focus:bg-white focus:ring-2 focus:ring-turquoise-500/20 disabled:opacity-60"
            >
              <option value="">Sin marca</option>
              {marcas.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nombre}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/35" />
          </div>
        </div>

        {!editando && (
        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
            Foto
          </label>
          <div
            className="flex items-center gap-4"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              elegirFoto(e.dataTransfer.files?.[0]);
            }}
          >
            <button
              type="button"
              onClick={() => inputFotoRef.current?.click()}
              className="group relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-mist-50 ring-1 ring-abyss-900/5"
            >
              {fotoPreview ? (
                <img
                  src={fotoPreview}
                  alt="Vista previa"
                  className="h-full w-full object-cover"
                />
              ) : (
                <Camera className="h-6 w-6 text-abyss-900/25" />
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-abyss-950/0 text-white opacity-0 transition-all group-hover:bg-abyss-950/50 group-hover:opacity-100">
                <Camera className="h-5 w-5" />
              </span>
            </button>
            <input
              ref={inputFotoRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={(e) => elegirFoto(e.target.files?.[0])}
            />
            <div className="text-xs text-abyss-900/50">
              <p>
                <strong className="font-semibold text-abyss-900/65">Pegá la foto</strong> con
                Ctrl+V (⌘+V en Mac), arrastrala acá o hacé click para elegirla.
              </p>
              <p className="mt-0.5">Sirve copiarla directo desde WhatsApp.</p>
              {foto && (
                <button
                  type="button"
                  onClick={() => setFoto(null)}
                  className="mt-1 font-semibold text-ocean-700 hover:underline"
                >
                  Quitar foto
                </button>
              )}
            </div>
          </div>
        </div>
        )}

        {!editando && (
          <p className="rounded-lg bg-mist-50 px-3.5 py-2.5 text-xs text-abyss-900/50">
            {creado
              ? "El ítem ya se creó — reintentá para guardar la foto."
              : "El ítem se crea con stock 0 — después de guardarlo, entrá a \"Ver detalle\" para ingresar el primer lote o stock."}
          </p>
        )}

        {error && (
          <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">
            {error}
          </p>
        )}

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={creado ? onSaved : onClose}
            className="flex-1 rounded-xl border border-abyss-900/10 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100"
          >
            {creado ? "Continuar sin foto" : "Cancelar"}
          </button>
          <button
            type="submit"
            disabled={loading}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 py-2.5 text-sm font-semibold text-white disabled:opacity-70"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {creado ? "Guardar foto" : editando ? "Guardar cambios" : "Agregar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
