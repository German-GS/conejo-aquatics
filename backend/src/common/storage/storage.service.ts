import { createReadStream } from 'node:fs';
import { mkdir, readdir, stat, unlink, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import type { Readable } from 'node:stream';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Storage } from '@google-cloud/storage';

// Carpetas del almacenamiento: las fotos de inventario son públicas; los comprobantes de pago
// son privados (solo se sirven por un endpoint con sesión).
export type Carpeta = 'inventario' | 'comprobantes';
const carpetaLocal = (carpeta: Carpeta) => join(process.cwd(), 'uploads', carpeta);

const TIPOS: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.pdf': 'application/pdf',
};

// Fotos de inventario. En producción (Cloud Run) el disco es efímero —
// se borra en cada reinicio/redeploy y cada instancia tiene el suyo —
// así que ahí se guardan en un bucket de Cloud Storage (GCS_BUCKET).
// En desarrollo local, sin GCS_BUCKET, siguen yendo a ./uploads/inventario.
@Injectable()
export class StorageService {
  private readonly bucket;

  constructor(config: ConfigService) {
    const nombreBucket = config.get<string>('GCS_BUCKET');
    this.bucket = nombreBucket ? new Storage().bucket(nombreBucket) : null;
  }

  async guardar(nombre: string, contenido: Buffer, carpeta: Carpeta = 'inventario'): Promise<void> {
    if (this.bucket) {
      await this.bucket.file(`${carpeta}/${nombre}`).save(contenido, {
        contentType: this.tipoDe(nombre),
        resumable: false,
      });
      return;
    }
    await mkdir(carpetaLocal(carpeta), { recursive: true });
    await writeFile(join(carpetaLocal(carpeta), nombre), contenido);
  }

  async leer(nombre: string, carpeta: Carpeta = 'inventario'): Promise<{ stream: Readable; tipo: string } | null> {
    const tipo = this.tipoDe(nombre);
    if (this.bucket) {
      const archivo = this.bucket.file(`${carpeta}/${nombre}`);
      const [existe] = await archivo.exists();
      return existe ? { stream: archivo.createReadStream(), tipo } : null;
    }
    const ruta = join(carpetaLocal(carpeta), nombre);
    const existe = await stat(ruta).then(
      (s) => s.isFile(),
      () => false,
    );
    return existe ? { stream: createReadStream(ruta), tipo } : null;
  }

  // Borra un archivo; si ya no existe no es un error (el objetivo es que no quede).
  async eliminar(nombre: string, carpeta: Carpeta = 'inventario'): Promise<void> {
    if (this.bucket) {
      await this.bucket.file(`${carpeta}/${nombre}`).delete({ ignoreNotFound: true });
      return;
    }
    await unlink(join(carpetaLocal(carpeta), nombre)).catch(() => undefined);
  }

  // Nombres de todos los archivos guardados — para detectar productos
  // cuya foto ya no existe (ej. subidas antes de pasar al bucket).
  async listarNombres(): Promise<Set<string>> {
    if (this.bucket) {
      const [archivos] = await this.bucket.getFiles({ prefix: 'inventario/' });
      return new Set(archivos.map((a) => a.name.replace(/^inventario\//, '')).filter(Boolean));
    }
    const nombres = await readdir(carpetaLocal('inventario')).catch(() => [] as string[]);
    return new Set(nombres);
  }

  private tipoDe(nombre: string): string {
    return TIPOS[extname(nombre).toLowerCase()] ?? 'application/octet-stream';
  }
}
