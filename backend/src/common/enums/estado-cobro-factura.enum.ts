export enum EstadoCobroFactura {
  POR_COBRAR = 'por_cobrar',
  COBRADA = 'cobrada',
  // Una factura anulada nunca se borra: se reversan sus asientos y se
  // devuelve la mercancía al inventario, y queda en el historial.
  ANULADA = 'anulada',
}
