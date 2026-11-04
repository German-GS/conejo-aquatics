import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import type { Readable } from 'node:stream';
import { FacturasService } from './facturas.service.js';
import { PoliticaFacturacionService } from './politica-facturacion.service.js';
import { ActividadService } from '../actividad/actividad.service.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { RequireRole } from '../auth/decorators/roles.decorator.js';
import { Rol } from '../common/enums/rol.enum.js';
import { CrearFacturaDto } from './dto/crear-factura.dto.js';
import { generarFacturaPdf } from './factura-pdf.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../auth/guards/permissions.guard.js';
import { RequirePermissions } from '../auth/decorators/permissions.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Permiso } from '../common/enums/permiso.enum.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.interface.js';
import { numeroFactura } from '../common/util/numero.js';

@Controller('facturas')
@UseGuards(JwtAuthGuard, PermissionsGuard, RolesGuard)
@RequirePermissions(Permiso.FACTURACION_GESTIONAR)
export class FacturasController {
  constructor(
    private readonly facturasService: FacturasService,
    private readonly politica: PoliticaFacturacionService,
    private readonly actividad: ActividadService,
  ) {}

  @Get()
  listar() {
    return this.facturasService.listar();
  }

  // Facturas con saldo pendiente (vencidas y por vencer primero).
  @Get('pendientes')
  pendientes() {
    return this.facturasService.listarPendientes();
  }

  // Vencidas y por vencer en los próximos 7 días — para el aviso de Inicio.
  @Get('vencimientos')
  vencimientos() {
    return this.facturasService.vencimientos();
  }

  // Antes de ':id' a propósito — si no, Nest tomaría "resumen" como un id.
  @Get('resumen')
  resumen() {
    return this.facturasService.resumen();
  }

  // Política de descuentos que ve quien factura (para mostrar el límite en pantalla).
  @Get('politica')
  async verPolitica(@CurrentUser() usuario: UsuarioAutenticado) {
    return {
      descuentoMaximoPct: await this.politica.descuentoMaximoPct(),
      sinLimite: usuario.permisos.has(Permiso.DESCUENTOS_LIBRES),
    };
  }

  // Solo el administrador cambia el máximo de descuento.
  @Patch('politica')
  @RequireRole(Rol.ADMINISTRADOR)
  async fijarPolitica(
    @Body() cuerpo: { descuentoMaximoPct?: unknown },
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    const antes = await this.politica.descuentoMaximoPct();
    const ahora = await this.politica.fijarDescuentoMaximoPct(cuerpo?.descuentoMaximoPct);
    if (ahora !== antes) {
      await this.actividad.registrar({
        usuarioId: usuario.id,
        area: 'facturacion',
        accion: 'politica_descuento',
        entidadTipo: 'factura',
        descripcion: `Cambió el máximo de descuento sin autorización de ${antes} % a ${ahora} %.`,
        cambios: [{ campo: 'Máximo de descuento', antes: `${antes} %`, despues: `${ahora} %` }],
      });
    }
    return { descuentoMaximoPct: ahora };
  }

  @Post()
  crear(@Body() dto: CrearFacturaDto, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.facturasService.crear(dto, usuario);
  }

  @Get(':id')
  buscar(@Param('id') id: string) {
    return this.facturasService.buscar(id);
  }

  @Post(':id/anular')
  @RequirePermissions(Permiso.FACTURACION_ANULAR)
  anular(@Param('id') id: string, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.facturasService.anular(id, usuario.id);
  }

  @Get(':id/pdf')
  async pdf(
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const factura = await this.facturasService.buscar(id);
    const documento = generarFacturaPdf(factura);
    const numero = numeroFactura(factura.numeroConsecutivo);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="factura-${numero}.pdf"`,
    });
    return new StreamableFile(documento as unknown as Readable);
  }
}
