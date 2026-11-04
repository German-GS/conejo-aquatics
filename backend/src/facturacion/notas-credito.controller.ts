import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Res, StreamableFile, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import type { Readable } from 'node:stream';
import { NotasCreditoService } from './notas-credito.service.js';
import { CrearNotaCreditoDto } from './dto/crear-nota-credito.dto.js';
import { generarNotaCreditoPdf } from './nota-credito-pdf.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../auth/guards/permissions.guard.js';
import { RequirePermissions } from '../auth/decorators/permissions.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Permiso } from '../common/enums/permiso.enum.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.interface.js';
import { numeroFactura } from '../common/util/numero.js';

@Controller('notas-credito')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions(Permiso.PAGOS_REGISTRAR)
export class NotasCreditoController {
  constructor(private readonly notas: NotasCreditoService) {}

  @Post()
  crear(@Body() dto: CrearNotaCreditoDto, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.notas.crear(dto, usuario.id);
  }

  @Get()
  listar(@Query('facturaId', ParseUUIDPipe) facturaId: string) {
    return this.notas.listarDeFactura(facturaId);
  }

  @Get(':id/pdf')
  async pdf(
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const nota = await this.notas.buscar(id);
    const documento = generarNotaCreditoPdf(nota);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="nota-credito-${numeroFactura(nota.numeroConsecutivo)}.pdf"`,
    });
    return new StreamableFile(documento as unknown as Readable);
  }
}
