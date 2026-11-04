import { BadRequestException, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

const CLAVE_DESCUENTO_MAX = 'facturacion.descuento_maximo_pct';
const POR_DEFECTO = 10;
const VIDA_CACHE_MS = 5_000;

// Reglas de la empresa para facturar, guardadas en la tabla clave/valor
// `configuracion_sistema` (la misma del modo mantenimiento). Hoy: el máximo
// de descuento (en % del precio de lista) que un vendedor puede dar sin
// permiso especial.
@Injectable()
export class PoliticaFacturacionService implements OnModuleInit {
  private readonly logger = new Logger(PoliticaFacturacionService.name);
  private cache: { en: number; valor: number } | null = null;

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async onModuleInit() {
    try {
      await this.dataSource.query(
        `CREATE TABLE IF NOT EXISTS "configuracion_sistema" ("clave" character varying(80) PRIMARY KEY, "valor" jsonb NOT NULL, "actualizado_en" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now())`,
      );
    } catch (err) {
      this.logger.error(`No se pudo preparar la tabla de configuración: ${(err as Error).message}`);
    }
  }

  async descuentoMaximoPct(): Promise<number> {
    if (this.cache && Date.now() - this.cache.en < VIDA_CACHE_MS) return this.cache.valor;
    let valor = POR_DEFECTO;
    try {
      const filas = (await this.dataSource.query(`SELECT valor FROM "configuracion_sistema" WHERE clave = $1`, [
        CLAVE_DESCUENTO_MAX,
      ])) as { valor: unknown }[];
      const v = filas[0]?.valor;
      if (typeof v === 'number' && v >= 0 && v <= 100) valor = v;
    } catch (err) {
      // Si no se puede leer, rige el valor por defecto: nunca debe impedir facturar.
      this.logger.warn(`No se pudo leer la política de descuentos: ${(err as Error).message}`);
    }
    this.cache = { en: Date.now(), valor };
    return valor;
  }

  async fijarDescuentoMaximoPct(valor: unknown): Promise<number> {
    if (typeof valor !== 'number' || !Number.isFinite(valor) || valor < 0 || valor > 100) {
      throw new BadRequestException('El máximo de descuento debe ser un número entre 0 y 100.');
    }
    const redondeado = Math.round(valor * 10) / 10;
    await this.dataSource.query(
      `INSERT INTO "configuracion_sistema" ("clave", "valor", "actualizado_en") VALUES ($1, $2::jsonb, now())
       ON CONFLICT ("clave") DO UPDATE SET "valor" = EXCLUDED."valor", "actualizado_en" = now()`,
      [CLAVE_DESCUENTO_MAX, JSON.stringify(redondeado)],
    );
    this.cache = null;
    return redondeado;
  }
}
