import { CallHandler, ExecutionContext, Injectable, NestInterceptor, ServiceUnavailableException } from '@nestjs/common';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.interface.js';
import { esRutaDeIngreso } from './mantenimiento.util.js';
import { MantenimientoService } from './mantenimiento.service.js';

// Rutas por las que alguien inicia sesión (la entrada del Panel Conejo es /auth/portal y sigue abierta).
const INGRESO = /^\/auth\/login/;

// Con el mantenimiento activo, solo la cuenta protegida (administrador del sistema) sigue usando el sistema. Corre
// después de los guards, así que ya sabe quién es. El sitio público (sin sesión) sigue funcionando.
@Injectable()
export class MantenimientoInterceptor implements NestInterceptor {
  constructor(private readonly mantenimiento: MantenimientoService) {}

  async intercept(context: ExecutionContext, next: CallHandler) {
    if (context.getType() !== 'http') return next.handle();
    const e = await this.mantenimiento.estado();
    if (!e.activo) return next.handle();
    const req = context.switchToHttp().getRequest<{ user?: UsuarioAutenticado; originalUrl?: string; url: string }>();
    const bloquear = req.user ? !req.user.protegido : esRutaDeIngreso(req.originalUrl ?? req.url, INGRESO);
    if (bloquear) throw new ServiceUnavailableException({ statusCode: 503, code: 'MANTENIMIENTO', message: e.mensaje });
    return next.handle();
  }
}
