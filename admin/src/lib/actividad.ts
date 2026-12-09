export type AreaActividad =
  | "catalogo"
  | "inventario"
  | "facturacion"
  | "clientes"
  | "usuarios"
  | "seguridad"
  | "sistema";

export const AREA_LABELS: Record<AreaActividad, string> = {
  catalogo: "Catálogo",
  inventario: "Inventario",
  facturacion: "Facturación",
  clientes: "Clientes",
  usuarios: "Usuarios",
  seguridad: "Seguridad",
  sistema: "Sistema",
};

export type CambioCampo = { campo: string; antes: string | null; despues: string | null };

export type RegistroActividad = {
  id: string;
  usuarioNombre: string;
  area: AreaActividad;
  accion: string;
  entidadTipo: string;
  entidadId: string | null;
  entidadNombre: string | null;
  descripcion: string;
  cambios: CambioCampo[] | null;
  ip: string | null;
  creadoEn: string;
};

export type PaginaActividad = { registros: RegistroActividad[]; hayMas: boolean };

export const ACCION_LABELS: Record<string, string> = {
  item_crear: "Producto creado",
  item_editar: "Producto editado",
  item_eliminar: "Producto eliminado",
  item_imagen: "Foto",
  stock_ingreso: "Ingreso de stock",
  stock_ajuste: "Ajuste de stock",
  stock_traslado: "Traslado entre ubicaciones",
  ubicacion_crear: "Ubicación creada",
  ubicacion_editar: "Ubicación modificada",
  lote_ingreso: "Lote ingresado",
  lote_disponible: "Lote disponible",
  mortalidad: "Mortalidad",
  importacion: "Importación",
  categoria_crear: "Sección creada",
  categoria_editar: "Sección editada",
  categoria_eliminar: "Sección eliminada",
  marca_crear: "Marca creada",
  marca_editar: "Marca editada",
  marca_eliminar: "Marca eliminada",
  factura_crear: "Factura emitida",
  factura_anular: "Factura anulada",
  pago_registrar: "Pago registrado",
  pago_anular: "Pago anulado",
  pago_comprobante: "Comprobante de pago",
  nota_credito_crear: "Nota de crédito emitida",
  perfil_permiso: "Permiso de un perfil",
  politica_descuento: "Política de descuentos",
  cliente_crear: "Cliente creado",
  cliente_editar: "Cliente editado",
  usuario_crear: "Cuenta creada",
  usuario_editar: "Cuenta editada",
  usuario_eliminar: "Cuenta eliminada",
  usuario_password: "Contraseña restablecida",
  usuario_password_propia: "Cambió su contraseña",
  usuario_permiso: "Permiso",
  login_ok: "Inicio de sesión",
  login_fallido: "Inicio de sesión fallido",
  intento_bloqueado: "Intento bloqueado",
  acceso_denegado: "Acceso denegado",
  sesiones_cerradas: "Sesiones cerradas",
  asiento_manual: "Asiento de ajuste",
  asiento_reversado: "Asiento reversado",
  exportacion: "Exportación",
};

// Tono visual por tipo de acción: eliminar en rojo, crear/ingresar en verde, etc.
export function tonoAccion(accion: string): "rojo" | "verde" | "ambar" | "azul" {
  if (
    accion.endsWith("eliminar") ||
    accion.endsWith("anular") ||
    accion === "mortalidad" ||
    accion === "login_fallido" ||
    accion === "sesiones_cerradas" ||
    accion === "asiento_reversado" ||
    accion === "intento_bloqueado"
  ) {
    return "rojo";
  }
  if (accion === "nota_credito_crear") return "ambar";
  if (
    accion.endsWith("crear") ||
    accion.endsWith("ingreso") ||
    accion === "importacion" ||
    accion === "pago_registrar"
  ) {
    return "verde";
  }
  if (
    accion === "stock_ajuste" ||
    accion === "acceso_denegado" ||
    accion.startsWith("usuario_password") ||
    accion === "usuario_permiso" ||
    accion === "perfil_permiso"
  ) {
    return "ambar";
  }
  return "azul";
}

// Filtros rápidos por tipo de acción (cada uno agrupa varias acciones).
export const GRUPOS_ACCION: { clave: string; label: string; acciones: string[] }[] = [
  { clave: "", label: "Todas las acciones", acciones: [] },
  { clave: "fotos", label: "Fotos", acciones: ["item_imagen"] },
  { clave: "ediciones", label: "Ediciones (precios, datos)", acciones: ["item_editar", "categoria_editar"] },
  { clave: "altas", label: "Altas (productos y secciones)", acciones: ["item_crear", "categoria_crear", "importacion"] },
  { clave: "stock", label: "Stock y lotes", acciones: ["stock_ingreso", "stock_ajuste", "lote_ingreso", "lote_disponible", "mortalidad"] },
  { clave: "bajas", label: "Eliminaciones de productos", acciones: ["item_eliminar", "categoria_eliminar"] },
  { clave: "facturas", label: "Facturas emitidas y anuladas", acciones: ["factura_crear", "factura_anular", "nota_credito_crear", "politica_descuento"] },
  { clave: "pagos", label: "Pagos (cobros)", acciones: ["pago_registrar", "pago_anular", "pago_comprobante"] },
  { clave: "clientes", label: "Clientes", acciones: ["cliente_crear", "cliente_editar"] },
  { clave: "cuentas", label: "Cuentas de usuarios", acciones: ["usuario_crear", "usuario_editar", "usuario_eliminar"] },
  { clave: "seguridad", label: "Seguridad (intentos fallidos y bloqueos)", acciones: ["login_fallido", "intento_bloqueado", "acceso_denegado"] },
  { clave: "sistema", label: "Administración del sistema", acciones: ["sesiones_cerradas", "asiento_manual", "asiento_reversado", "exportacion"] },
  { clave: "claves", label: "Contraseñas y permisos", acciones: ["usuario_password", "usuario_password_propia", "usuario_permiso", "perfil_permiso"] },
];
