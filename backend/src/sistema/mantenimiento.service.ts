import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { MENSAJE_MANTENIMIENTO, mensajeValido, type EstadoMantenimiento } from './mantenimiento.util.js';

const CLAVE_ACTIVO = 'mantenimiento.activo';
const CLAVE_MENSAJE = 'mantenimiento.mensaje';
const VIDA_CACHE_MS = 5_000;

// Guarda el estado en la tabla `configuracion_sistema` (clave/valor), la misma forma que usa Conejo Blanco.
@Injectable()
export class MantenimientoService implements OnModuleInit {
  private readonly logger = new Logger(MantenimientoService.name);
  private cache: { en: number; estado: EstadoMantenimiento } | null = null;

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async onModuleInit() {
    try {
      await this.dataSource.query(
        `CREATE TABLE IF NOT EXISTS "configuracion_sistema" ("clave" character varying(80) PRIMARY KEY, "valor" jsonb NOT NULL, "actualizado_en" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now())`,
      );
    } catch (err) {
      this.logger.error(`No se pudo preparar la tabla de configuración: ${err instanceof Error ? err.message : err}`);
    }
  }

  async estado(): Promise<EstadoMantenimiento> {
    if (this.cache && Date.now() - this.cache.en < VIDA_CACHE_MS) return this.cache.estado;
    let estado: EstadoMantenimiento = { activo: false, mensaje: MENSAJE_MANTENIMIENTO };
    try {
      const filas = (await this.dataSource.query(`SELECT clave, valor FROM "configuracion_sistema" WHERE clave IN ($1, $2)`, [CLAVE_ACTIVO, CLAVE_MENSAJE])) as { clave: string; valor: unknown }[];
      const activo = filas.find((f) => f.clave === CLAVE_ACTIVO)?.valor;
      const mensaje = filas.find((f) => f.clave === CLAVE_MENSAJE)?.valor;
      estado = { activo: activo === true, mensaje: typeof mensaje === 'string' && mensaje ? mensaje : MENSAJE_MANTENIMIENTO };
    } catch (err) {
      // Si no se puede leer, el sistema sigue funcionando: un fallo aquí nunca debe dejar a todos fuera.
      this.logger.warn(`No se pudo leer el modo mantenimiento: ${err instanceof Error ? err.message : err}`);
    }
    this.cache = { en: Date.now(), estado };
    return estado;
  }

  async fijar(cambio: { activo?: unknown; mensaje?: unknown }): Promise<EstadoMantenimiento> {
    if (cambio.activo !== undefined && typeof cambio.activo !== 'boolean') throw new Error('«activo» debe ser verdadero o falso.');
    const actualizaciones: [string, unknown][] = [];
    if (cambio.activo !== undefined) actualizaciones.push([CLAVE_ACTIVO, cambio.activo]);
    if (cambio.mensaje !== undefined) actualizaciones.push([CLAVE_MENSAJE, mensajeValido(cambio.mensaje)]);
    for (const [clave, valor] of actualizaciones) {
      await this.dataSource.query(
        `INSERT INTO "configuracion_sistema" ("clave", "valor", "actualizado_en") VALUES ($1, $2::jsonb, now()) ON CONFLICT ("clave") DO UPDATE SET "valor" = EXCLUDED."valor", "actualizado_en" = now()`,
        [clave, JSON.stringify(valor)],
      );
    }
    this.cache = null;
    return this.estado();
  }
}
