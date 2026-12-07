import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { PedidosService } from './pedidos.service.js';
import { CrearPedidoWebDto } from './dto/crear-pedido-web.dto.js';

// Sin sesión a propósito: lo usa el sitio público (la tienda en línea).
@Controller('publico')
export class PedidosPublicoController {
  constructor(private readonly pedidos: PedidosService) {}

  @Get('puntos-retiro')
  puntosRetiro() {
    return this.pedidos.puntosRetiro();
  }

  // Existencias de todos los puntos en una sola llamada (para el catálogo).
  @Get('existencias')
  existencias() {
    return this.pedidos.existencias();
  }

  @Get('disponibilidad/:ubicacionId')
  disponibilidad(@Param('ubicacionId', ParseUUIDPipe) ubicacionId: string) {
    return this.pedidos.disponibilidad(ubicacionId);
  }

  // Límite contra abuso: pedidos falsos que aparten todo el stock.
  @Post('pedidos')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  crear(@Body() dto: CrearPedidoWebDto) {
    return this.pedidos.crearPedido(dto);
  }

  // El id es un UUID no adivinable: solo quien hizo el pedido lo conoce.
  @Get('pedidos/:id')
  detalle(@Param('id', ParseUUIDPipe) id: string) {
    return this.pedidos.detallePublico(id);
  }
}
