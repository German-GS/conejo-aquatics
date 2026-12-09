import { Controller, Get, Param, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../auth/guards/permissions.guard.js';
import { RequirePermissions } from '../auth/decorators/permissions.decorator.js';
import { Permiso } from '../common/enums/permiso.enum.js';
import { PublicoService } from './publico.service.js';

// Sin JwtAuthGuard a propósito: esto lo consume el sitio público
// (Sistema Conejo Aquatics/web), que no tiene sesión de usuario.
@Controller('publico')
export class PublicoController {
  constructor(private readonly publicoService: PublicoService) {}

  @Get('categorias')
  categorias() {
    return this.publicoService.categorias();
  }

  @Get('marcas')
  marcas() {
    return this.publicoService.marcas();
  }

  @Get('productos')
  productos(@Query('categoriaId') categoriaId?: string) {
    return this.publicoService.productos(categoriaId);
  }

  @Get('productos/:id')
  producto(@Param('id') id: string) {
    return this.publicoService.producto(id);
  }

  @Get('destacados')
  destacados() {
    return this.publicoService.destacados();
  }

  @Get('sitio-config')
  sitioConfig() {
    return this.publicoService.sitioConfig();
  }

  // La lee Meta (Commerce Manager) por internet, sin sesión: por eso es pública.
  // Solo lleva datos que ya ve cualquiera en la tienda.
  @Get('catalogo-whatsapp.csv')
  async catalogoWhatsapp(@Req() req: Request, @Res() res: Response) {
    const { csv } = await this.publicoService.catalogoWhatsapp(`${req.protocol}://${req.get('host')}`);
    res
      .set({
        'Content-Type': 'text/csv; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      })
      .send(csv);
  }

  // Para el panel: la dirección que se le da a Meta y cuántos productos entran.
  @Get('catalogo-whatsapp/estado')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permiso.CATALOGO_GESTIONAR)
  async estadoCatalogoWhatsapp(@Req() req: Request) {
    const base = `${req.protocol}://${req.get('host')}`;
    const { resumen } = await this.publicoService.catalogoWhatsapp(base);
    return { url: `${base}/publico/catalogo-whatsapp.csv`, ...resumen };
  }
}
