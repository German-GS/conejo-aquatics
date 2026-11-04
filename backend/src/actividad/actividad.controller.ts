import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ActividadService } from './actividad.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { RequireRole } from '../auth/decorators/roles.decorator.js';
import { Rol } from '../common/enums/rol.enum.js';

// Solo el Administrador ve la bitácora: es un control sobre lo que hace
// el resto del personal.
@Controller('actividad')
@UseGuards(JwtAuthGuard, RolesGuard)
@RequireRole(Rol.ADMINISTRADOR)
export class ActividadController {
  constructor(private readonly actividadService: ActividadService) {}

  @Get()
  listar(
    @Query('area') area?: string,
    @Query('accion') accion?: string,
    @Query('usuarioId') usuarioId?: string,
    @Query('q') q?: string,
    @Query('antes') antes?: string,
    @Query('limite') limite?: string,
  ) {
    const n = limite ? Number(limite) : undefined;
    return this.actividadService.listar({
      area,
      // Varias acciones separadas por coma (ej. "item_imagen,item_crear").
      acciones: accion
        ? accion
            .split(',')
            .map((a) => a.trim())
            .filter((a) => /^[a-z_]{1,40}$/.test(a))
        : undefined,
      usuarioId,
      q,
      antes,
      limite: n && Number.isFinite(n) ? n : undefined,
    });
  }

  @Get('usuarios')
  usuarios() {
    return this.actividadService.usuarios();
  }
}
