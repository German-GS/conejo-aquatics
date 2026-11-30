import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { Factura } from './factura.entity.js';
import { Pago } from './pago.entity.js';
import { ActividadService, METODO_PAGO_TEXTO } from '../actividad/actividad.service.js';
import { ContabilidadService } from '../contabilidad/contabilidad.service.js';
import { EstadoCobroFactura } from '../common/enums/estado-cobro-factura.enum.js';
import { MetodoPago } from '../common/enums/metodo-pago.enum.js';
import { fechaHoyCostaRica, mediodiaCostaRica } from '../common/util/fecha.js';
import type { RegistrarPagoDto } from './dto/registrar-pago.dto.js';
import { redondear, numeroFactura } from '../common/util/numero.js';
import { colonesExacto } from '../common/util/formato.js';

const numeroDe = (f: Factura) => numeroFactura(f.numeroConsecutivo);

@Injectable()
export class PagosService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly contabilidadService: ContabilidadService,
    private readonly actividad: ActividadService,
  ) {}

  /** Total ya cobrado de una factura (pagos no anulados). */
  async totalPagado(manager: EntityManager, facturaId: string): Promise<number> {
    const [fila] = (await manager.query(
      `SELECT COALESCE(SUM(monto), 0) AS total FROM pagos WHERE factura_id = $1 AND NOT anulado`,
      [facturaId],
    )) as { total: string }[];
    return Number(fila.total);
  }

  // El estado de cobro es un reflejo de los pagos, no un dato propio:
  // cobrada si el saldo llegó a cero, por cobrar en cualquier otro caso.
  async recalcularEstado(manager: EntityManager, factura: Factura): Promise<void> {
    const saldo = redondear(
      Number(factura.total) - Number(factura.devuelto ?? 0) - (await this.totalPagado(manager, factura.id)),
    );
    factura.estadoCobro =
      saldo <= 0 ? EstadoCobroFactura.COBRADA : EstadoCobroFactura.POR_COBRAR;
    await manager.getRepository(Factura).save(factura);
  }

  // Registra un pago dentro de la transacción de quien lo pide (la
  // factura de contado lo usa al emitirse). Asume la factura bloqueada o
  // recién creada.
  async registrarEnTransaccion(
    manager: EntityManager,
    datos: {
      factura: Factura;
      monto: number;
      metodo: MetodoPago;
      referencia?: string | null;
      // Efectivo entregado (para el vuelto); solo pagos en efectivo.
      recibido?: number;
      usuarioId: string;
      fecha?: string;
      // Los pagos de una factura se crean en la misma transacción (misma hora): con esto
      // conservan el orden en que se escribieron, para poder ligarles su comprobante.
      creadoEn?: Date;
    },
  ): Promise<Pago> {
    const pagoRepo = manager.getRepository(Pago);
    const pago = await pagoRepo.save(
      pagoRepo.create({
        factura: datos.factura,
        monto: datos.monto.toString(),
        fecha: (datos.fecha ?? fechaHoyCostaRica()) as unknown as Date,
        metodo: datos.metodo,
        referencia: datos.referencia ?? null,
        recibido: datos.recibido !== undefined ? datos.recibido.toString() : null,
        creadoPor: { id: datos.usuarioId } as Pago['creadoPor'],
        ...(datos.creadoEn && { creadoEn: datos.creadoEn }),
      }),
    );
    await this.contabilidadService.registrarPagoCobro(manager, {
      pagoId: pago.id,
      numeroFactura: numeroDe(datos.factura),
      monto: datos.monto,
      // Un abono de una venta histórica se asienta con su fecha real.
      fecha: datos.fecha ? mediodiaCostaRica(datos.fecha) : undefined,
    });
    await this.recalcularEstado(manager, datos.factura);
    return pago;
  }

  async registrar(dto: RegistrarPagoDto, usuarioId: string): Promise<Pago> {
    const id = await this.dataSource.transaction(async (manager) => {
      // Bloquea la factura: dos cobros simultáneos no pueden pasarse del saldo.
      const factura = await manager.getRepository(Factura).findOne({
        where: { id: dto.facturaId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!factura) throw new NotFoundException('Factura no encontrada.');
      if (factura.estadoCobro === EstadoCobroFactura.ANULADA) {
        throw new BadRequestException('Esa factura está anulada.');
      }

      if (dto.fecha && !factura.historica) {
        throw new BadRequestException('Solo las ventas históricas admiten una fecha de pago distinta de hoy.');
      }
      if (dto.fecha && dto.fecha > fechaHoyCostaRica()) {
        throw new BadRequestException('La fecha del abono no puede ser futura.');
      }
      const saldo = redondear(
        Number(factura.total) - Number(factura.devuelto ?? 0) - (await this.totalPagado(manager, factura.id)),
      );
      if (saldo <= 0) throw new BadRequestException('Esa factura ya está pagada.');
      if (dto.monto > saldo + 0.001) {
        throw new BadRequestException(
          `El pago (${dto.monto}) es mayor que el saldo pendiente (${saldo}).`,
        );
      }

      const pago = await this.registrarEnTransaccion(manager, {
        factura,
        monto: dto.monto,
        metodo: dto.metodo,
        referencia: dto.referencia,
        usuarioId,
        fecha: dto.fecha,
      });
      return pago.id;
    });
    const registrado = await this.buscar(id);
    await this.actividad.registrar({
      usuarioId,
      area: 'facturacion',
      accion: 'pago_registrar',
      entidadTipo: 'pago',
      entidadId: registrado.id,
      entidadNombre: `Factura ${numeroDe(registrado.factura)}`,
      descripcion: `Registró un pago de ${colonesExacto(registrado.monto)} (${METODO_PAGO_TEXTO[registrado.metodo] ?? registrado.metodo}${registrado.referencia ? `, ref. ${registrado.referencia}` : ''}) a la factura ${numeroDe(registrado.factura)} de «${registrado.factura.cliente.nombre}».`,
    });
    return registrado;
  }

  async buscar(id: string): Promise<Pago> {
    const pago = await this.dataSource.getRepository(Pago).findOne({
      where: { id },
      relations: { factura: { cliente: true } },
      select: {
        factura: {
          id: true,
          numeroConsecutivo: true,
          total: true,
          cliente: { id: true, nombre: true },
        },
      },
    });
    if (!pago) throw new NotFoundException('Pago no encontrado.');
    return pago;
  }

  listar(): Promise<Pago[]> {
    return this.dataSource.getRepository(Pago).find({
      relations: { factura: { cliente: true } },
      select: {
        factura: {
          id: true,
          numeroConsecutivo: true,
          total: true,
          cliente: { id: true, nombre: true },
        },
      },
      order: { creadoEn: 'DESC' },
      take: 100,
    });
  }

  // Un pago equivocado no se borra: se reversa su asiento y queda
  // marcado como anulado; la factura vuelve a tener ese saldo pendiente.
  async anular(id: string, usuarioId: string): Promise<Pago> {
    await this.dataSource.transaction(async (manager) => {
      const pago = await manager.getRepository(Pago).findOne({
        where: { id },
        relations: { factura: true },
      });
      if (!pago) throw new NotFoundException('Pago no encontrado.');
      if (pago.anulado) throw new BadRequestException('Ese pago ya está anulado.');
      if (Number(pago.monto) < 0) {
        throw new BadRequestException('Un reembolso de una nota de crédito no se anula.');
      }
      if (pago.factura.estadoCobro === EstadoCobroFactura.ANULADA) {
        throw new BadRequestException('La factura está anulada.');
      }
      await this.anularEnTransaccion(manager, pago, pago.factura);
      await this.recalcularEstado(manager, pago.factura);
    });
    const anulado = await this.buscar(id);
    await this.actividad.registrar({
      usuarioId,
      area: 'facturacion',
      accion: 'pago_anular',
      entidadTipo: 'pago',
      entidadId: anulado.id,
      entidadNombre: `Factura ${numeroDe(anulado.factura)}`,
      descripcion: `Anuló un pago de ${colonesExacto(anulado.monto)} de la factura ${numeroDe(anulado.factura)} de «${anulado.factura.cliente.nombre}» (la factura vuelve a tener ese saldo).`,
    });
    return anulado;
  }

  private async anularEnTransaccion(
    manager: EntityManager,
    pago: Pago,
    factura: Factura,
  ): Promise<void> {
    await this.contabilidadService.revertirAsiento(
      manager,
      'pago_cobro',
      pago.id,
      `Anulación de cobro — factura ${numeroDe(factura)}`,
    );
    pago.anulado = true;
    await manager.getRepository(Pago).save(pago);
  }

  /** Anula todos los pagos vigentes de una factura (cuando se anula la factura). */
  async anularPagosDeFactura(manager: EntityManager, factura: Factura): Promise<void> {
    const pagos = await manager
      .getRepository(Pago)
      .find({ where: { factura: { id: factura.id }, anulado: false } });
    for (const pago of pagos) await this.anularEnTransaccion(manager, pago, factura);
  }
}
