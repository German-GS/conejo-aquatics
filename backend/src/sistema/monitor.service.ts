import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { NextFunction, Request, Response } from 'express';
import { DataSource } from 'typeorm';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.interface.js';
import { MetricasService } from './metricas.service.js';

// Las consultas correctas que el propio panel hace cada pocos segundos no cuentan como tráfico del negocio.
const RUTAS_DEL_PANEL = /^\/sistema\/(metricas|salud|conexiones|integridad)/;

// Mira cada petición al terminar: la cuenta para las métricas (latencia, errores, privilegios) y anota que
// la cuenta autenticada sigue conectada. Nunca interrumpe ni retrasa la respuesta.
@Injectable()
export class MonitorService {
  private readonly logger = new Logger(MonitorService.name);
  // Última vez que se anotó la presencia de cada cuenta (para no escribir en cada petición).
  private readonly presencia = new Map<string, number>();

  constructor(
    private readonly metricas: MetricasService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  // Como máximo una escritura por minuto y cuenta.
  marcarPresencia(usuarioId: string, ip: string, agente: string): void {
    const ahora = Date.now();
    if (ahora - (this.presencia.get(usuarioId) ?? 0) < 60_000) return;
    this.presencia.set(usuarioId, ahora);
    this.dataSource
      .query('UPDATE usuarios SET ultima_actividad = now(), ultima_ip = $2, ultimo_dispositivo = $3 WHERE id = $1', [usuarioId, ip.slice(0, 64) || null, agente.slice(0, 200) || null])
      .catch((err: unknown) => this.logger.warn(`No se pudo anotar la presencia: ${err instanceof Error ? err.message : err}`));
  }

  middleware() {
    return (req: Request, res: Response, next: NextFunction) => {
      const inicio = Date.now();
      res.once('finish', () => {
        try {
          const ruta = (req.originalUrl ?? req.url).split('?')[0];
          const metodo = req.method.toUpperCase();
          if (metodo === 'OPTIONS' || ruta.startsWith('/uploads') || ruta === '/' || ruta === '/health') return;
          const quien = (req as Request & { user?: UsuarioAutenticado }).user;
          // Solo se ignoran las consultas correctas del panel: las rechazadas (401/403) sí cuentan, son intentos de acceso.
          if (!(RUTAS_DEL_PANEL.test(ruta) && res.statusCode < 400)) this.metricas.registrarPeticion(Date.now() - inicio, res.statusCode, quien?.rol ?? '', metodo, ruta);
          if (quien?.id && res.statusCode < 500) this.marcarPresencia(quien.id, req.ip ?? '', String(req.headers['user-agent'] ?? ''));
        } catch {
          /* observar nunca debe romper una respuesta */
        }
      });
      next();
    };
  }
}
