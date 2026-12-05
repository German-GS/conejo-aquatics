import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { PedidosService } from './pedidos.service.js';
import { EntregarPedidoDto } from './dto/entregar-pedido.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../auth/guards/permissions.guard.js';
import { RequirePermissions } from '../auth/decorators/permissions.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Permiso } from '../common/enums/permiso.enum.js';
import { EstadoPedido } from '../common/enums/estado-pedido.enum.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.interface.js';

@Controller('pedidos')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PedidosController {
  constructor(private readonly pedidos: PedidosService) {}

  @Get()
  @RequirePermissions(Permiso.FACTURACION_GESTIONAR)
  listar(@Query('estado') estado?: string) {
    const valido = Object.values(EstadoPedido).includes(estado as EstadoPedido);
    return this.pedidos.listar(valido ? (estado as EstadoPedido) : undefined);
  }

  @Patch(':id/listo')
  @RequirePermissions(Permiso.FACTURACION_GESTIONAR)
  marcarListo(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.pedidos.marcarListo(id, usuario);
  }

  @Post(':id/cancelar')
  @RequirePermissions(Permiso.FACTURACION_GESTIONAR)
  cancelar(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.pedidos.cancelar(id, usuario);
  }

  @Post(':id/entregar')
  @RequirePermissions(Permiso.FACTURACION_GESTIONAR)
  entregar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EntregarPedidoDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    return this.pedidos.entregar(id, dto, usuario);
  }
}
