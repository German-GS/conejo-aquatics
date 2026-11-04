import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.interface.js';
import { NotificacionesService } from './notificaciones.service.js';

// Sin permiso fijo a propósito: cualquier persona con sesión pide sus alertas
// y el servicio arma solo las de las áreas a las que tiene acceso.
@Controller('notificaciones')
@UseGuards(JwtAuthGuard)
export class NotificacionesController {
  constructor(private readonly notificaciones: NotificacionesService) {}

  @Get()
  listar(@CurrentUser() usuario: UsuarioAutenticado) {
    return this.notificaciones.para(usuario);
  }
}
