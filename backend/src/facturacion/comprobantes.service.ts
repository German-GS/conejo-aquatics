import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { DataSource } from 'typeorm';
import { Pago } from './pago.entity.js';
import { ActividadService } from '../actividad/actividad.service.js';
import { StorageService } from '../common/storage/storage.service.js';
import { colonesExacto } from '../common/util/formato.js';
import { numeroFactura } from '../common/util/numero.js';

export const COMPROBANTE_MAX_BYTES = 8 * 1024 * 1024;

type Tipo = { extension: 'jpg' | 'pdf'; mime: 'image/jpeg' | 'application/pdf' };

// Se reconoce por el contenido, no por lo que diga el navegador: un archivo renombrado a .pdf no pasa.
function esPdf(b: Buffer) {
  return b.length > 5 && b.subarray(0, 5).toString('latin1') === '%PDF-';
}
function esImagen(b: Buffer) {
  const jpeg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const png = b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const webp = b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP';
  return jpeg || png || webp;
}

// Comprobante de pago (foto o PDF) ligado a un pago, y por él a su factura. Es privado: se guarda en
// una carpeta aparte y solo se entrega con sesión.
@Injectable()
export class ComprobantesService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly storage: StorageService,
    private readonly actividad: ActividadService,
  ) {}

  private async pago(id: string): Promise<Pago> {
    const pago = await this.dataSource.getRepository(Pago).findOne({
      where: { id },
      relations: { factura: { cliente: true } },
      select: {
        factura: { id: true, numeroConsecutivo: true, cliente: { id: true, nombre: true } },
      },
    });
    if (!pago) throw new NotFoundException('Pago no encontrado.');
    return pago;
  }

  async adjuntar(pagoId: string, contenido: Buffer, usuarioId: string): Promise<{ comprobanteTipo: string }> {
    if (contenido.length === 0) throw new BadRequestException('El archivo está vacío.');
    if (contenido.length > COMPROBANTE_MAX_BYTES) {
      throw new BadRequestException('El comprobante pesa más de 8 MB.');
    }
    const pago = await this.pago(pagoId);
    if (pago.anulado) throw new BadRequestException('Ese pago está anulado.');

    let tipo: Tipo;
    let guardado: Buffer;
    if (esPdf(contenido)) {
      tipo = { extension: 'pdf', mime: 'application/pdf' };
      guardado = contenido;
    } else if (esImagen(contenido)) {
      // La foto del celular pesa varios MB: se reduce a un JPEG legible (y se endereza según su orientación).
      tipo = { extension: 'jpg', mime: 'image/jpeg' };
      try {
        guardado = await sharp(contenido)
          .rotate()
          .resize(2000, 2000, { fit: 'inside', withoutEnlargement: true })
          .flatten({ background: '#ffffff' })
          .jpeg({ quality: 82 })
          .toBuffer();
      } catch {
        throw new BadRequestException('No se pudo leer la imagen. Probá con otra foto o con un PDF.');
      }
    } else {
      throw new BadRequestException('El comprobante tiene que ser una foto (JPG, PNG o WebP) o un PDF.');
    }

    const nombre = `${Date.now()}-${randomUUID()}.${tipo.extension}`;
    await this.storage.guardar(nombre, guardado, 'comprobantes');
    const anterior = pago.comprobante;
    await this.dataSource
      .getRepository(Pago)
      .update({ id: pagoId }, { comprobante: nombre, comprobanteTipo: tipo.mime });
    if (anterior) await this.storage.eliminar(anterior, 'comprobantes');

    await this.actividad.registrar({
      usuarioId,
      area: 'facturacion',
      accion: 'pago_comprobante',
      entidadTipo: 'pago',
      entidadId: pago.id,
      entidadNombre: `Factura ${numeroFactura(pago.factura.numeroConsecutivo)}`,
      descripcion: `${anterior ? 'Cambió' : 'Adjuntó'} el comprobante del pago de ${colonesExacto(pago.monto)} de la factura ${numeroFactura(pago.factura.numeroConsecutivo)} de «${pago.factura.cliente.nombre}».`,
    });
    return { comprobanteTipo: tipo.mime };
  }

  async obtener(pagoId: string) {
    const pago = await this.pago(pagoId);
    if (!pago.comprobante) throw new NotFoundException('Ese pago no tiene comprobante.');
    const archivo = await this.storage.leer(pago.comprobante, 'comprobantes');
    if (!archivo) throw new NotFoundException('El archivo del comprobante ya no está disponible.');
    return { ...archivo, tipo: pago.comprobanteTipo ?? archivo.tipo, numeroFactura: pago.factura.numeroConsecutivo };
  }

  async quitar(pagoId: string, usuarioId: string): Promise<void> {
    const pago = await this.pago(pagoId);
    if (!pago.comprobante) return;
    await this.dataSource.getRepository(Pago).update({ id: pagoId }, { comprobante: null, comprobanteTipo: null });
    await this.storage.eliminar(pago.comprobante, 'comprobantes');
    await this.actividad.registrar({
      usuarioId,
      area: 'facturacion',
      accion: 'pago_comprobante',
      entidadTipo: 'pago',
      entidadId: pago.id,
      entidadNombre: `Factura ${numeroFactura(pago.factura.numeroConsecutivo)}`,
      descripcion: `Quitó el comprobante del pago de ${colonesExacto(pago.monto)} de la factura ${numeroFactura(pago.factura.numeroConsecutivo)}.`,
    });
  }
}
