import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import sharp from 'sharp';
import { DataSource } from 'typeorm';
import { generarCatalogoPdf, type ProductoCatalogo } from '../common/pdf/catalogo-pdf.js';
import { StorageService } from '../common/storage/storage.service.js';
import { fechaHoyCostaRica } from '../common/util/fecha.js';
import { DISPONIBLE_SQL } from './disponibilidad.sql.js';

interface Fila {
  id: string;
  codigo: string | null;
  nombre: string;
  precio: string;
  imagen: string | null;
  seccion: string | null;
  disponible: string | number;
}

const PARALELO = 6;

// Catálogo en PDF para mandar a clientes: foto, código y precio al detalle. Nunca lleva costos
// ni precios de mayoreo.
@Injectable()
export class CatalogoPdfService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly storage: StorageService,
  ) {}

  async generar(opciones: { categoriaId?: string; soloConExistencias: boolean }) {
    const filas = (await this.dataSource.query(
      `
      SELECT i.id, i.codigo, i.nombre, i.precio_detalle AS precio, i.imagen_url AS imagen,
             CASE WHEN p.nombre IS NOT NULL THEN p.nombre || ' › ' || c.nombre ELSE c.nombre END AS seccion,
             ${DISPONIBLE_SQL} AS disponible
        FROM inventario_items i
        LEFT JOIN categorias c ON c.id = i.categoria_id
        LEFT JOIN categorias p ON p.id = c.parent_id
       WHERE i.precio_detalle > 0
         AND ($1::uuid IS NULL OR c.id = $1 OR c.parent_id = $1)
       ORDER BY COALESCE(p.orden, c.orden, 9999), COALESCE(p.nombre, c.nombre, 'zzz'), c.orden NULLS LAST, c.nombre NULLS LAST, i.nombre
      `,
      [opciones.categoriaId ?? null],
    )) as Fila[];

    const visibles = filas.filter((f) => !opciones.soloConExistencias || Number(f.disponible) > 0);
    const productos: ProductoCatalogo[] = visibles.map((f) => ({
      id: f.id,
      codigo: f.codigo,
      nombre: f.nombre.replace(/\s+/g, ' ').trim(),
      precio: Number(f.precio),
      seccion: f.seccion ?? 'Otros productos',
      agotado: Number(f.disponible) <= 0,
    }));

    const fotos = new Map<string, Buffer>();
    const conFoto = visibles.filter((f) => f.imagen);
    for (let i = 0; i < conFoto.length; i += PARALELO) {
      await Promise.all(
        conFoto.slice(i, i + PARALELO).map(async (f) => {
          const reducida = await this.fotoReducida(f.imagen!);
          if (reducida) fotos.set(f.id, reducida);
        }),
      );
    }

    const fecha = fechaHoyCostaRica();
    return {
      documento: generarCatalogoPdf(productos, fotos, fecha),
      nombre: `catalogo-conejo-aquatics-${fecha}.pdf`,
      total: productos.length,
    };
  }

  // La foto original pesa varios MB (y PDFKit no lee webp/gif): se reduce a un JPEG chico,
  // así el PDF queda liviano para mandarlo por WhatsApp o correo.
  private async fotoReducida(ruta: string): Promise<Buffer | null> {
    try {
      const archivo = ruta.split('/').pop() ?? '';
      const encontrado = await this.storage.leer(archivo);
      if (!encontrado) return null;
      const trozos: Buffer[] = [];
      for await (const t of encontrado.stream) trozos.push(Buffer.from(t as Uint8Array));
      return await sharp(Buffer.concat(trozos))
        .rotate()
        .resize(420, 330, { fit: 'inside', withoutEnlargement: true })
        .flatten({ background: '#ffffff' })
        .jpeg({ quality: 72 })
        .toBuffer();
    } catch {
      return null; // foto dañada o ausente: el producto sale con el recuadro «Sin foto»
    }
  }
}
