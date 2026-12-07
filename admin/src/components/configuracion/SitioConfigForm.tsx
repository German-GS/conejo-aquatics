import { useEffect, useState, type FormEvent } from "react";
import { Check, Eye, ImagePlus, Layers, Loader2, Megaphone, PanelTop, Phone, Trash2 } from "lucide-react";
import { api, API_URL, ApiError } from "@/lib/api";
import type { SitioConfig } from "@/lib/sitio";
import { inputClase } from "@/lib/estilos";

function Campo({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
        {label}
      </label>
      {children}
    </div>
  );
}

type ClaveImagen = "dulce" | "salada";
type CampoImagen = "aguaDulceImagenUrl" | "aguaSaladaImagenUrl";
const MAX_HERO = 8;

const SECCIONES_VISIBLES: { campo: keyof SitioConfig; label: string }[] = [
  { campo: "mostrarAvisos", label: "Barra de avisos (arriba de todo)" },
  { campo: "mostrarCategorias", label: "Categorías" },
  { campo: "mostrarDestacados", label: "Productos destacados" },
  { campo: "mostrarAguaDulce", label: "Sección Agua dulce" },
  { campo: "mostrarAguaSalada", label: "Sección Agua salada" },
  { campo: "mostrarBeneficios", label: "Beneficios (cuarentena, factura, etc.)" },
  { campo: "mostrarMayoreo", label: "Banner de mayoreo" },
];

// Subida inmediata de una foto (no espera al botón «Guardar»). Sin foto propia la tienda usa la de por defecto.
function FotoCampo({
  label,
  clave,
  campo,
  form,
  onCambio,
  onError,
}: {
  label: string;
  clave: ClaveImagen;
  campo: CampoImagen;
  form: SitioConfig;
  onCambio: (url: string | null) => void;
  onError: (msg: string) => void;
}) {
  const [ocupado, setOcupado] = useState(false);
  const url = form[campo];

  async function subir(archivo: File | undefined) {
    if (!archivo) return;
    setOcupado(true);
    try {
      const r = await api.upload<SitioConfig>(`/configuracion/sitio/imagen/${clave}`, archivo);
      onCambio(r[campo]);
    } catch (err) {
      onError(err instanceof ApiError ? err.message : "No se pudo subir la foto.");
    } finally {
      setOcupado(false);
    }
  }

  async function quitar() {
    setOcupado(true);
    try {
      await api.delete(`/configuracion/sitio/imagen/${clave}`);
      onCambio(null);
    } catch (err) {
      onError(err instanceof ApiError ? err.message : "No se pudo quitar la foto.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Campo label={label}>
      <div className="flex items-center gap-3">
        <div className="flex h-20 w-32 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-mist-100 text-xs text-abyss-900/40">
          {url ? (
            <img src={`${API_URL}${url}`} alt="" className="h-full w-full object-cover" />
          ) : (
            "Foto por defecto"
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-abyss-900/10 px-3.5 py-2 text-sm font-medium text-abyss-900 hover:bg-mist-100">
            {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
            {url ? "Cambiar foto" : "Subir foto"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={ocupado}
              className="hidden"
              onChange={(e) => {
                void subir(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {url && (
            <button
              type="button"
              disabled={ocupado}
              onClick={() => void quitar()}
              className="flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium text-abyss-900/60 hover:bg-mist-100"
            >
              <Trash2 className="h-4 w-4" />
              Volver a la de por defecto
            </button>
          )}
        </div>
      </div>
      <p className="mt-1.5 text-xs text-abyss-900/45">JPG, PNG o WEBP, máximo 8 MB. Mejor horizontal y de buena calidad.</p>
    </Campo>
  );
}

// Carrusel del banner: varias fotos (hasta 8) que rotan solas en la portada. Se suben y quitan al instante.
function CarruselHero({
  fotos,
  onCambio,
  onError,
}: {
  fotos: string[];
  onCambio: (fotos: string[]) => void;
  onError: (msg: string) => void;
}) {
  const [ocupado, setOcupado] = useState(false);

  async function subir(archivos: FileList | null) {
    if (!archivos?.length) return;
    setOcupado(true);
    try {
      let actuales = fotos;
      for (const archivo of Array.from(archivos).slice(0, MAX_HERO - fotos.length)) {
        const r = await api.upload<SitioConfig>("/configuracion/sitio/hero", archivo);
        actuales = r.heroImagenes;
        onCambio(actuales);
      }
    } catch (err) {
      onError(err instanceof ApiError ? err.message : "No se pudo subir la foto.");
    } finally {
      setOcupado(false);
    }
  }

  async function quitar(ruta: string) {
    setOcupado(true);
    try {
      const r = await api.delete<SitioConfig>(`/configuracion/sitio/hero/${ruta.split("/").pop()}`);
      onCambio(r.heroImagenes);
    } catch (err) {
      onError(err instanceof ApiError ? err.message : "No se pudo quitar la foto.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Campo label={`Fotos del banner (carrusel) — ${fotos.length} de ${MAX_HERO}`}>
      <div className="flex flex-wrap gap-3">
        {fotos.map((ruta, i) => (
          <div key={ruta} className="group relative h-20 w-32 overflow-hidden rounded-xl bg-mist-100">
            <img src={`${API_URL}${ruta}`} alt="" className="h-full w-full object-cover" />
            <span className="absolute left-1.5 top-1.5 rounded-full bg-abyss-900/70 px-1.5 text-[10px] font-bold text-white">
              {i + 1}
            </span>
            <button
              type="button"
              disabled={ocupado}
              aria-label="Quitar foto"
              onClick={() => void quitar(ruta)}
              className="absolute right-1.5 top-1.5 rounded-full bg-white/90 p-1 text-abyss-900 opacity-0 transition group-hover:opacity-100 focus:opacity-100 disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
        {fotos.length < MAX_HERO && (
          <label className="flex h-20 w-32 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-abyss-900/20 text-xs font-medium text-abyss-900/60 hover:bg-mist-100">
            {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
            Agregar fotos
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              disabled={ocupado}
              className="hidden"
              onChange={(e) => {
                void subir(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        )}
      </div>
      <p className="mt-1.5 text-xs text-abyss-900/45">
        {fotos.length === 0
          ? "Sin fotos propias se muestra la foto de arrecife por defecto. "
          : fotos.length === 1
            ? "Con una sola foto no hay carrusel. "
            : "Rotan en el orden que ves aquí, cada 6 segundos. "}
        JPG, PNG o WEBP, máximo 8 MB cada una. Mejor horizontales y de buena calidad.
      </p>
    </Campo>
  );
}

export function SitioConfigForm() {
  const [form, setForm] = useState<SitioConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [guardado, setGuardado] = useState(false);

  useEffect(() => {
    api
      .get<SitioConfig>("/configuracion/sitio")
      .then(setForm)
      .catch((err) =>
        setError(err instanceof ApiError ? err.message : "No se pudo cargar la configuración."),
      );
  }, []);

  function actualizar<K extends keyof SitioConfig>(campo: K, valor: SitioConfig[K]) {
    setForm((f) => (f ? { ...f, [campo]: valor } : f));
    setGuardado(false);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setError(null);
    setGuardando(true);
    try {
      // Armado explícito a propósito: el GET trae más campos de la
      // entidad (ej. actualizadoEn) que el DTO del backend rechaza si se
      // los reenviamos tal cual (forbidNonWhitelisted).
      const actualizado = await api.patch<SitioConfig>("/configuracion/sitio", {
        heroInsignia: form.heroInsignia,
        heroTitulo: form.heroTitulo,
        heroTituloDestacado: form.heroTituloDestacado,
        heroSubtitulo: form.heroSubtitulo,
        heroCta1Label: form.heroCta1Label,
        heroCta2Label: form.heroCta2Label,
        bannerMayoreoTitulo: form.bannerMayoreoTitulo,
        bannerMayoreoSubtitulo: form.bannerMayoreoSubtitulo,
        bannerMayoreoCtaLabel: form.bannerMayoreoCtaLabel,
        footerDescripcion: form.footerDescripcion,
        direccion: form.direccion,
        telefono: form.telefono,
        email: form.email,
        instagramUrl: form.instagramUrl?.trim() || null,
        facebookUrl: form.facebookUrl?.trim() || null,
        avisos: form.avisos.map((a) => a.trim()).filter(Boolean),
        destacadosTitulo: form.destacadosTitulo,
        aguaDulceTitulo: form.aguaDulceTitulo,
        aguaDulceTexto: form.aguaDulceTexto,
        aguaSaladaTitulo: form.aguaSaladaTitulo,
        aguaSaladaTexto: form.aguaSaladaTexto,
        mostrarAvisos: form.mostrarAvisos,
        mostrarCategorias: form.mostrarCategorias,
        mostrarDestacados: form.mostrarDestacados,
        mostrarAguaDulce: form.mostrarAguaDulce,
        mostrarAguaSalada: form.mostrarAguaSalada,
        mostrarBeneficios: form.mostrarBeneficios,
        mostrarMayoreo: form.mostrarMayoreo,
        heroMostrarTexto: form.heroMostrarTexto,
        ocultarAgotados: form.ocultarAgotados,
      });
      setForm(actualizado);
      setGuardado(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo guardar la configuración.");
    } finally {
      setGuardando(false);
    }
  }

  if (!form) {
    return (
      <div>
        <h3 className="font-display text-base font-bold text-abyss-900">
          Contenido de la página
        </h3>
        <p className="mt-4 text-sm text-abyss-900/40">Cargando…</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="mb-4">
        <h3 className="font-display text-base font-bold text-abyss-900">
          Contenido de la página
        </h3>
        <p className="text-sm text-abyss-900/55">
          Los textos que ve cualquiera al entrar a la tienda en línea:
          portada, banner de mayoreo y datos de contacto del pie de página.
        </p>
      </div>

      {error && (
        <p className="mb-4 rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">
          {error}
        </p>
      )}

      <div className="space-y-8 rounded-2xl border border-abyss-900/5 bg-white p-5">
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-abyss-900">
            <PanelTop className="h-4 w-4 text-ocean-700" />
            Portada
          </div>

          <CarruselHero
            fotos={form.heroImagenes}
            onCambio={(f) => actualizar("heroImagenes", f)}
            onError={setError}
          />

          {form.heroImagenes.length > 0 && (
            <label className="flex cursor-pointer items-start gap-2.5 text-sm text-abyss-900/80">
              <input
                type="checkbox"
                checked={form.heroMostrarTexto}
                onChange={(e) => actualizar("heroMostrarTexto", e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-ocean-700"
              />
              <span>
                Mostrar el título y los botones encima de las fotos
                <span className="block text-xs text-abyss-900/45">
                  Apágalo si tus fotos ya traen su propio texto o diseño: así se ven completas, sin recortes ni texto encima.
                </span>
              </span>
            </label>
          )}

          <Campo label="Insignia (arriba del título)">
            <input
              value={form.heroInsignia}
              onChange={(e) => actualizar("heroInsignia", e.target.value)}
              className={inputClase}
            />
          </Campo>

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo label="Título">
              <input
                value={form.heroTitulo}
                onChange={(e) => actualizar("heroTitulo", e.target.value)}
                className={inputClase}
              />
            </Campo>
            <Campo label="Título destacado (color degradado)">
              <input
                value={form.heroTituloDestacado}
                onChange={(e) => actualizar("heroTituloDestacado", e.target.value)}
                className={inputClase}
              />
            </Campo>
          </div>

          <Campo label="Subtítulo">
            <textarea
              rows={3}
              value={form.heroSubtitulo}
              onChange={(e) => actualizar("heroSubtitulo", e.target.value)}
              className={inputClase}
            />
          </Campo>

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo label="Botón principal (va al catálogo)">
              <input
                value={form.heroCta1Label}
                onChange={(e) => actualizar("heroCta1Label", e.target.value)}
                className={inputClase}
              />
            </Campo>
            <Campo label="Botón secundario (va a mayoreo)">
              <input
                value={form.heroCta2Label}
                onChange={(e) => actualizar("heroCta2Label", e.target.value)}
                className={inputClase}
              />
            </Campo>
          </div>
        </section>

        <section className="space-y-4 border-t border-abyss-900/5 pt-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-abyss-900">
            <Eye className="h-4 w-4 text-ocean-700" />
            Qué secciones se muestran
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {SECCIONES_VISIBLES.map(({ campo, label }) => (
              <label key={campo} className="flex cursor-pointer items-center gap-2.5 text-sm text-abyss-900/80">
                <input
                  type="checkbox"
                  checked={form[campo] as boolean}
                  onChange={(e) => actualizar(campo, e.target.checked as never)}
                  className="h-4 w-4 accent-ocean-700"
                />
                {label}
              </label>
            ))}
          </div>
          <p className="text-xs text-abyss-900/45">
            Los productos destacados se escogen en la lista «Productos destacados» que está debajo de este formulario.
          </p>
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-mist-50 p-3.5 text-sm text-abyss-900/80">
            <input
              type="checkbox"
              checked={form.ocultarAgotados}
              onChange={(e) => actualizar("ocultarAgotados", e.target.checked as never)}
              className="mt-0.5 h-4 w-4 accent-ocean-700"
            />
            <span>
              <span className="font-semibold text-abyss-900">Ocultar los productos agotados de la tienda</span>
              <span className="mt-0.5 block text-xs text-abyss-900/55">
                Encendido: los productos sin existencias no aparecen en la página. Apagado: aparecen con la etiqueta roja «Fuera de stock» y sin botón de compra.
              </span>
            </span>
          </label>
          {form.ocultarAgotados && (
            <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-700">
              Atención: con esto encendido, un producto desaparece del sitio apenas su existencia llegue a 0 y vuelve solo al reponerlo. Recordá pulsar «Guardar».
            </p>
          )}
        </section>

        <section className="space-y-4 border-t border-abyss-900/5 pt-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-abyss-900">
            <Megaphone className="h-4 w-4 text-ocean-700" />
            Barra de avisos y destacados
          </div>
          <Campo label="Avisos de la barra superior (uno por línea, máximo 8)">
            <textarea
              rows={4}
              value={form.avisos.join("\n")}
              onChange={(e) => actualizar("avisos", e.target.value.split("\n").slice(0, 8))}
              className={inputClase}
            />
          </Campo>
          <Campo label="Título de la sección de destacados">
            <input
              value={form.destacadosTitulo}
              onChange={(e) => actualizar("destacadosTitulo", e.target.value)}
              className={inputClase}
            />
          </Campo>
        </section>

        <section className="space-y-4 border-t border-abyss-900/5 pt-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-abyss-900">
            <Layers className="h-4 w-4 text-ocean-700" />
            Sección Agua dulce
          </div>
          <FotoCampo label="Foto" clave="dulce" campo="aguaDulceImagenUrl" form={form} onCambio={(u) => actualizar("aguaDulceImagenUrl", u)} onError={setError} />
          <Campo label="Título">
            <input value={form.aguaDulceTitulo} onChange={(e) => actualizar("aguaDulceTitulo", e.target.value)} className={inputClase} />
          </Campo>
          <Campo label="Texto">
            <textarea rows={2} value={form.aguaDulceTexto} onChange={(e) => actualizar("aguaDulceTexto", e.target.value)} className={inputClase} />
          </Campo>
        </section>

        <section className="space-y-4 border-t border-abyss-900/5 pt-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-abyss-900">
            <Layers className="h-4 w-4 text-ocean-700" />
            Sección Agua salada
          </div>
          <FotoCampo label="Foto" clave="salada" campo="aguaSaladaImagenUrl" form={form} onCambio={(u) => actualizar("aguaSaladaImagenUrl", u)} onError={setError} />
          <Campo label="Título">
            <input value={form.aguaSaladaTitulo} onChange={(e) => actualizar("aguaSaladaTitulo", e.target.value)} className={inputClase} />
          </Campo>
          <Campo label="Texto">
            <textarea rows={2} value={form.aguaSaladaTexto} onChange={(e) => actualizar("aguaSaladaTexto", e.target.value)} className={inputClase} />
          </Campo>
        </section>

        <section className="space-y-4 border-t border-abyss-900/5 pt-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-abyss-900">
            <Megaphone className="h-4 w-4 text-ocean-700" />
            Banner de mayoreo
          </div>

          <Campo label="Título">
            <input
              value={form.bannerMayoreoTitulo}
              onChange={(e) => actualizar("bannerMayoreoTitulo", e.target.value)}
              className={inputClase}
            />
          </Campo>

          <Campo label="Subtítulo">
            <textarea
              rows={2}
              value={form.bannerMayoreoSubtitulo}
              onChange={(e) => actualizar("bannerMayoreoSubtitulo", e.target.value)}
              className={inputClase}
            />
          </Campo>

          <Campo label="Texto del botón">
            <input
              value={form.bannerMayoreoCtaLabel}
              onChange={(e) => actualizar("bannerMayoreoCtaLabel", e.target.value)}
              className={inputClase}
            />
          </Campo>
        </section>

        <section className="space-y-4 border-t border-abyss-900/5 pt-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-abyss-900">
            <Phone className="h-4 w-4 text-ocean-700" />
            Pie de página y contacto
          </div>

          <Campo label="Descripción de la tienda">
            <textarea
              rows={2}
              value={form.footerDescripcion}
              onChange={(e) => actualizar("footerDescripcion", e.target.value)}
              className={inputClase}
            />
          </Campo>

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo label="Dirección">
              <input
                value={form.direccion}
                onChange={(e) => actualizar("direccion", e.target.value)}
                className={inputClase}
              />
            </Campo>
            <Campo label="Teléfono">
              <input
                value={form.telefono}
                onChange={(e) => actualizar("telefono", e.target.value)}
                className={inputClase}
              />
            </Campo>
            <Campo label="Correo de contacto">
              <input
                type="email"
                value={form.email}
                onChange={(e) => actualizar("email", e.target.value)}
                className={inputClase}
              />
            </Campo>
            <Campo label="Instagram (enlace completo)">
              <input
                placeholder="https://instagram.com/tu_tienda"
                value={form.instagramUrl ?? ""}
                onChange={(e) => actualizar("instagramUrl", e.target.value)}
                className={inputClase}
              />
            </Campo>
            <Campo label="Facebook (enlace completo)">
              <input
                placeholder="https://facebook.com/tu_tienda"
                value={form.facebookUrl ?? ""}
                onChange={(e) => actualizar("facebookUrl", e.target.value)}
                className={inputClase}
              />
            </Campo>
          </div>
        </section>

        <div className="flex items-center gap-3 border-t border-abyss-900/5 pt-6">
          <button
            type="submit"
            disabled={guardando}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-turquoise-500/20 disabled:opacity-70"
          >
            {guardando && <Loader2 className="h-4 w-4 animate-spin" />}
            Guardar cambios
          </button>
          {guardado && !guardando && (
            <span className="flex items-center gap-1.5 text-sm font-medium text-seafoam-600">
              <Check className="h-4 w-4" />
              Guardado — ya se ve así en la tienda
            </span>
          )}
        </div>
      </div>
    </form>
  );
}
