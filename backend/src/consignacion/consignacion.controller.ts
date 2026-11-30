import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ConsignacionService } from './consignacion.service.js';
import { RegistrarVentaConsignacionDto } from './dto/registrar-venta-consignacion.dto.js';
import { MontoAcuarioDto } from './dto/monto-acuario.dto.js';
import { ConteoAcuarioDto } from './dto/conteo-acuario.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../auth/guards/permissions.guard.js';
import { RequirePermissions } from '../auth/decorators/permissions.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Permiso } from '../common/enums/permiso.enum.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.interface.js';

@Controller('consignacion')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ConsignacionController {
  constructor(private readonly consignacion: ConsignacionService) {}

  @Get('resumen')
  @RequirePermissions(Permiso.INVENTARIO_VER)
  resumen() {
    return this.consignacion.resumen();
  }

  @Get('ventas')
  @RequirePermissions(Permiso.INVENTARIO_VER)
  ventas(@Query('ubicacionId') ubicacionId?: string) {
    return this.consignacion.listarVentas(ubicacionId || undefined);
  }

  @Post('ventas')
  @RequirePermissions(Permiso.INVENTARIO_EDITAR)
  registrar(@Body() dto: RegistrarVentaConsignacionDto, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.consignacion.registrarVenta(dto, usuario.id);
  }

  @Post('ventas/:id/anular')
  @RequirePermissions(Permiso.INVENTARIO_EDITAR)
  anular(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.consignacion.anularVenta(id, usuario.id);
  }

  // El acuario nos paga lo que nos debe por sus ventas directas.
  @Post('ubicaciones/:id/cobro')
  @RequirePermissions(Permiso.INVENTARIO_EDITAR)
  cobro(@Param('id', ParseUUIDPipe) id: string, @Body() dto: MontoAcuarioDto, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.consignacion.registrarCobro(id, dto.monto, usuario.id);
  }

  // Le pagamos al acuario su ganancia de las ventas web.
  @Post('ubicaciones/:id/pago')
  @RequirePermissions(Permiso.INVENTARIO_EDITAR)
  pago(@Param('id', ParseUUIDPipe) id: string, @Body() dto: MontoAcuarioDto, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.consignacion.registrarPago(id, dto.monto, usuario.id);
  }

  @Get('ubicaciones/:id/conteo')
  @RequirePermissions(Permiso.INVENTARIO_VER)
  conteo(@Param('id', ParseUUIDPipe) id: string) {
    return this.consignacion.conteo(id);
  }

  @Post('ubicaciones/:id/conteo')
  @RequirePermissions(Permiso.INVENTARIO_EDITAR)
  aplicarConteo(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ConteoAcuarioDto, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.consignacion.aplicarConteo(id, dto.lineas, usuario.id);
  }

  @Post('ubicaciones/:id/compensar')
  @RequirePermissions(Permiso.INVENTARIO_EDITAR)
  compensar(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.consignacion.compensar(id, usuario.id);
  }
}
