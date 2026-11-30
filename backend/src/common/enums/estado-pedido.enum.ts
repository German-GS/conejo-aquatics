// Ciclo de un pedido de la tienda en línea. Un pedido pendiente o listo aparta
// su mercancía en el punto de retiro; al entregarse se factura y el stock sale.
export enum EstadoPedido {
  PENDIENTE = 'pendiente',
  LISTO = 'listo',
  ENTREGADO = 'entregado',
  CANCELADO = 'cancelado',
}
