import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Storage } from '@google-cloud/storage';
import { aIntegracion, detalleAlmacenamiento, noAplica, resumirArchivos, type Integracion, type RespuestaIntegraciones } from './integraciones.util.js';

const TOPE_ARCHIVOS = 5_000;
const BASE = { id: 'almacenamiento', grupo: 'almacenamiento' as const, nombre: 'Almacenamiento de imágenes y archivos' };

@Injectable()
export class IntegracionesService {
  constructor(private readonly config: ConfigService) {}

  private cache: { en: number; datos: RespuestaIntegraciones } | null = null;

  // Se guarda un minuto: las pruebas hacen llamadas a servicios externos y el panel no necesita más seguido.
  async revisar(): Promise<RespuestaIntegraciones> {
    if (this.cache && Date.now() - this.cache.en < 60_000) return this.cache.datos;
    const items = await this.medir();
    const datos = { revisadoEn: new Date().toISOString(), items };
    this.cache = { en: Date.now(), datos };
    return datos;
  }

  private async medir(): Promise<Integracion[]> {
    const bucket = this.config.get<string>('GCS_BUCKET');
    if (!bucket) return [noAplica(BASE, 'Guarda los archivos en el propio servidor (no hay un bucket configurado).')];
    const inicio = Date.now();
    try {
      const [archivos] = await new Storage().bucket(bucket).getFiles({ maxResults: TOPE_ARCHIVOS, autoPaginate: false });
      const r = resumirArchivos(archivos.map((f) => ({ size: Number(f.metadata?.size ?? 0) })), TOPE_ARCHIVOS);
      return [{ ...aIntegracion(BASE, { ok: true, ms: Date.now() - inicio, detalle: `${bucket}: ${detalleAlmacenamiento(r)}` }) }];
    } catch (err) {
      return [aIntegracion(BASE, { ok: false, ms: Date.now() - inicio, detalle: `No se pudo leer ${bucket} (${err instanceof Error ? err.message.slice(0, 80) : 'error'})` })];
    }
  }
}
