// Espejo del enum Permiso del backend (src/common/enums/permiso.enum.ts).
// Se duplica acá a propósito: el admin es un proyecto/repo aparte del
// backend, sin paquete compartido — igual que el resto del sistema.
//
// Nota: no existe un permiso "usuarios.gestionar" acá. Administrar
// cuentas (crear, editar, borrar, tocar permisos de otros) es exclusivo
// del rol Administrador — no es algo que se pueda delegar a un
// bodeguero o vendedor otorgándoles un permiso. Ver RequireRole en el
// backend.
export const PERMISOS = [
  "inventario.ver",
  "inventario.crear",
  "inventario.editar",
  "inventario.eliminar",
  "catalogo.gestionar",
  "pos.vender",
  "clientes.gestionar",
  "informes.ver",
  "facturacion.gestionar",
  "facturacion.anular",
  "contabilidad.ver",
  "pagos.registrar",
  "facturacion.descuentos",
] as const;

export type Permiso = (typeof PERMISOS)[number];

export const PERMISO_LABELS: Record<Permiso, string> = {
  "inventario.ver": "Ver inventario",
  "inventario.crear": "Agregar al inventario",
  "inventario.editar": "Editar inventario",
  "inventario.eliminar": "Eliminar del inventario",
  "catalogo.gestionar": "Gestionar catálogo",
  "pos.vender": "Vender en el punto de venta",
  "clientes.gestionar": "Gestionar clientes",
  "informes.ver": "Ver informes",
  "facturacion.gestionar": "Gestionar facturación",
  "facturacion.anular": "Anular facturas",
  "contabilidad.ver": "Ver contabilidad",
  "pagos.registrar": "Registrar pagos (cobros)",
  "facturacion.descuentos": "Dar descuentos sin límite y vender bajo el costo",
};

// Qué puede hacer quien tenga cada permiso (para la pantalla de perfiles).
export const PERMISO_FUNCIONES: Record<Permiso, string[]> = {
  "inventario.ver": [
    "Ver el inventario, los lotes en cuarentena y el historial de movimientos de cada producto",
  ],
  "inventario.crear": [
    "Agregar productos nuevos",
    "Ingresar stock y lotes",
    "Importar productos desde Excel",
  ],
  "inventario.editar": [
    "Editar productos y subir sus fotos",
    "Ajustar el stock (conteos, mermas)",
    "Pasar lotes a disponibles y registrar mortalidad",
  ],
  "inventario.eliminar": ["Eliminar productos del inventario"],
  "catalogo.gestionar": [
    "Administrar categorías y productos destacados",
    "Editar las secciones de la tienda en línea",
  ],
  "pos.vender": ["Vender en el punto de venta"],
  "clientes.gestionar": [
    "Ver, crear y editar clientes",
    "Activar o desactivar clientes y aprobar su paso a mayorista",
  ],
  "informes.ver": [
    "Ver los informes de ventas, cobros y cuentas por cobrar",
    "Ver las ventas históricas",
  ],
  "facturacion.gestionar": [
    "Emitir facturas (con descuento hasta el máximo de la política)",
    "Ver, imprimir y descargar facturas",
    "Importar ventas históricas",
  ],
  "facturacion.anular": [
    "Anular facturas emitidas (se reversan la venta, el costo y los cobros, y la mercancía vuelve al inventario)",
  ],
  "pagos.registrar": [
    "Registrar y anular cobros de facturas",
    "Emitir notas de crédito (devoluciones) y devolver dinero al cliente",
  ],
  "facturacion.descuentos": [
    "Dar descuentos por encima del máximo permitido",
    "Vender por debajo del costo",
  ],
  "contabilidad.ver": ["Ver el libro mayor, los asientos y los estados contables"],
};

export const PERMISO_GRUPOS: { titulo: string; permisos: Permiso[] }[] = [
  {
    titulo: "Inventario",
    permisos: [
      "inventario.ver",
      "inventario.crear",
      "inventario.editar",
      "inventario.eliminar",
    ],
  },
  {
    titulo: "Ventas y clientes",
    permisos: ["pos.vender", "clientes.gestionar", "catalogo.gestionar"],
  },
  {
    titulo: "Facturación y cobros",
    permisos: ["facturacion.gestionar", "facturacion.anular", "facturacion.descuentos", "pagos.registrar"],
  },
  {
    titulo: "Informes y contabilidad",
    permisos: ["informes.ver", "contabilidad.ver"],
  },
];

// Funciones que NO se delegan: son siempre del Administrador.
export const FUNCIONES_SOLO_ADMIN = [
  "Crear y editar personal, cambiar roles y dar permisos a personas",
  "Ver la bitácora de Actividad",
  "Usar la consola de Sistema y las correcciones contables",
  "Fijar el descuento máximo de la política de facturación",
  "Cambiar la configuración del sitio",
];

export const ROLES = ["administrador", "bodeguero", "vendedor"] as const;
export type RolUsuario = (typeof ROLES)[number];

export const ROL_LABELS: Record<RolUsuario, string> = {
  administrador: "Administrador",
  bodeguero: "Bodeguero",
  vendedor: "Vendedor",
};
