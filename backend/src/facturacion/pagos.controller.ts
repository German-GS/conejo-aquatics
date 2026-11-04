import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { PagosService } from './pagos.service.js';
import { FacturasService } from './facturas.service.js';
import { RegistrarPagoDto } from './dto/registrar-pago.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../auth/guards/permissions.guard.js';
import { RequirePermissions } from '../auth/decorators/permissions.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Permiso } from '../common/enums/permiso.enum.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.interface.js';

@Controller('pagos')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions(Permiso.PAGOS_REGISTRAR)
export class PagosController {
  constructor(
    private readonly pagosService: PagosService,
    private readonly facturasService: FacturasService,
  ) {}

  // Cuentas por cobrar: facturas con saldo, las que vencen primero arriba.
  @Get('por-cobrar')
  porCobrar() {
    return this.facturasService.listarPendientes();
  }

  @Get()
  listar() {
    return this.pagosService.listar();
  }

  @Post()
  registrar(@Body() dto: RegistrarPagoDto, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.pagosService.registrar(dto, usuario.id);
  }

  @Post(':id/anular')
  anular(@Param('id') id: string, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.pagosService.anular(id, usuario.id);
  }
}
