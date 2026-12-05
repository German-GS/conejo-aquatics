import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { AcuarioPortalService } from './acuario-portal.service.js';
import { CrearSolicitudAcuarioDto, EnlaceLiquidacionDto } from './dto/acuario-portal.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../auth/guards/permissions.guard.js';
import { RequirePermissions } from '../auth/decorators/permissions.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Permiso } from '../common/enums/permiso.enum.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.interface.js';

// Lado interno: Conejo genera los enlaces y gestiona los pedidos de reposición de cada acuario.
@Controller('consignacion')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AcuarioPortalAdminController {
  constructor(private readonly portal: AcuarioPortalService) {}

  @Post('ubicaciones/:id/liquidacion-enlace')
  @RequirePermissions(Permiso.INVENTARIO_EDITAR)
  enlaceLiquidacion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EnlaceLiquidacionDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    return this.portal.crearEnlaceLiquidacion(id, dto.desde, dto.hasta, usuario.id);
  }

  @Post('ubicaciones/:id/portal-enlace')
  @RequirePermissions(Permiso.INVENTARIO_EDITAR)
  enlacePortal(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.portal.crearEnlacePortal(id, usuario.id);
  }

  // Productos que se pueden enviar hoy (existencia libre en el local principal).
  @Get('ubicaciones/:id/productos-pedido')
  @RequirePermissions(Permiso.INVENTARIO_VER)
  productosPedido(@Param('id', ParseUUIDPipe) id: string) {
    return this.portal.productosParaPedirAdmin(id);
  }

  // Conejo arma el pedido de reposición a mano y recibe el enlace de entrega para el acuario.
  @Post('ubicaciones/:id/solicitudes')
  @RequirePermissions(Permiso.INVENTARIO_EDITAR)
  crearSolicitud(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CrearSolicitudAcuarioDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    return this.portal.crearSolicitudAdmin(id, dto, usuario.id, usuario.nombre);
  }

  // Enlace de entrega de un pedido existente (el anterior deja de funcionar).
  @Post('solicitudes/:id/enlace')
  @RequirePermissions(Permiso.INVENTARIO_EDITAR)
  enlaceEntrega(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.portal.crearEnlaceEntrega(id, usuario.id);
  }

  @Get('ubicaciones/:id/solicitudes')
  @RequirePermissions(Permiso.INVENTARIO_VER)
  solicitudes(@Param('id', ParseUUIDPipe) id: string) {
    return this.portal.listarSolicitudes(id);
  }
}
