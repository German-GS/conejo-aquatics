export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

export type NodoCategoria = {
  id: string;
  nombre: string;
  slug: string;
  orden: number;
  hijos: NodoCategoria[];
};

export type ProductoPublico = {
  id: string;
  nombre: string;
  // Texto comercial del producto (opcional). El código interno NO se publica.
  descripcion?: string | null;
  tipo: "animal_vivo" | "producto_general";
  precioDetalle: string;
  precioMayoreo: string;
  stock: number;
  imagenUrl: string | null;
  destacado: boolean;
  // Además del local, se puede retirar en los acuarios de consignación que lo tengan.
  retiroConsignacion?: boolean;
  // false = no se vende al por mayor.
  ventaMayoreo?: boolean;
  categoria: { id: string; nombre: string; slug: string } | null;
  // Otras secciones donde también aparece (además de la principal).
  categoriasExtra?: { id: string }[];
  marca?: { id: string; nombre: string; slug: string } | null;
};

// Lo mínimo que necesita la tienda por producto: enviar menos datos al navegador hace la página más liviana.
export type ProductoTienda = Pick<
  ProductoPublico,
  "id" | "nombre" | "descripcion" | "tipo" | "precioDetalle" | "imagenUrl" | "retiroConsignacion" | "marca"
>;

export type SitioConfig = {
  heroInsignia: string;
  heroTitulo: string;
  heroTituloDestacado: string;
  heroSubtitulo: string;
  heroCta1Label: string;
  heroCta2Label: string;
  bannerMayoreoTitulo: string;
  bannerMayoreoSubtitulo: string;
  bannerMayoreoCtaLabel: string;
  footerDescripcion: string;
  direccion: string;
  telefono: string;
  email: string;
  instagramUrl: string | null;
  facebookUrl: string | null;
  heroImagenes: string[];
  avisos: string[];
  destacadosTitulo: string;
  aguaDulceTitulo: string;
  aguaDulceTexto: string;
  aguaDulceImagenUrl: string | null;
  aguaSaladaTitulo: string;
  aguaSaladaTexto: string;
  aguaSaladaImagenUrl: string | null;
  mostrarAvisos: boolean;
  mostrarCategorias: boolean;
  mostrarDestacados: boolean;
  mostrarAguaDulce: boolean;
  mostrarAguaSalada: boolean;
  mostrarBeneficios: boolean;
  mostrarMayoreo: boolean;
  heroMostrarTexto: boolean;
  ocultarAgotados: boolean;
};

// Los datos públicos (catálogo, categorías, configuración) cambian poco: el servidor del sitio los guarda
// `segundos` y los comparte entre visitantes en vez de pedirlos al backend en cada visita.
// Lo que debe ser siempre fresco (existencias, pedidos) pasa 0 y no se guarda.
const SEGUNDOS_CACHE = 60;
async function obtener<T>(path: string, segundos = SEGUNDOS_CACHE): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, segundos > 0 ? { next: { revalidate: segundos } } : { cache: "no-store" });
  if (!res.ok) throw new Error(`Error ${res.status} pidiendo ${path}`);
  return res.json() as Promise<T>;
}

// Mismos valores por defecto que trae la fila `sitio_config` recién
// creada en el backend — se usan acá solo si la API no responde, para
// que la home nunca se quede sin texto.
export const SITIO_CONFIG_DEFECTO: SitioConfig = {
  heroInsignia: "🐠 Nuevos ingresos cada semana",
  heroTitulo: "Todo para tu acuario,",
  heroTituloDestacado: "directo del experto",
  heroSubtitulo:
    "Peces, plantas, alimento y equipo con trazabilidad por lote y cuarentena verificada. Venta al detalle en tienda y al por mayor para otros negocios, con factura electrónica en cada compra.",
  heroCta1Label: "Ver catálogo",
  heroCta2Label: "Comprar al por mayor",
  bannerMayoreoTitulo: "¿Tenés un pet shop o negocio propio?",
  bannerMayoreoSubtitulo:
    "Creá una cuenta mayorista y accedé a precios especiales en todo el catálogo, con factura electrónica en cada pedido.",
  bannerMayoreoCtaLabel: "Solicitar cuenta mayorista",
  footerDescripcion:
    "Peces, plantas y equipo para tu acuario. Venta al detalle y al por mayor, con trazabilidad y factura electrónica.",
  direccion: "San José, Costa Rica",
  telefono: "+506 0000-0000",
  email: "hola@conejoaquatics.cr",
  instagramUrl: null,
  facebookUrl: null,
  heroImagenes: [],
  avisos: ["Cuarentena garantizada", "Retiro en tienda", "Envíos en el GAM", "Mayoreo con factura"],
  destacadosTitulo: "Destacados de esta semana",
  aguaDulceTitulo: "Jardines acuáticos llenos de vida",
  aguaDulceTexto:
    "Peces tropicales, plantas, sustratos y todo para un acuario plantado estable, con trazabilidad por lote.",
  aguaDulceImagenUrl: null,
  aguaSaladaTitulo: "Arrecifes que se sienten vivos",
  aguaSaladaTexto:
    "Peces marinos, corales e invertebrados con cuarentena verificada, y el equipo para mantenerlos.",
  aguaSaladaImagenUrl: null,
  mostrarAvisos: true,
  mostrarCategorias: true,
  mostrarDestacados: true,
  mostrarAguaDulce: true,
  mostrarAguaSalada: true,
  mostrarBeneficios: true,
  mostrarMayoreo: true,
  heroMostrarTexto: true,
  ocultarAgotados: false,
};

// Punto donde el cliente recoge su pedido: el local o un acuario en consignación.
export type PuntoRetiro = {
  id: string;
  nombre: string;
  tipo: "propia" | "consignataria";
  direccion: string | null;
  esPrincipal?: boolean;
};

// Cuánto se puede pedir de un producto en un punto (lo que hay menos lo ya apartado).
export type Disponibilidad = { itemId: string; disponible: number };

// Cuánto hay de un producto en un punto (ya sin lo apartado). El local trae todo; los acuarios solo lo retirable allí.
export type Existencia = { itemId: string; ubicacionId: string; disponible: number };

export type PedidoCreado = {
  id: string;
  numero: number;
  total: string;
  // Un pedido por punto de retiro (el primero es el principal).
  pedidos?: { id: string; numero: number; total: string; ubicacion: string }[];
};

export type EtapaPedidoPublica =
  | "recibido"
  | "preparacion"
  | "listo_envio"
  | "en_camino"
  | "enviado"
  | "confirmado"
  | "cancelado";

export type PedidoPublico = {
  id: string;
  numero: number;
  estado: "pendiente" | "listo" | "entregado" | "cancelado";
  etapa: EtapaPedidoPublica | null;
  total: string;
  creadoEn: string;
  ubicacion: { nombre: string; direccion: string | null };
  lineas: { nombre: string; cantidad: number; precioUnitario: string; subtotal: string }[];
};

export type DatosPedido = {
  ubicacionId: string;
  nombre: string;
  telefono: string;
  email?: string;
  nota?: string;
  lineas: { itemId: string; cantidad: number; ubicacionId?: string }[];
};

// Mensaje claro cuando el API rechaza algo (por ejemplo, falta stock).
export class ErrorApi extends Error {}

async function enviar<T>(metodo: "POST", path: string, cuerpo: unknown): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method: metodo,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(cuerpo),
    cache: "no-store",
  });
  const datos = (await res.json().catch(() => null)) as { message?: string | string[] } | null;
  if (!res.ok) {
    const msg = Array.isArray(datos?.message) ? datos.message.join(" ") : datos?.message;
    throw new ErrorApi(msg ?? "No pudimos completar el pedido. Intentá de nuevo.");
  }
  return datos as T;
}

export const publico = {
  categorias: () => obtener<NodoCategoria[]>("/publico/categorias"),
  productos: (categoriaId?: string) =>
    obtener<ProductoPublico[]>(
      `/publico/productos${categoriaId ? `?categoriaId=${categoriaId}` : ""}`,
    ),
  producto: (id: string) => obtener<ProductoPublico>(`/publico/productos/${id}`),
  marcas: () => obtener<{ id: string; nombre: string; slug: string }[]>("/publico/marcas"),
  destacados: () => obtener<ProductoPublico[]>("/publico/destacados"),
  sitioConfig: () => obtener<SitioConfig>("/publico/sitio-config"),
  puntosRetiro: () => obtener<PuntoRetiro[]>("/publico/puntos-retiro"),
  existencias: () => obtener<Existencia[]>("/publico/existencias", 0),
  disponibilidad: (ubicacionId: string) =>
    obtener<Disponibilidad[]>(`/publico/disponibilidad/${ubicacionId}`, 0),
  crearPedido: (datos: DatosPedido) =>
    enviar<PedidoCreado>("POST", "/publico/pedidos", datos),
  pedido: (id: string) => obtener<PedidoPublico>(`/publico/pedidos/${id}`, 0),
};

// Dirección propia de cada producto: /producto/nombre-del-producto-<id>. El id va al final; el nombre es solo para Google y las personas.
export function slugProducto(nombre: string): string {
  return nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 80);
}
export function rutaProducto(p: { id: string; nombre: string }): string {
  return `/producto/${slugProducto(p.nombre)}-${p.id}`;
}

export function urlImagen(ruta: string | null): string | null {
  return ruta ? `${API_URL}${ruta}` : null;
}
