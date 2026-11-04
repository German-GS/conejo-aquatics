import { useEffect, useRef } from "react";

const TIPOS_PERMITIDOS = /^image\/(jpeg|png|webp|gif)$/;
const LADO_MAXIMO = 1600; // px: de sobra para el catálogo y mucho más liviano
const PESO_SIN_COMPRIMIR = 1.5 * 1024 * 1024;

/**
 * Deja la imagen lista para subir: si es muy grande (foto de celular,
 * captura de pantalla retina) la reduce a un máximo de 1600 px y la guarda
 * como JPG; si ya es liviana y de un tipo aceptado, la deja tal cual. Así
 * una foto de 8 MB que se pega desde WhatsApp ya no choca con el límite de
 * 5 MB. Los GIF no se tocan (se perdería la animación).
 */
export async function prepararImagen(archivo: File): Promise<File> {
  if (!archivo.type.startsWith("image/")) throw new Error("Eso no es una imagen.");
  if (archivo.type === "image/gif") return archivo;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(archivo);
  } catch {
    if (TIPOS_PERMITIDOS.test(archivo.type)) return archivo;
    throw new Error("No se pudo leer esa imagen. Probá con JPG, PNG o WEBP.");
  }

  try {
    const escala = Math.min(1, LADO_MAXIMO / Math.max(bitmap.width, bitmap.height));
    if (escala === 1 && archivo.size <= PESO_SIN_COMPRIMIR && TIPOS_PERMITIDOS.test(archivo.type)) {
      return archivo;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * escala);
    canvas.height = Math.round(bitmap.height * escala);
    const ctx = canvas.getContext("2d");
    if (!ctx) return archivo;
    // Fondo blanco: un PNG con transparencia se vería negro al pasar a JPG.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
    if (!blob) return archivo;
    return new File([blob], `foto-${Date.now()}.jpg`, { type: "image/jpeg" });
  } finally {
    bitmap.close();
  }
}

// ---- Pegar con Ctrl/⌘+V --------------------------------------------------
// Hay un solo oyente de "paste" para toda la app, y la imagen pegada la
// recibe únicamente el componente activo más reciente: si hay un panel y
// un formulario abiertos a la vez, la foto no se sube dos veces.

type Manejador = { activo: () => boolean; onImagen: (archivo: File) => void };
const pila: Manejador[] = [];

function alPegar(e: ClipboardEvent) {
  const destino = [...pila].reverse().find((m) => m.activo());
  if (!destino) return;
  const archivo = Array.from(e.clipboardData?.items ?? [])
    .find((it) => it.kind === "file" && it.type.startsWith("image/"))
    ?.getAsFile();
  if (!archivo) return;

  // Si el cursor está en un campo de texto y lo copiado también trae texto,
  // se deja pegar el texto normalmente.
  const el = document.activeElement;
  const enCampoTexto = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
  if (enCampoTexto && e.clipboardData?.types.includes("text/plain")) return;

  e.preventDefault();
  destino.onImagen(archivo);
}

export function usePegarImagen(onImagen: (archivo: File) => void, activo = true) {
  const ref = useRef<Manejador>({ onImagen, activo: () => activo });
  useEffect(() => {
    ref.current.onImagen = onImagen;
    ref.current.activo = () => activo;
  });

  useEffect(() => {
    const manejador = ref.current;
    pila.push(manejador);
    if (pila.length === 1) document.addEventListener("paste", alPegar);
    return () => {
      pila.splice(pila.indexOf(manejador), 1);
      if (pila.length === 0) document.removeEventListener("paste", alPegar);
    };
  }, []);
}

/** Botón "Pegar": lee el portapapeles directamente (útil en celular, donde no hay Ctrl+V). */
export const puedeLeerPortapapeles =
  typeof navigator !== "undefined" && typeof navigator.clipboard?.read === "function";

export async function leerImagenDelPortapapeles(): Promise<File | null> {
  const items = await navigator.clipboard.read();
  for (const item of items) {
    const tipo = item.types.find((t) => t.startsWith("image/"));
    if (tipo) {
      const blob = await item.getType(tipo);
      return new File([blob], `pegada.${tipo.split("/")[1]}`, { type: tipo });
    }
  }
  return null;
}
