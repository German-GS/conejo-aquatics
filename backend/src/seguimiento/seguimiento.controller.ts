import { BadRequestException, Body, Controller, ForbiddenException, Get, Param, ParseUUIDPipe, Post, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { SeguimientoService } from './seguimiento.service.js';
import { esEtapa, type Etapa } from './etapas.js';
import type { TipoPedidoSeguimiento } from './seguimiento-evento.entity.js';
import { AvanzarPedidoDto } from './dto/avanzar-pedido.dto.js';
import { PedidosService } from '../pedidos/pedidos.service.js';
import { AcuarioPortalService } from '../acuario-portal/acuario-portal.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../auth/guards/permissions.guard.js';
import { RequirePermissions } from '../auth/decorators/permissions.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Permiso } from '../common/enums/permiso.enum.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.interface.js';

// Tablero de pedidos: web y reposiciones de acuarios en un solo lugar, con su historial.
// Mover reposiciones saca mercancía del local principal, así que esas acciones piden inventario.editar.
@Controller('seguimiento')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class SeguimientoController {
  constructor(
    private readonly seguimiento: SeguimientoService,
    private readonly pedidos: PedidosService,
    private readonly reposiciones: AcuarioPortalService,
  ) {}

  @Get('tablero')
  @RequirePermissions(Permiso.FACTURACION_GESTIONAR)
  tablero(@Query('tipo') tipo?: string, @Query('ubicacionId') ubicacionId?: string) {
    return this.seguimiento.tablero({
      tipo: tipo === 'web' || tipo === 'acuario' ? tipo : undefined,
      ubicacionId: ubicacionId || undefined,
    });
  }

  @Get('alertas')
  @RequirePermissions(Permiso.FACTURACION_GESTIONAR)
  alertas() {
    return this.seguimiento.alertas();
  }

  @Get('pedidos/:tipo/:id')
  @RequirePermissions(Permiso.FACTURACION_GESTIONAR)
  detalle(@Param('tipo') tipo: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.seguimiento.detalle(tipoValido(tipo), id);
  }

  @Post('pedidos/:tipo/:id/avanzar')
  @RequirePermissions(Permiso.FACTURACION_GESTIONAR)
  async avanzar(
    @Param('tipo') tipo: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AvanzarPedidoDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    const t = tipoValido(tipo);
    if (!esEtapa(dto.etapa)) throw new BadRequestException('Etapa no válida.');
    const nota = dto.nota?.trim() || null;
    if (t === 'web') {
      return this.pedidos.avanzarEtapaWeb(id, dto.etapa as Etapa, nota, usuario);
    }
    exigirInventario(usuario);
    return this.reposiciones.avanzarEtapa(id, dto.etapa as Etapa, nota, dto.lineas ? { lineas: dto.lineas } : undefined, usuario.id, usuario.nombre);
  }

  @Post('pedidos/:tipo/:id/cancelar')
  @RequirePermissions(Permiso.FACTURACION_GESTIONAR)
  cancelar(@Param('tipo') tipo: string, @Param('id', ParseUUIDPipe) id: string, @CurrentUser() usuario: UsuarioAutenticado) {
    if (tipoValido(tipo) === 'web') return this.pedidos.cancelar(id, usuario);
    exigirInventario(usuario);
    return this.reposiciones.cancelarSolicitud(id, usuario.id, usuario.nombre);
  }

  // Remito de la reposición, con la firma de quien recibió cuando ya la hay.
  @Get('pedidos/acuario/:id/remito.pdf')
  @RequirePermissions(Permiso.FACTURACION_GESTIONAR)
  async remito(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const doc = await this.reposiciones.remitoPdf(id);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="remito-${id.slice(0, 8)}.pdf"`, 'Cache-Control': 'no-store' });
    doc.pipe(res);
    doc.end();
  }
}

function tipoValido(tipo: string): TipoPedidoSeguimiento {
  if (tipo === 'web' || tipo === 'acuario') return tipo;
  throw new BadRequestException('Tipo de pedido no válido.');
}

function exigirInventario(usuario: UsuarioAutenticado) {
  if (!usuario.permisos.has(Permiso.INVENTARIO_EDITAR)) {
    throw new ForbiddenException('Para mover reposiciones necesitás permiso de inventario.');
  }
}
