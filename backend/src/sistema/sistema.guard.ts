import { ForbiddenException, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.interface.js';

// Solo el administrador del sistema (la cuenta protegida). Un administrador
// común no entra, aunque tenga todos los permisos del negocio: la consola de
// Sistema es para operar y corregir el sistema, no el negocio.
@Injectable()
export class SistemaGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const usuario = context.switchToHttp().getRequest<{ user?: UsuarioAutenticado }>().user;
    if (!usuario?.protegido) {
      throw new ForbiddenException('Esta función es exclusiva del administrador del sistema.');
    }
    return true;
  }
}
