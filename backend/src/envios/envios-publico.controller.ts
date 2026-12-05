import { Body, Controller, Get, Param, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { EnviosService } from './envios.service.js';
import { RecibirEnvioDto } from './dto/envios.dto.js';

// Sin sesión a propósito: el cliente entra con el enlace (token largo y aleatorio en la ruta).
@Controller('publico/envio')
export class EnviosPublicoController {
  constructor(private readonly envios: EnviosService) {}

  @Get(':token')
  ver(@Param('token') token: string) {
    return this.envios.publico(token);
  }

  @Get(':token/pdf')
  async pdf(@Param('token') token: string, @Res() res: Response) {
    const doc = await this.envios.pdfPublico(token);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="comprobante-envio.pdf"', 'Cache-Control': 'no-store' });
    doc.pipe(res);
    doc.end();
  }

  @Post(':token/recibir')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  recibir(@Param('token') token: string, @Body() dto: RecibirEnvioDto, @Req() req: Request) {
    return this.envios.recibir(token, dto, req.ip ?? null);
  }
}
