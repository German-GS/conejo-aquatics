import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.interface.js';
import { BusquedaService } from './busqueda.service.js';

// Sin permiso fijo: cualquier persona con sesión busca, y el servicio filtra
// por área según lo que puede ver.
@Controller('busqueda')
@UseGuards(JwtAuthGuard)
export class BusquedaController {
  constructor(private readonly busqueda: BusquedaService) {}

  @Get()
  buscar(@CurrentUser() usuario: UsuarioAutenticado, @Query('q') q = '') {
    return this.busqueda.buscar(usuario, q);
  }
}
