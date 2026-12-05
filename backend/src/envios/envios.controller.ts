import { Controller, Get, Param, ParseUUIDPipe, Post, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { EnviosService } from './envios.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../auth/guards/permissions.guard.js';
import { RequirePermissions } from '../auth/decorators/permissions.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Permiso } from '../common/enums/permiso.enum.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.interface.js';

// Lado interno: generar el comprobante de envío de una factura, ver su estado y el PDF.
@Controller('facturas/:id/envio')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions(Permiso.FACTURACION_GESTIONAR)
export class EnviosController {
  constructor(private readonly envios: EnviosService) {}

  @Get()
  estado(@Param('id', ParseUUIDPipe) id: string) {
    return this.envios.estado(id);
  }

  @Post()
  crear(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.envios.crear(id, usuario.id);
  }

  @Get('pdf')
  async pdf(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const doc = await this.envios.pdfAdmin(id);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="comprobante-envio.pdf"', 'Cache-Control': 'no-store' });
    doc.pipe(res);
    doc.end();
  }
}
