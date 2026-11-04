// Catálogo fijo de permisos del sistema. No es editable desde la app —
// para agregar un permiso nuevo se agrega acá y se asigna un valor por
// defecto por rol en permisos-por-defecto.ts.
export enum Permiso {
  INVENTARIO_VER = 'inventario.ver',
  INVENTARIO_CREAR = 'inventario.crear',
  INVENTARIO_EDITAR = 'inventario.editar',
  INVENTARIO_ELIMINAR = 'inventario.eliminar',

  CATALOGO_GESTIONAR = 'catalogo.gestionar',
  POS_VENDER = 'pos.vender',
  CLIENTES_GESTIONAR = 'clientes.gestionar',
  INFORMES_VER = 'informes.ver',
  FACTURACION_GESTIONAR = 'facturacion.gestionar',
  // Anular facturas ya emitidas (reversa venta, costo y cobros). Aparte de emitirlas.
  FACTURACION_ANULAR = 'facturacion.anular',
  CONTABILIDAD_VER = 'contabilidad.ver',
  // Registrar cobros (pagos de clientes) contra las facturas. Solo el
  // Administrador lo tiene de fábrica; se le puede dar a un vendedor o
  // cajero puntual desde Personal → Permisos.
  PAGOS_REGISTRAR = 'pagos.registrar',
  // Dar descuentos por encima del máximo que fija la política de la empresa, y
  // vender por debajo del costo. El Administrador siempre lo tiene.
  DESCUENTOS_LIBRES = 'facturacion.descuentos',

  // Nota: administrar cuentas/permisos de otros usuarios NO es un permiso
  // delegable — es exclusivo del rol Administrador (ver RequireRole en
  // UsuariosController), a propósito, para que nunca se pueda otorgar por
  // error ni por decisión de un administrador. Por eso no hay un
  // "usuarios.gestionar" en esta lista.
}
