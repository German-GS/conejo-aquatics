import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { EnvioProducto } from './envio-producto.entity.js';
import { generarComprobanteEnvioPdf, type DatosEnvio, type FirmaEnvio } from './comprobante-envio-pdf.js';
import type { RecibirEnvioDto } from './dto/envios.dto.js';
import { FacturasService } from '../facturacion/facturas.service.js';
import { ActividadService } from '../actividad/actividad.service.js';
import { codigoVerificacion, firmaDesdeDataUrl, generarToken, hashDocumento, hashToken, tokenValido } from '../acuario-portal/seguridad.js';
import { numeroFactura } from '../common/util/numero.js';

const dia = (v: Date | string | null): string | null => (v ? (typeof v === 'string' ? v.slice(0, 10) : v.toISOString().slice(0, 10)) : null);

// Comprobante de envío de productos: lo que se manda a un cliente (acuario con o sin consignación, mayorista…)
// respaldado por una factura. El cliente lo abre con un enlace, confirma lo que recibió y firma.
@Injectable()
export class EnviosService {
  constructor(
    @InjectRepository(EnvioProducto) private readonly repo: Repository<EnvioProducto>,
    private readonly facturas: FacturasService,
    private readonly config: ConfigService,
    private readonly actividad: ActividadService,
  ) {}

  // ---- Admin ----

  // Genera (o regenera) el enlace. Mientras no esté firmado, el enlace anterior deja de funcionar.
  async crear(facturaId: string, usuarioId: string) {
    const f = await this.facturas.buscar(facturaId);
    if ((f.estadoCobro as string) === 'anulada') throw new BadRequestException('Una factura anulada no lleva comprobante de envío.');
    const previos = await this.repo.find({ where: { facturaId, revocadoEn: IsNull() } });
    if (previos.some((p) => p.recibidoEn)) throw new BadRequestException('Esta factura ya tiene un envío recibido y firmado.');

    const numero = numeroFactura(f.numeroConsecutivo);
    const datos: DatosEnvio = {
      numeroFactura: numero,
      fechaEmision: dia(f.fechaEmision as Date | string)!,
      cliente: {
        nombre: f.nombreCliente && f.cliente.tipoCliente === 'anonimo' ? f.nombreCliente : f.cliente.nombre,
        telefono: f.cliente.telefono ?? null,
        direccion: f.cliente.ubicacion ?? null,
      },
      condicionPago: f.condicionPago as 'contado' | 'credito',
      diasCredito: f.diasCredito,
      fechaVencimiento: dia(f.fechaVencimiento as Date | string | null),
      lineas: f.lineas.map((l) => ({
        lineaId: l.id,
        descripcion: l.descripcion,
        cantidad: l.cantidad,
        precioUnitario: l.precioUnitario,
        subtotal: l.subtotal,
        esBonificacion: l.esBonificacion,
        esAjuste: l.esAjuste,
        descuento: l.descuento,
      })),
      descuento: f.descuento,
      total: f.total,
      nota: f.nota,
    };
    const { token, hash } = generarToken();
    await this.repo.manager.transaction(async (manager) => {
      const r = manager.getRepository(EnvioProducto);
      await r.update({ facturaId, revocadoEn: IsNull() }, { revocadoEn: new Date() });
      await r.save(r.create({ facturaId, tokenHash: hash, snapshot: datos, documentoHash: hashDocumento(datos), creadoPorId: usuarioId }));
    });
    await this.actividad.registrar({
      usuarioId,
      area: 'facturacion',
      accion: 'envio_comprobante',
      entidadTipo: 'factura',
      entidadId: facturaId,
      entidadNombre: `Factura N.° ${numero}`,
      descripcion: `Generó el comprobante de envío de productos de la factura N.° ${numero}.`,
    });
    return { url: this.urlPublica(`/envio/${token}`) };
  }

  async estado(facturaId: string) {
    const e = await this.vigente(facturaId);
    if (!e) return { existe: false as const };
    return {
      existe: true as const,
      firmado: !!e.recibidoEn,
      creadoEn: e.creadoEn,
      recibidoEn: e.recibidoEn,
      firmante: e.firmanteNombre ? { nombre: e.firmanteNombre, cedula: e.firmanteCedula } : null,
      observacion: e.observacion,
      codigo: codigoVerificacion(e.documentoHash),
    };
  }

  async pdfAdmin(facturaId: string) {
    const e = await this.vigente(facturaId);
    if (!e) throw new NotFoundException('Esta factura todavía no tiene comprobante de envío. Generalo primero.');
    return this.pdfDe(e);
  }

  // ---- Público (con token) ----

  async publico(token: string) {
    const e = await this.porToken(token);
    return {
      estado: e.recibidoEn ? ('recibido' as const) : ('pendiente' as const),
      documento: e.snapshot,
      recibidoEn: e.recibidoEn,
      firmante: e.firmanteNombre ? { nombre: e.firmanteNombre, cedula: e.firmanteCedula } : null,
      observacion: e.observacion,
      recibidas: e.lineasRecibidas,
      codigo: codigoVerificacion(e.documentoHash),
    };
  }

  async pdfPublico(token: string) {
    return this.pdfDe(await this.porToken(token));
  }

  async recibir(token: string, dto: RecibirEnvioDto, ip: string | null) {
    const e = await this.porToken(token);
    if (e.recibidoEn) throw new BadRequestException('Este envío ya fue recibido y firmado.');
    const esperadas = e.snapshot.lineas.filter((l) => !l.esAjuste);
    const porLinea = new Map(dto.lineas.map((l) => [l.lineaId, l.recibida]));
    if (porLinea.size !== dto.lineas.length || porLinea.size !== esperadas.length) {
      throw new BadRequestException('Indicá lo que recibiste de cada producto.');
    }
    for (const l of esperadas) {
      const recibida = porLinea.get(l.lineaId);
      if (recibida === undefined) throw new BadRequestException(`Falta indicar lo que recibiste de «${l.descripcion}».`);
      if (recibida > l.cantidad) throw new BadRequestException(`«${l.descripcion}»: no podés recibir más de lo enviado (${l.cantidad}).`);
    }
    firmaDesdeDataUrl(dto.firma);
    const ahora = new Date();
    const res = await this.repo.update(
      { id: e.id, recibidoEn: IsNull(), revocadoEn: IsNull() },
      {
        recibidoEn: ahora,
        firmanteNombre: dto.nombre.trim(),
        firmanteCedula: dto.cedula.trim(),
        firmaImagen: dto.firma,
        firmadoIp: ip,
        observacion: dto.observacion?.trim() || null,
        lineasRecibidas: esperadas.map((l) => ({ lineaId: l.lineaId, recibida: porLinea.get(l.lineaId) ?? 0 })),
      },
    );
    if (res.affected !== 1) throw new BadRequestException('Este envío ya no se puede firmar.');
    return { recibidoEn: ahora, codigo: codigoVerificacion(e.documentoHash) };
  }

  // ---- Auxiliares ----

  private vigente(facturaId: string) {
    return this.repo.findOne({ where: { facturaId, revocadoEn: IsNull() }, order: { creadoEn: 'DESC' } });
  }

  private async porToken(token: string): Promise<EnvioProducto> {
    if (!tokenValido(token)) throw new NotFoundException('Este enlace no es válido.');
    const e = await this.repo.findOne({ where: { tokenHash: hashToken(token) } });
    if (!e || e.revocadoEn) throw new NotFoundException('Este enlace no es válido. Pedí uno nuevo a Conejo Aquatics.');
    return e;
  }

  private pdfDe(e: EnvioProducto) {
    let firma: FirmaEnvio | null = null;
    if (e.recibidoEn && e.firmaImagen) {
      firma = {
        nombre: e.firmanteNombre ?? '',
        cedula: e.firmanteCedula ?? '',
        fecha: e.recibidoEn,
        imagen: firmaDesdeDataUrl(e.firmaImagen),
        observacion: e.observacion,
        recibidas: new Map((e.lineasRecibidas ?? []).map((l) => [l.lineaId, l.recibida])),
      };
    }
    return generarComprobanteEnvioPdf(e.snapshot, codigoVerificacion(e.documentoHash), firma);
  }

  private urlPublica(ruta: string): string {
    const base = this.config.get<string>('PUBLIC_WEB_URL', 'http://localhost:3000/ac').replace(/\/$/, '');
    return `${base}${ruta}`;
  }
}
