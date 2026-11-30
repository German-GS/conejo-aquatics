import {
  BadRequestException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Response } from 'express';
import { COMPROBANTE_MAX_BYTES, ComprobantesService } from './comprobantes.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Permiso } from '../common/enums/permiso.enum.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.interface.js';

// Quien factura (facturacion.gestionar) adjunta el comprobante al emitir; quien cobra
// (pagos.registrar) lo adjunta al registrar un abono. Cualquiera de los dos permisos sirve, por eso
// no se usa @RequirePermissions (que exige todos los listados).
function exigirAcceso(usuario: UsuarioAutenticado) {
  if (!usuario.permisos.has(Permiso.FACTURACION_GESTIONAR) && !usuario.permisos.has(Permiso.PAGOS_REGISTRAR)) {
    throw new ForbiddenException('No tenés permiso para ver o adjuntar comprobantes de pago.');
  }
}

@Controller('pagos/:id/comprobante')
@UseGuards(JwtAuthGuard)
export class ComprobantesController {
  constructor(private readonly comprobantes: ComprobantesService) {}

  @Post()
  @UseInterceptors(FileInterceptor('archivo', { storage: memoryStorage(), limits: { fileSize: COMPROBANTE_MAX_BYTES } }))
  adjuntar(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() archivo: Express.Multer.File | undefined,
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    exigirAcceso(usuario);
    if (!archivo) throw new BadRequestException('Elegí la foto o el PDF del comprobante.');
    return this.comprobantes.adjuntar(id, archivo.buffer, usuario.id);
  }

  @Get()
  async ver(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() usuario: UsuarioAutenticado,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    exigirAcceso(usuario);
    const { stream, tipo, numeroFactura } = await this.comprobantes.obtener(id);
    res.set({
      'Content-Type': tipo,
      'Content-Disposition': `inline; filename="comprobante-factura-${numeroFactura}.${tipo === 'application/pdf' ? 'pdf' : 'jpg'}"`,
      // Es un documento privado: que nadie (navegador, proxy) lo guarde para reusarlo.
      'Cache-Control': 'private, no-store',
    });
    return new StreamableFile(stream);
  }

  @Delete()
  async quitar(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() usuario: UsuarioAutenticado) {
    exigirAcceso(usuario);
    await this.comprobantes.quitar(id, usuario.id);
    return { quitado: true };
  }
}
