import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { extname } from 'node:path';
import { CLAVES_IMAGEN, SitioService, type ClaveImagen } from './sitio.service.js';
import { ActualizarSitioConfigDto } from './dto/actualizar-sitio-config.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../auth/guards/permissions.guard.js';
import { RequirePermissions } from '../auth/decorators/permissions.decorator.js';
import { Permiso } from '../common/enums/permiso.enum.js';

const OPCIONES_FOTO = {
  storage: memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 }, // 8 MB
  fileFilter: (_req: unknown, file: Express.Multer.File, cb: (e: Error | null, ok: boolean) => void) => {
    const permitido = /^image\/(jpeg|png|webp)$/.test(file.mimetype);
    cb(permitido ? null : new BadRequestException('Solo se aceptan imágenes JPG, PNG o WEBP.'), permitido);
  },
};

@Controller('configuracion/sitio')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions(Permiso.CATALOGO_GESTIONAR)
export class SitioController {
  constructor(private readonly sitioService: SitioService) {}

  @Get()
  obtener() {
    return this.sitioService.obtener();
  }

  @Patch()
  actualizar(@Body() dto: ActualizarSitioConfigDto) {
    return this.sitioService.actualizar(dto);
  }

  // Carrusel del banner: suma una foto / quita una por el nombre de su archivo.
  @Post('hero')
  @UseInterceptors(FileInterceptor('archivo', OPCIONES_FOTO))
  subirFotoHero(@UploadedFile() archivo: Express.Multer.File) {
    if (!archivo) throw new BadRequestException('No se recibió ninguna imagen.');
    return this.sitioService.agregarFotoHero(this.nombreUnico('hero', archivo), archivo.buffer);
  }

  @Delete('hero/:archivo')
  quitarFotoHero(@Param('archivo') archivo: string) {
    return this.sitioService.quitarFotoHero(archivo);
  }

  // Foto de las secciones de agua dulce / agua salada.
  @Post('imagen/:clave')
  @UseInterceptors(FileInterceptor('archivo', OPCIONES_FOTO))
  subirImagen(@Param('clave') clave: string, @UploadedFile() archivo: Express.Multer.File) {
    const k = this.claveValida(clave);
    if (!archivo) throw new BadRequestException('No se recibió ninguna imagen.');
    return this.sitioService.guardarImagen(k, this.nombreUnico(k, archivo), archivo.buffer);
  }

  @Delete('imagen/:clave')
  quitarImagen(@Param('clave') clave: string) {
    return this.sitioService.quitarImagen(this.claveValida(clave));
  }

  private nombreUnico(prefijo: string, archivo: Express.Multer.File) {
    return `sitio-${prefijo}-${Date.now()}-${Math.round(Math.random() * 1e9)}${extname(archivo.originalname).toLowerCase()}`;
  }

  private claveValida(clave: string): ClaveImagen {
    if (!(CLAVES_IMAGEN as readonly string[]).includes(clave)) throw new BadRequestException('Imagen desconocida.');
    return clave as ClaveImagen;
  }
}
