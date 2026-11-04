import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { VentasHistoricasService } from './ventas-historicas.service.js';
import type { OpcionesPlan } from './planificador.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../auth/guards/permissions.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { RequirePermissions } from '../auth/decorators/permissions.decorator.js';
import { RequireRole } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Permiso } from '../common/enums/permiso.enum.js';
import { Rol } from '../common/enums/rol.enum.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.interface.js';

const subida = FileInterceptor('archivo', {
  storage: memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = /\.xlsx$/i.test(file.originalname);
    cb(ok ? null : new BadRequestException('Solo se aceptan archivos .xlsx.'), ok);
  },
});

// Las fechas y equivalencias manuales llegan como JSON en un campo de texto
// del formulario (multipart no tiene objetos anidados).
function leerOpciones(fechas?: string, alias?: string): OpcionesPlan {
  const json = (t?: string) => {
    if (!t) return undefined;
    try {
      return JSON.parse(t) as Record<string, string>;
    } catch {
      throw new BadRequestException('Las fechas/equivalencias deben ser JSON válido.');
    }
  };
  return { fechas: json(fechas), alias: json(alias) };
}

@Controller('ventas-historicas')
@UseGuards(JwtAuthGuard, PermissionsGuard, RolesGuard)
export class VentasHistoricasController {
  constructor(private readonly servicio: VentasHistoricasService) {}

  // Importar es exclusivo del administrador (carga muchas facturas de golpe).
  @Post('previsualizar')
  @RequireRole(Rol.ADMINISTRADOR)
  @RequirePermissions(Permiso.FACTURACION_GESTIONAR)
  @UseInterceptors(subida)
  previsualizar(
    @UploadedFile() archivo: Express.Multer.File,
    @Body('fechas') fechas?: string,
    @Body('alias') alias?: string,
  ) {
    if (!archivo) throw new BadRequestException('No se recibió ningún archivo.');
    return this.servicio.previsualizar(archivo.buffer, leerOpciones(fechas, alias));
  }

  @Post('importar')
  @RequireRole(Rol.ADMINISTRADOR)
  @RequirePermissions(Permiso.FACTURACION_GESTIONAR)
  @UseInterceptors(subida)
  importar(
    @UploadedFile() archivo: Express.Multer.File,
    @CurrentUser() usuario: UsuarioAutenticado,
    @Body('fechas') fechas?: string,
    @Body('alias') alias?: string,
  ) {
    if (!archivo) throw new BadRequestException('No se recibió ningún archivo.');
    return this.servicio.aplicar(archivo.buffer, usuario.id, leerOpciones(fechas, alias));
  }

  @Get('mas-vendidos')
  @RequirePermissions(Permiso.INFORMES_VER)
  masVendidos(
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
    @Query('alcance') alcance?: string,
    @Query('limite') limite?: string,
  ) {
    return this.servicio.masVendidos({
      desde,
      hasta,
      alcance: alcance === 'todas' ? 'todas' : 'historicas',
      limite: limite ? Number(limite) : undefined,
    });
  }
}
