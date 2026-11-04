import { ArgumentsHost, Catch, ForbiddenException, type ExceptionFilter } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ActividadService, ipDe } from './actividad.service.js';

// Todo 403 del sistema deja huella en la bitácora de seguridad: quién
// intentó qué y que fue bloqueado. Sigue respondiendo exactamente lo mismo
// que antes al cliente.
@Catch(ForbiddenException)
export class ForbiddenActividadFilter implements ExceptionFilter {
  constructor(private readonly actividad: ActividadService) {}

  async catch(exception: ForbiddenException, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const req = http.getRequest<Request & { user?: { id?: string } }>();
    const res = http.getResponse<Response>();

    const mensaje = String(
      (exception.getResponse() as { message?: string })?.message ?? exception.message,
    );
    // UUID → :id para que la ruta se lea limpia y se pueda agrupar.
    const ruta = req.originalUrl
      .split('?')[0]
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id');
    const accion = `${req.method} ${ruta}`;

    let tipo: 'intento_bloqueado' | 'acceso_denegado' = 'acceso_denegado';
    let descripcion = `Intentó ${accion} sin tener permiso para eso.`;
    if (/cuenta del sistema/i.test(mensaje)) {
      tipo = 'intento_bloqueado';
      descripcion = `Intentó modificar la cuenta del sistema (${accion}) y fue bloqueado.`;
    } else if (/contraseña de un administrador/i.test(mensaje)) {
      tipo = 'intento_bloqueado';
      descripcion = `Intentó restablecer la contraseña de otro administrador (${accion}) y fue bloqueado.`;
    }

    await this.actividad.registrarSeguridad({
      usuarioId: req.user?.id ?? null,
      actorNombre: 'Sin sesión',
      area: 'seguridad',
      accion: tipo,
      entidadTipo: 'sesion',
      descripcion,
      ip: ipDe(req),
      // Mismo usuario + misma acción repetida: una sola entrada cada 10 min.
      sinRepetidos: true,
    });

    res.status(exception.getStatus()).json(exception.getResponse());
  }
}
