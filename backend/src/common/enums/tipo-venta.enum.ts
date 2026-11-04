// Cómo se vendió: con la lista de precios de mayoreo (distribuidores) o la de
// detalle (público). Se fija al emitir la factura según el tipo del cliente y
// queda guardado en ella: si después el cliente cambia de tipo, las ventas ya
// hechas no se reclasifican.
export enum TipoVenta {
  DETALLE = 'detalle',
  MAYOREO = 'mayoreo',
}
