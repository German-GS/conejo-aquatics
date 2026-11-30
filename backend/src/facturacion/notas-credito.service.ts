import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { UbicacionesService } from '../inventario/ubicaciones.service.js';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { Factura } from './factura.entity.js';
import { FacturaLinea } from './factura-linea.entity.js';
import { NotaCredito } from './nota-credito.entity.js';
import { NotaCreditoLinea } from './nota-credito-linea.entity.js';
import { Pago } from './pago.entity.js';
import { PagosService } from './pagos.service.js';
import { InventarioItem } from '../inventario/inventario-item.entity.js';
import { Lote } from '../inventario/lote.entity.js';
import { MovimientoInventario } from '../inventario/movimiento-inventario.entity.js';
import { ContabilidadService } from '../contabilidad/contabilidad.service.js';
import { ActividadService, METODO_PAGO_TEXTO } from '../actividad/actividad.service.js';
import { EstadoCobroFactura } from '../common/enums/estado-cobro-factura.enum.js';
import { EstadoLote } from '../common/enums/estado-lote.enum.js';
import { TipoMovimiento } from '../common/enums/tipo-movimiento.enum.js';
import { fechaHoyCostaRica } from '../common/util/fecha.js';
import type { CrearNotaCreditoDto } from './dto/crear-nota-credito.dto.js';
import { redondear, numeroFactura } from '../common/util/numero.js';
import { colonesExacto } from '../common/util/formato.js';


@Injectable()
export class NotasCreditoService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly contabilidad: ContabilidadService,
    private readonly pagos: PagosService,
    private readonly actividad: ActividadService,
    private readonly ubicaciones: UbicacionesService,
  ) {}

  async crear(dto: CrearNotaCreditoDto, usuarioId: string): Promise<NotaCredito> {
    const resultado = await this.dataSource.transaction(async (manager) => {
      const factura = await manager.getRepository(Factura).findOne({
        where: { id: dto.facturaId },
        relations: { cliente: true },
        lock: { mode: 'pessimistic_write', tables: ['facturas'] },
      });
      if (!factura) throw new NotFoundException('Factura no encontrada.');
      if (factura.estadoCobro === EstadoCobroFactura.ANULADA) {
        throw new BadRequestException('La factura está anulada: no admite notas de crédito.');
      }
      if (factura.historica) {
        throw new BadRequestException(
          'Una venta histórica no admite notas de crédito: no tiene inventario ni costo asentados.',
        );
      }

      const lineasFactura = await manager.getRepository(FacturaLinea).find({
        where: { factura: { id: factura.id } },
        relations: { item: true },
      });
      const sumaLineas = lineasFactura.reduce((s, l) => s + Number(l.subtotal), 0);
      // El descuento sobre el total se reparte entre las líneas en proporción a su monto.
      const proporcion = sumaLineas > 0 ? Number(factura.total) / sumaLineas : 1;
      const devueltoPrevio = new Map(
        (
          (await manager.query(
            `SELECT ncl.factura_linea_id AS id, COALESCE(SUM(ncl.subtotal), 0) AS monto
             FROM nota_credito_lineas ncl JOIN notas_credito n ON n.id = ncl.nota_credito_id
             WHERE n.factura_id = $1 GROUP BY ncl.factura_linea_id`,
            [factura.id],
          )) as { id: string; monto: string }[]
        ).map((f) => [f.id, Number(f.monto)]),
      );

      const vistas = new Set<string>();
      const lineasNota: NotaCreditoLinea[] = [];
      const aReponer: { linea: FacturaLinea; cantidad: number }[] = [];
      let total = 0;
      for (const pedida of dto.lineas) {
        if (vistas.has(pedida.facturaLineaId)) {
          throw new BadRequestException('Una misma línea aparece repetida.');
        }
        vistas.add(pedida.facturaLineaId);
        const linea = lineasFactura.find((l) => l.id === pedida.facturaLineaId);
        if (!linea) throw new BadRequestException('Una de las líneas no pertenece a esa factura.');
        if (linea.esAjuste) throw new BadRequestException('Esa línea es un ajuste y no se devuelve.');
        const disponible = linea.cantidad - linea.cantidadDevuelta;
        if (pedida.cantidad > disponible) {
          throw new BadRequestException(
            disponible === 0
              ? `«${linea.descripcion}» ya se devolvió completo.`
              : `De «${linea.descripcion}» solo se pueden devolver ${disponible}.`,
          );
        }
        const netoLinea = redondear(Number(linea.subtotal) * proporcion);
        // La última unidad devuelta se lleva el centavo que sobre del redondeo.
        const monto =
          pedida.cantidad === disponible
            ? redondear(netoLinea - (devueltoPrevio.get(linea.id) ?? 0))
            : redondear((netoLinea * pedida.cantidad) / linea.cantidad);
        total = redondear(total + monto);
        lineasNota.push(
          manager.getRepository(NotaCreditoLinea).create({
            facturaLinea: { id: linea.id } as FacturaLinea,
            descripcion: linea.descripcion,
            cantidad: pedida.cantidad,
            subtotal: monto.toString(),
          }),
        );
        aReponer.push({ linea, cantidad: pedida.cantidad });
      }

      const notaRepo = manager.getRepository(NotaCredito);
      const nota = await notaRepo.save(
        notaRepo.create({
          factura: { id: factura.id } as Factura,
          fecha: fechaHoyCostaRica() as unknown as Date,
          motivo: dto.motivo.trim(),
          lineas: lineasNota,
          total: total.toString(),
          reembolso: '0',
          creadoPor: { id: usuarioId } as NotaCredito['creadoPor'],
        }),
      );

      // Inventario (kardex + lotes) y costo que vuelve.
      const costosPorCuenta = new Map<string, number>();
      for (const { linea, cantidad } of aReponer) {
        if (linea.item) await this.reponer(manager, factura, linea, cantidad, usuarioId, costosPorCuenta);
        linea.cantidadDevuelta += cantidad;
        await manager.getRepository(FacturaLinea).save(linea);
      }

      // Venta web desde un acuario en consignación: lo devuelto deja de ser ganancia suya,
      // así que le debemos menos (la mercancía vuelve al stock de ese acuario).
      if (factura.margenAcuario && Number(factura.margenAcuario) > 0) {
        let reversa = 0;
        for (const { linea, cantidad } of aReponer) {
          if (linea.item?.precioAcuario != null) {
            reversa += redondear(Number(linea.item.precioAcuario) * cantidad);
          }
        }
        reversa = Math.min(redondear(reversa), Number(factura.margenAcuario));
        if (reversa > 0) {
          await this.contabilidad.registrarAsiento(
            {
              descripcion: `Devolución de ganancia del acuario — nota de crédito ${numeroFactura(nota.numeroConsecutivo)}`,
              origenTipo: 'nota_credito_margen_acuario',
              origenId: nota.id,
              lineas: [
                { codigoCuenta: '2110', debe: reversa },
                { codigoCuenta: '5500', haber: reversa },
              ],
            },
            manager,
          );
          factura.margenAcuario = redondear(Number(factura.margenAcuario) - reversa).toString();
        }
      }

      factura.devuelto = redondear(Number(factura.devuelto) + total).toString();
      await manager.getRepository(Factura).save(factura);

      await this.contabilidad.registrarNotaCredito(manager, {
        notaCreditoId: nota.id,
        numero: numeroFactura(nota.numeroConsecutivo),
        facturaNumero: numeroFactura(factura.numeroConsecutivo),
        total,
        costosPorCuenta,
      });

      // Si la factura ya estaba pagada de más respecto de su nuevo total, se devuelve el dinero.
      const pagado = await this.pagos.totalPagado(manager, factura.id);
      const exceso = redondear(pagado - (Number(factura.total) - Number(factura.devuelto)));
      let reembolso = 0;
      if (exceso > 0.009) {
        if (!dto.reembolso) {
          throw new BadRequestException(
            `La factura ya estaba pagada: indicá cómo se devuelven los ${colonesExacto(exceso)} al cliente.`,
          );
        }
        const pagoRepo = manager.getRepository(Pago);
        const pago = await pagoRepo.save(
          pagoRepo.create({
            factura: { id: factura.id } as Factura,
            monto: (-exceso).toString(),
            fecha: fechaHoyCostaRica() as unknown as Date,
            metodo: dto.reembolso.metodo,
            referencia: dto.reembolso.referencia?.trim() || `Reembolso nota de crédito ${numeroFactura(nota.numeroConsecutivo)}`,
            recibido: null,
            creadoPor: { id: usuarioId } as Pago['creadoPor'],
          }),
        );
        await this.contabilidad.registrarReembolso(manager, {
          pagoId: pago.id,
          numeroFactura: numeroFactura(factura.numeroConsecutivo),
          monto: exceso,
        });
        reembolso = exceso;
        await manager.getRepository(NotaCredito).update({ id: nota.id }, { reembolso: reembolso.toString() });
      }
      await this.pagos.recalcularEstado(manager, factura);

      return { id: nota.id, numero: nota.numeroConsecutivo, factura, total, reembolso };
    });

    const buscada = await this.buscar(resultado.id);
    await this.actividad.registrar({
      usuarioId,
      area: 'facturacion',
      accion: 'nota_credito_crear',
      entidadTipo: 'factura',
      entidadId: resultado.factura.id,
      entidadNombre: `Nota de crédito ${numeroFactura(resultado.numero)}`,
      descripcion: `Emitió la nota de crédito ${numeroFactura(resultado.numero)} sobre la factura ${numeroFactura(resultado.factura.numeroConsecutivo)} de «${resultado.factura.cliente.nombre}» por ${colonesExacto(resultado.total)} (${dto.motivo.trim()})${
        resultado.reembolso > 0
          ? `; se devolvieron ${colonesExacto(resultado.reembolso)} en ${METODO_PAGO_TEXTO[dto.reembolso?.metodo ?? ''] ?? dto.reembolso?.metodo}`
          : ''
      }.`,
    });
    return buscada;
  }

  // Devuelve la mercancía al inventario por el mismo camino por el que salió:
  // mismos lotes, y el costo de cada salida (no el último costo del producto).
  private async reponer(
    manager: EntityManager,
    factura: Factura,
    linea: FacturaLinea,
    cantidad: number,
    usuarioId: string,
    costosPorCuenta: Map<string, number>,
  ) {
    const movRepo = manager.getRepository(MovimientoInventario);
    const item = await manager.getRepository(InventarioItem).findOneByOrFail({ id: linea.item!.id });
    const salidas = await movRepo.find({
      where: { facturaId: factura.id, tipo: TipoMovimiento.VENTA_FACTURA, item: { id: item.id } },
      relations: { lote: true, ubicacion: true },
      order: { creadoEn: 'DESC' },
    });
    const principal = await this.ubicaciones.resolver(null, manager);
    const devoluciones = await movRepo.find({
      where: { facturaId: factura.id, tipo: TipoMovimiento.DEVOLUCION_VENTA, item: { id: item.id } },
      relations: { lote: true },
    });
    const yaDevuelto = new Map<string, number>();
    for (const d of devoluciones) {
      const clave = d.lote?.id ?? '-';
      yaDevuelto.set(clave, (yaDevuelto.get(clave) ?? 0) + d.cantidad);
    }

    let pendiente = cantidad;
    for (const salida of salidas) {
      if (pendiente === 0) break;
      const clave = salida.lote?.id ?? '-';
      const vendido = -salida.cantidad;
      const previo = Math.min(yaDevuelto.get(clave) ?? 0, vendido);
      yaDevuelto.set(clave, (yaDevuelto.get(clave) ?? 0) - previo);
      const tomar = Math.min(pendiente, vendido - previo);
      if (tomar <= 0) continue;

      // Vuelve a la ubicación desde la que salió la venta.
      const ubicacion = salida.ubicacion ?? principal;
      await this.ubicaciones.aplicar(manager, item.id, ubicacion.id, tomar, {
        nombreItem: item.nombre,
        nombreUbicacion: ubicacion.nombre,
      });
      await movRepo.save(
        movRepo.create({
          item,
          lote: salida.lote,
          ubicacion,
          tipo: TipoMovimiento.DEVOLUCION_VENTA,
          cantidad: tomar,
          costoUnitario: salida.costoUnitario,
          facturaId: factura.id,
          creadoPor: { id: usuarioId } as MovimientoInventario['creadoPor'],
        }),
      );
      item.stock += tomar;
      if (salida.lote) {
        salida.lote.cantidadDisponible += tomar;
        if (salida.lote.estado === EstadoLote.AGOTADO) salida.lote.estado = EstadoLote.DISPONIBLE;
        await manager.getRepository(Lote).save(salida.lote);
      }
      const cuenta = this.contabilidad.cuentaInventarioPara(item.tipo, salida.lote?.origen ?? null);
      costosPorCuenta.set(
        cuenta,
        (costosPorCuenta.get(cuenta) ?? 0) + tomar * Number(salida.costoUnitario ?? 0),
      );
      pendiente -= tomar;
    }
    if (pendiente > 0) {
      throw new BadRequestException(
        `No hay salidas de inventario registradas para devolver ${pendiente} de «${linea.descripcion}».`,
      );
    }
    await manager.getRepository(InventarioItem).save(item);
  }

  async buscar(id: string): Promise<NotaCredito> {
    const nota = await this.dataSource.getRepository(NotaCredito).findOne({
      where: { id },
      relations: { lineas: true, factura: { cliente: true }, creadoPor: true },
      select: {
        creadoPor: { id: true, nombre: true },
        factura: {
          id: true,
          numeroConsecutivo: true,
          total: true,
          tipoVenta: true,
          cliente: { id: true, nombre: true, email: true, telefono: true, tipoCliente: true },
        },
      },
    });
    if (!nota) throw new NotFoundException('Nota de crédito no encontrada.');
    return nota;
  }

  listarDeFactura(facturaId: string) {
    return this.dataSource.getRepository(NotaCredito).find({
      where: { factura: { id: facturaId } },
      relations: { lineas: true },
      order: { numeroConsecutivo: 'ASC' },
    });
  }
}
