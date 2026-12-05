import { Body, Controller, ForbiddenException, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { ipDe } from '../actividad/actividad.service.js';
import { ClientesService } from './clientes.service.js';
import { LoginClienteDto } from './dto/login-cliente.dto.js';
import { ActualizarClienteDto } from './dto/actualizar-cliente.dto.js';
import { CrearClienteDto } from './dto/crear-cliente.dto.js';
import { ClienteAuthGuard } from './guards/cliente-auth.guard.js';
import { CurrentCliente } from './decorators/current-cliente.decorator.js';
import type { ClienteAutenticado } from './cliente-autenticado.interface.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../auth/guards/permissions.guard.js';
import { RequirePermissions } from '../auth/decorators/permissions.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.interface.js';
import { Permiso } from '../common/enums/permiso.enum.js';

// Sin JwtAuthGuard del personal a nivel de clase a propósito: registro,
// login y "me" son para clientes de la tienda en línea, sin sesión de
// personal. El registro y la edición SÍ requieren sesión de personal —
// se declaran por método, no acá.
@Controller('clientes')
export class ClientesController {
  constructor(private readonly clientesService: ClientesService) {}

  // Las cuentas las crea Conejo desde el panel (POST /clientes): ya no hay autorregistro desde la tienda.
  @Post('registro')
  registro(): never {
    throw new ForbiddenException('Las cuentas las crea Conejo desde el panel.');
  }

  @Post('login')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  login(@Body() dto: LoginClienteDto, @Req() req: Request) {
    return this.clientesService.login(dto.email, dto.password, ipDe(req));
  }

  @Get('me')
  @UseGuards(ClienteAuthGuard)
  me(@CurrentCliente() cliente: ClienteAutenticado) {
    return cliente;
  }

  // --- Panel administrativo ---

  @Post()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permiso.CLIENTES_GESTIONAR)
  crear(@Body() dto: CrearClienteDto, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.clientesService.crearDesdeAdmin(dto, usuario.id);
  }

  @Get()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permiso.CLIENTES_GESTIONAR)
  listar() {
    return this.clientesService.listar();
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permiso.CLIENTES_GESTIONAR)
  actualizar(
    @Param('id') id: string,
    @Body() dto: ActualizarClienteDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    return this.clientesService.actualizar(id, dto, usuario.id);
  }
}
