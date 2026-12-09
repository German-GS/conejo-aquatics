import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { MarcasService } from './marcas.service.js';
import { GuardarMarcaDto } from './dto/marca.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../auth/guards/permissions.guard.js';
import { RequirePermissions } from '../auth/decorators/permissions.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.interface.js';
import { Permiso } from '../common/enums/permiso.enum.js';

// Como las categorías: listar lo puede cualquier usuario con sesión (para elegir la marca de un producto);
// crear, renombrar y borrar requiere catalogo.gestionar.
@Controller('marcas')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class MarcasController {
  constructor(private readonly marcas: MarcasService) {}

  @Get()
  listar() {
    return this.marcas.listar();
  }

  @Post()
  @RequirePermissions(Permiso.CATALOGO_GESTIONAR)
  crear(@Body() dto: GuardarMarcaDto, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.marcas.crear(dto.nombre, usuario.id);
  }

  @Patch(':id')
  @RequirePermissions(Permiso.CATALOGO_GESTIONAR)
  renombrar(@Param('id') id: string, @Body() dto: GuardarMarcaDto, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.marcas.renombrar(id, dto.nombre, usuario.id);
  }

  @Delete(':id')
  @RequirePermissions(Permiso.CATALOGO_GESTIONAR)
  async eliminar(@Param('id') id: string, @CurrentUser() usuario: UsuarioAutenticado) {
    await this.marcas.eliminar(id, usuario.id);
    return { eliminado: true };
  }
}
