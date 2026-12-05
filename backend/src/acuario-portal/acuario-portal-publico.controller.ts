import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AcuarioPortalService } from './acuario-portal.service.js';
import { CrearSolicitudAcuarioDto, FirmarAcuarioDto, RecibirSolicitudAcuarioDto } from './dto/acuario-portal.dto.js';

// Sin sesión a propósito: el acuario entra con el enlace (token largo y aleatorio en la ruta).
// Los POST tienen límite de intentos contra abuso.
@Controller('publico/acuario')
export class AcuarioPortalPublicoController {
  constructor(private readonly portal: AcuarioPortalService) {}

  // ---- Firma de liquidación ----

  @Get('liquidacion/:token')
  liquidacion(@Param('token') token: string) {
    return this.portal.liquidacionPublica(token);
  }

  @Get('liquidacion/:token/pdf')
  async liquidacionPdf(@Param('token') token: string, @Res() res: Response) {
    const doc = await this.portal.pdfLiquidacionPublica(token);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'inline; filename="liquidacion.pdf"',
      'Cache-Control': 'no-store',
    });
    doc.pipe(res);
    doc.end();
  }

  @Post('liquidacion/:token/firmar')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  firmar(@Param('token') token: string, @Body() dto: FirmarAcuarioDto, @Req() req: Request) {
    return this.portal.firmarLiquidacion(token, dto, req.ip ?? null);
  }

  // ---- Portal de reposición ----

  @Get('portal/:token')
  portalPublico(@Param('token') token: string) {
    return this.portal.portalPublico(token);
  }

  @Post('portal/:token/solicitudes')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  crearSolicitud(@Param('token') token: string, @Body() dto: CrearSolicitudAcuarioDto) {
    return this.portal.crearSolicitudPublica(token, dto);
  }

  @Post('portal/:token/solicitudes/:id/recibir')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  recibir(
    @Param('token') token: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecibirSolicitudAcuarioDto,
    @Req() req: Request,
  ) {
    return this.portal.recibirSolicitudPublica(token, id, dto, req.ip ?? null);
  }

  // ---- Enlace de entrega (un pedido armado por Conejo) ----

  @Get('entrega/:token')
  entrega(@Param('token') token: string) {
    return this.portal.entregaPublica(token);
  }

  @Post('entrega/:token/recibir')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  recibirEntrega(@Param('token') token: string, @Body() dto: RecibirSolicitudAcuarioDto, @Req() req: Request) {
    return this.portal.recibirEntregaPublica(token, dto, req.ip ?? null);
  }
}
