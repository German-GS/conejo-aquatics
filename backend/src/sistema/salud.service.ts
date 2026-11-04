import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SistemaService } from './sistema.service.js';

const VIGENCIA_INTEGRIDAD_MS = 5 * 60_000;

function versionDelPaquete(): string {
  try {
    return (JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as { version?: string }).version ?? '—';
  } catch {
    return '—';
  }
}

export type Integridad = {
  ok: boolean;
  total: number;
  fallas: { codigo: string; titulo: string; cantidadProblemas: number }[];
  verificadoEn: string;
  origen: string;
};

// Estado general del sistema: versión, base de datos, cuentas, actividad y "verificación de cálculos".
// Misma forma de respuesta que Conejo Blanco. Aquatics no guarda la verificación: la calcula en vivo a
// partir de las conciliaciones del mayor contra sus auxiliares, y la reutiliza 5 minutos.
@Injectable()
export class SaludService {
  private readonly iniciado = Date.now();
  private integridadCache: Integridad | null = null;

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly sistema: SistemaService,
  ) {}

  // Reglas = conciliaciones que deben cuadrar (las informativas no cuentan). Una regla con diferencia es una falla.
  async verificarIntegridad(origen: 'automática' | 'manual'): Promise<Integridad> {
    const filas = await this.sistema.conciliaciones();
    const reglas = filas.filter((f) => !f.informativo);
    const fallas = reglas.filter((f) => !f.cuadra).map((f) => ({ codigo: f.concepto, titulo: `${f.concepto}: diferencia de ${f.diferencia}`, cantidadProblemas: 1 }));
    this.integridadCache = { ok: fallas.length === 0, total: reglas.length, fallas, verificadoEn: new Date().toISOString(), origen };
    return this.integridadCache;
  }

  async reporte() {
    let baseDatos: { ok: boolean; version?: string };
    try {
      const [{ server_version }] = (await this.dataSource.query('SHOW server_version')) as { server_version: string }[];
      baseDatos = { ok: true, version: `PostgreSQL ${server_version.split(' ')[0]}` };
    } catch {
      baseDatos = { ok: false };
    }

    const [cuentas] = (await this.dataSource.query(`
      SELECT (SELECT COUNT(*)::int FROM usuarios WHERE activo) AS usuarios_activos,
             (SELECT COUNT(*)::int FROM asientos_contables) AS asientos
    `)) as Array<{ usuarios_activos: number; asientos: number }>;
    const [act] = (await this.dataSource.query(`
      SELECT COUNT(DISTINCT usuario_id)::int AS usuarios, COUNT(*) FILTER (WHERE area <> 'seguridad')::int AS escrituras
        FROM registro_actividad WHERE creado_en > now() - interval '24 hours'
    `)) as Array<{ usuarios: number; escrituras: number }>;

    const vencida = !this.integridadCache || Date.now() - new Date(this.integridadCache.verificadoEn).getTime() > VIGENCIA_INTEGRIDAD_MS;
    const integridad = vencida ? await this.verificarIntegridad('automática') : this.integridadCache;

    return {
      version: versionDelPaquete(),
      revision: process.env.K_REVISION ?? 'local',
      node: process.version,
      entorno: process.env.K_SERVICE ? 'producción (Cloud Run)' : 'local',
      iniciadoHace: Math.round((Date.now() - this.iniciado) / 1000),
      memoriaMB: Math.round(process.memoryUsage().rss / 1_048_576),
      baseDatos,
      cuentas,
      actividad24h: act,
      integridad,
    };
  }
}
