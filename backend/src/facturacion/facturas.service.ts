import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { Factura } from './factura.entity.js';
import { FacturaLinea } from './factura-linea.entity.js';
import { Cliente } from '../clientes/cliente.entity.js';
import { InventarioItem } from '../inventario/inventario-item.entity.js';
import { Lote } from '../inventario/lote.entity.js';
import { EstadoLote } from '../common/enums/estado-lote.enum.js';
import { TipoItem } from '../common/enums/tipo-item.enum.js';
import { ContabilidadService } from '../contabilidad/contabilidad.service.js';
import { ActividadService, METODO_PAGO_TEXTO } from '../actividad/actividad.service.js';
import { PagosService } from './pagos.service.js';
import { TipoVenta } from '../common/enums/tipo-venta.enum.js';
import { CondicionPago } from '../common/enums/condicion-pago.enum.js';
import { diasEntre, fechaHoyCostaRica, sumarDias } from '../common/util/fecha.js';
import { MovimientoInventario } from '../inventario/movimiento-inventario.entity.js';
import { TipoMovimiento } from '../common/enums/tipo-movimiento.enum.js';
import { EstadoCobroFactura } from '../common/enums/estado-cobro-factura.enum.js';
import { PoliticaFacturacionService } from './politica-facturacion.service.js';
import { UbicacionesService } from '../inventario/ubicaciones.service.js';
import { TipoUbicacion } from '../common/enums/tipo-ubicacion.enum.js';
import { Permiso } from '../common/enums/permiso.enum.js';
import { TipoCliente } from '../common/enums/tipo-cliente.enum.js';
import { MetodoPago } from '../common/enums/metodo-pago.enum.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.interface.js';
import type { CrearFacturaDto } from './dto/crear-factura.dto.js';
import { redondear, numeroFactura } from '../common/util/numero.js';
import { colonesExacto } from '../common/util/formato.js';

// Campos "seguros" del cliente para mostrar en la factura — nunca el
// passwordHash.
const CLIENTE_SEGURO = {
  id: true,
  nombre: true,
  email: true,
  telefono: true,
  ubicacion: true,
  tipoCliente: true,
} as const;


// Unidades que se regalan en una venta al por mayor: por cada tramo completo de «lleve N», M gratis.
export function unidadesBonificadas(
  item: { promoLleve: number | null; promoRegalo: number | null },
  cantidad: number,
): number {
  if (!item.promoLleve || !item.promoRegalo) return 0;
  return Math.floor(cantidad / item.promoLleve) * item.promoRegalo;
}

@Injectable()
export class FacturasService {
  constructor(
    @InjectRepository(Factura)
    private readonly facturaRepo: Repository<Factura>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly contabilidadService: ContabilidadService,
    private readonly pagosService: PagosService,
    private readonly actividad: ActividadService,
    private readonly politica: PoliticaFacturacionService,
    private readonly ubicaciones: UbicacionesService,
  ) {}

  // Ventas de hoy/ayer y saldo por cobrar — salen del libro mayor, no de
  // sumar facturas. Lo vencido y por vencer es el detalle de ese mismo
  // saldo por cobrar (la suma de todo lo pendiente cuadra con la cuenta 1200).
  async resumen() {
    const [ledger, pendientes] = await Promise.all([
      this.contabilidadService.resumenVentas(),
      this.listarPendientes(),
    ]);
    const vencidas = pendientes.filter((f) => f.vencida);
    return {
      ...ledger,
      vencidas: {
        cantidad: vencidas.length,
        monto: redondear(vencidas.reduce((sum, f) => sum + f.saldo, 0)),
      },
    };
  }

  // Pagado y saldo de cada factura, calculados de los pagos (no guardados).
  private async pagadoPorFactura(): Promise<Map<string, number>> {
    const filas = (await this.dataSource.query(
      `SELECT factura_id, SUM(monto) AS total FROM pagos WHERE NOT anulado GROUP BY factura_id`,
    )) as { factura_id: string; total: string }[];
    return new Map(filas.map((f) => [f.factura_id, Number(f.total)]));
  }

  private conSaldo<T extends Factura>(factura: T, pagado: number) {
    // Total efectivo: lo facturado menos lo devuelto con notas de crédito.
    const total = Number(factura.total) - Number(factura.devuelto ?? 0);
    const anulada = factura.estadoCobro === EstadoCobroFactura.ANULADA;
    const saldo = anulada ? 0 : redondear(total - pagado);
    const hoy = fechaHoyCostaRica();
    const venc = factura.fechaVencimiento as unknown as string | null;
    const diasParaVencer = venc && saldo > 0 ? diasEntre(hoy, venc) : null;
    return {
      ...factura,
      pagado: redondear(pagado),
      saldo,
      diasParaVencer,
      vencida: diasParaVencer !== null && diasParaVencer < 0,
    };
  }

  async listar() {
    const [facturas, pagado, descLineas] = await Promise.all([
      this.facturaRepo.find({
        relations: { cliente: true, creadoPor: true },
        select: { cliente: CLIENTE_SEGURO, creadoPor: { id: true, nombre: true } },
        order: { numeroConsecutivo: 'DESC' },
      }),
      this.pagadoPorFactura(),
      this.dataSource.query(
        `SELECT factura_id, SUM(descuento) AS total FROM factura_lineas WHERE descuento > 0 GROUP BY factura_id`,
      ) as Promise<{ factura_id: string; total: string }[]>,
    ]);
    const descuentoLineas = new Map(descLineas.map((d) => [d.factura_id, Number(d.total)]));
    return facturas.map((f) => ({
      ...this.conSaldo(f, pagado.get(f.id) ?? 0),
      // Suma de los descuentos de línea (la lista no trae las líneas).
      descuentoLineas: descuentoLineas.get(f.id) ?? 0,
    }));
  }

  // Facturas con saldo pendiente, las que vencen primero arriba. Las de
  // crédito sin vencimiento (no debería haber) quedan al final.
  async listarPendientes() {
    const todas = await this.listar();
    return todas
      .filter((f) => f.saldo > 0)
      .sort((a, b) => (a.diasParaVencer ?? 99999) - (b.diasParaVencer ?? 99999));
  }

  // Lo que hay que avisar en la pantalla de inicio: vencidas y las que
  // vencen en los próximos `dias` días.
  async vencimientos(dias = 7) {
    const pendientes = await this.listarPendientes();
    return pendientes.filter((f) => f.diasParaVencer !== null && f.diasParaVencer <= dias);
  }

  async buscar(id: string) {
    const factura = await this.facturaRepo.findOne({
      where: { id },
      relations: { cliente: true, lineas: true, creadoPor: true, ubicacion: true },
      select: { cliente: CLIENTE_SEGURO, creadoPor: { id: true, nombre: true } },
    });
    if (!factura) throw new NotFoundException('Factura no encontrada.');
    const [fila] = (await this.dataSource.query(
      `SELECT COALESCE(SUM(monto),0) AS total FROM pagos WHERE factura_id = $1 AND NOT anulado`,
      [id],
    )) as { total: string }[];
    // Historial de la factura: cobros/reembolsos y notas de crédito, para el detalle.
    const [pagos, notasCredito] = await Promise.all([
      this.dataSource.query(
        `SELECT id, monto, metodo, fecha, referencia, recibido, anulado, comprobante_tipo AS "comprobanteTipo" FROM pagos WHERE factura_id = $1 ORDER BY creado_en, id`,
        [id],
      ) as Promise<unknown[]>,
      this.dataSource.query(
        `SELECT id, "numeroConsecutivo", fecha, motivo, total, reembolso FROM notas_credito WHERE factura_id = $1 ORDER BY "numeroConsecutivo"`,
        [id],
      ) as Promise<unknown[]>,
    ]);
    return { ...this.conSaldo(factura, Number(fila.total)), pagos, notasCredito };
  }

  async crear(dto: CrearFacturaDto, usuario: UsuarioAutenticado) {
    const creadoPorId = usuario.id;
    // Quien tiene este permiso (siempre el administrador) puede dar descuentos
    // sobre el máximo de la política y vender por debajo del costo.
    const sinLimite = usuario.permisos.has(Permiso.DESCUENTOS_LIBRES);
    const limitePct = await this.politica.descuentoMaximoPct();

    const facturaId = await this.dataSource.transaction(async (manager) => {
      const clienteRepo = manager.getRepository(Cliente);
      const itemRepo = manager.getRepository(InventarioItem);
      const loteRepo = manager.getRepository(Lote);
      const facturaRepo = manager.getRepository(Factura);
      const lineaRepo = manager.getRepository(FacturaLinea);
      const movimientoRepo = manager.getRepository(MovimientoInventario);
      // De qué ubicación sale la mercancía (por defecto, el local principal).
      const ubicacion = await this.ubicaciones.resolver(dto.ubicacionId, manager);
      const principal = await this.ubicaciones.resolver(null, manager);

      const cliente = await clienteRepo.findOneBy({ id: dto.clienteId });
      if (!cliente) throw new NotFoundException('Cliente no encontrado.');
      if (!cliente.activo) throw new BadRequestException('Ese cliente está inactivo.');
      if (cliente.tipoCliente === TipoCliente.ANONIMO && dto.condicionPago !== CondicionPago.CONTADO) {
        throw new BadRequestException('Las ventas al cliente de mostrador son siempre de contado.');
      }
      if (dto.condicionPago === CondicionPago.CREDITO && (dto.pagos?.length ?? 0) > 0) {
        throw new BadRequestException('Una venta a crédito no lleva pagos al emitirse: se cobra después.');
      }

      const lineas: FacturaLinea[] = [];
      // Salidas de kardex: se guardan después de la factura, para poder
      // enlazarlas a ella (facturaId).
      const salidas: MovimientoInventario[] = [];
      const costosPorCuenta = new Map<string, number>();
      // Lo que nos debemos al acuario cuando la venta sale de un acuario en consignación.
      let margenAcuario = 0;
      const paraRevisarCosto: { item: InventarioItem; cantidad: number; neto: number }[] = [];
      let brutoLista = 0; // lo que sumaría todo a precio de lista
      let descuentoLineas = 0;
      let sumaLineas = 0; // suma de las líneas, ya sin su descuento

      const sumarCosto = (cuenta: string, monto: number) =>
        costosPorCuenta.set(cuenta, (costosPorCuenta.get(cuenta) ?? 0) + monto);

      for (const l of dto.lineas) {
        const item = await itemRepo.findOneBy({ id: l.itemId });
        if (!item) throw new NotFoundException('Uno de los productos ya no existe.');
        // Promoción al por mayor: por cada «lleve N» se regalan M. Solo en ventas al por mayor.
        const bonificadas = dto.tipoVenta === TipoVenta.MAYOREO ? unidadesBonificadas(item, l.cantidad) : 0;
        const salen = l.cantidad + bonificadas; // lo que realmente sale del inventario
        if (item.tipo === TipoItem.ANIMAL_VIVO && ubicacion.id !== principal.id) {
          throw new BadRequestException(
            `Los animales vivos solo se venden desde ${principal.nombre}, no desde ${ubicacion.nombre}.`,
          );
        }
        const enUbicacion = await this.ubicaciones.cantidadEn(manager, item.id, ubicacion.id);
        if (enUbicacion < salen) {
          throw new BadRequestException(
            `Stock insuficiente de "${item.nombre}" en ${ubicacion.nombre} (disponible: ${enUbicacion}, pedido: ${l.cantidad}${bonificadas ? ` + ${bonificadas} de bonificación` : ''}).`,
          );
        }

        // El precio sale siempre de la lista del tipo de venta; rebajarlo es dar descuento.
        const precioUnitario = Number(
          dto.tipoVenta === TipoVenta.MAYOREO ? item.precioMayoreo : item.precioDetalle,
        );
        const bruto = redondear(precioUnitario * l.cantidad);
        const descuentoLinea = redondear(l.descuento ?? 0);
        if (descuentoLinea > bruto) {
          throw new BadRequestException(
            `El descuento de «${item.nombre}» (₡${descuentoLinea}) no puede ser mayor que su monto (₡${bruto}).`,
          );
        }
        const subtotal = redondear(bruto - descuentoLinea);
        brutoLista += bruto;
        descuentoLineas += descuentoLinea;
        sumaLineas += subtotal;
        paraRevisarCosto.push({ item, cantidad: l.cantidad, neto: subtotal });

        const creadoPor = { id: creadoPorId } as MovimientoInventario['creadoPor'];
        let costoBonificacion = 0;

        if (item.tipo === TipoItem.ANIMAL_VIVO) {
          // Los animales salen de sus lotes (más antiguo primero) y solo
          // los que ya pasaron la cuarentena. Cada lote se asienta con
          // SU costo y SU clasificación (NIC 2 / NIIF 41).
          const lotes = await loteRepo.find({
            where: { item: { id: item.id }, estado: EstadoLote.DISPONIBLE },
            order: { fechaIngreso: 'ASC' },
          });
          const disponibles = lotes.reduce((sum, lote) => sum + lote.cantidadDisponible, 0);
          if (disponibles < salen) {
            throw new BadRequestException(
              `Solo hay ${disponibles} ejemplares de "${item.nombre}" disponibles para vender (fuera de cuarentena); pedido: ${salen}${bonificadas ? ` (incluye ${bonificadas} de bonificación)` : ''}.`,
            );
          }

          let pendiente = salen;
          let yaCobradas = 0; // las primeras `l.cantidad` unidades son las vendidas; el resto, regalo
          for (const lote of lotes) {
            if (pendiente === 0) break;
            const tomar = Math.min(pendiente, lote.cantidadDisponible);
            lote.cantidadDisponible -= tomar;
            if (lote.cantidadDisponible === 0) lote.estado = EstadoLote.AGOTADO;
            await loteRepo.save(lote);
            pendiente -= tomar;

            const costo = lote.valorUnitario != null ? Number(lote.valorUnitario) : 0;
            const cobradas = Math.min(tomar, Math.max(0, l.cantidad - yaCobradas));
            costoBonificacion += (tomar - cobradas) * costo;
            yaCobradas += cobradas;
            sumarCosto(
              this.contabilidadService.cuentaInventarioPara(item.tipo, lote.origen),
              tomar * costo,
            );
            salidas.push(
              movimientoRepo.create({
                item,
                lote,
                ubicacion,
                tipo: TipoMovimiento.VENTA_FACTURA,
                cantidad: -tomar,
                costoUnitario: lote.valorUnitario,
                creadoPor,
              }),
            );
          }
        } else {
          sumarCosto(
            this.contabilidadService.cuentaInventarioPara(item.tipo, null),
            salen * Number(item.costoUnitario ?? 0),
          );
          costoBonificacion = bonificadas * Number(item.costoUnitario ?? 0);
          salidas.push(
            movimientoRepo.create({
              item,
              lote: null,
              ubicacion,
              tipo: TipoMovimiento.VENTA_FACTURA,
              cantidad: -salen,
              costoUnitario: item.costoUnitario,
              creadoPor,
            }),
          );
        }

        if (ubicacion.tipo === TipoUbicacion.CONSIGNATARIA) {
          if (item.precioAcuario == null) {
            throw new BadRequestException(
              `«${item.nombre}» no tiene precio para el acuario: cargalo en el producto antes de venderlo desde ${ubicacion.nombre}.`,
            );
          }
          margenAcuario += redondear(Number(item.precioAcuario) * salen);
        }
        await this.ubicaciones.aplicar(manager, item.id, ubicacion.id, -salen, {
          nombreItem: item.nombre,
          nombreUbicacion: ubicacion.nombre,
        });
        item.stock -= salen;
        await itemRepo.save(item);

        lineas.push(
          lineaRepo.create({
            item,
            descripcion: item.nombre,
            cantidad: l.cantidad,
            precioUnitario: precioUnitario.toString(),
            descuento: descuentoLinea.toString(),
            subtotal: subtotal.toString(),
          }),
        );
        if (bonificadas > 0) {
          lineas.push(
            lineaRepo.create({
              item,
              descripcion: `${item.nombre} (bonificación: lleve ${item.promoLleve}, ${item.promoRegalo} gratis)`,
              cantidad: bonificadas,
              precioUnitario: '0',
              descuento: '0',
              subtotal: '0',
              esBonificacion: true,
              costoBonificacion: redondear(costoBonificacion).toString(),
            }),
          );
        }
      }

      // ---- Descuento total, política y motivo ----
      sumaLineas = redondear(sumaLineas);
      const descuentoGlobal = redondear(dto.descuento ?? 0);
      if (descuentoGlobal > sumaLineas) {
        throw new BadRequestException(
          `El descuento sobre el total (₡${descuentoGlobal}) no puede ser mayor que la factura (₡${sumaLineas}).`,
        );
      }
      const total = redondear(sumaLineas - descuentoGlobal);
      const descuentoTotal = redondear(descuentoLineas + descuentoGlobal);
      const motivo = dto.motivoDescuento?.trim() ?? '';
      if (descuentoTotal > 0 && motivo.length < 3) {
        throw new BadRequestException('Indicá el motivo del descuento.');
      }
      const pct = brutoLista > 0 ? (descuentoTotal / brutoLista) * 100 : 0;
      if (!sinLimite && pct > limitePct + 0.0001) {
        throw new BadRequestException(
          `El descuento (${pct.toFixed(1)} %) supera el máximo permitido (${limitePct} %). Pedí autorización a un administrador o a quien tenga permiso de descuentos.`,
        );
      }

      // Vender por debajo del costo también requiere autorización.
      if (!sinLimite) {
        const proporcionGlobal = sumaLineas > 0 ? descuentoGlobal / sumaLineas : 0;
        for (const r of paraRevisarCosto) {
          const costo = Number(r.item.costoUnitario ?? 0);
          const netoUnitario = (r.neto * (1 - proporcionGlobal)) / r.cantidad;
          if (costo > 0 && netoUnitario < costo - 0.01) {
            throw new BadRequestException(
              `«${r.item.nombre}» quedaría por debajo de su costo. Bajá el descuento o pedí autorización a un administrador.`,
            );
          }
        }
      }

      // ---- Pagos de contado: tienen que sumar el total ----
      const pagos = dto.pagos ?? [];
      if (dto.condicionPago === CondicionPago.CONTADO && total > 0) {
        const sumaPagos = redondear(pagos.reduce((s, p) => s + p.monto, 0));
        if (Math.abs(sumaPagos - total) > 0.009) {
          throw new BadRequestException(
            `Los pagos (₡${sumaPagos}) tienen que sumar el total de la factura (₡${total}).`,
          );
        }
        for (const p of pagos) {
          if (p.recibido !== undefined) {
            if (p.metodo !== MetodoPago.EFECTIVO) {
              throw new BadRequestException('Solo un pago en efectivo lleva «efectivo recibido».');
            }
            if (p.recibido + 0.009 < p.monto) {
              throw new BadRequestException('El efectivo recibido no puede ser menor que el monto del pago.');
            }
          }
        }
      }

      const hoy = fechaHoyCostaRica();
      const esCredito = dto.condicionPago === CondicionPago.CREDITO;
      const factura = facturaRepo.create({
        cliente,
        // Fechas de Costa Rica (el servidor corre en UTC: pasadas las
        // 6 p. m. locales ya sería "mañana").
        fechaEmision: hoy as unknown as Date,
        tipoVenta: dto.tipoVenta,
        condicionPago: dto.condicionPago,
        diasCredito: esCredito ? (dto.diasCredito ?? null) : null,
        fechaVencimiento:
          esCredito && dto.diasCredito
            ? (sumarDias(hoy, dto.diasCredito) as unknown as Date)
            : null,
        lineas,
        descuento: descuentoGlobal.toString(),
        motivoDescuento: descuentoTotal > 0 ? motivo : null,
        nota: dto.nota?.trim() || null,
        nombreCliente: dto.nombreCliente?.trim() || null,
        ubicacion,
        margenAcuario: margenAcuario > 0 ? redondear(margenAcuario).toString() : null,
        total: total.toString(),
        estadoCobro: EstadoCobroFactura.POR_COBRAR,
        creadoPor: { id: creadoPorId } as Factura['creadoPor'],
      });
      const guardada = await facturaRepo.save(factura);

      // Ganancia del acuario en una venta web: la pagamos después (cuenta por pagar a acuarios).
      if (margenAcuario > 0) {
        await this.contabilidadService.registrarAsiento(
          {
            descripcion: `Ganancia del acuario — factura ${numeroFactura(guardada.numeroConsecutivo)}`,
            origenTipo: 'factura_margen_acuario',
            origenId: guardada.id,
            lineas: [
              { codigoCuenta: '5500', debe: redondear(margenAcuario) },
              { codigoCuenta: '2110', haber: redondear(margenAcuario) },
            ],
          },
          manager,
        );
      }

      for (const salida of salidas) salida.facturaId = guardada.id;
      await movimientoRepo.save(salidas);

      // Sin asiento no hay factura: todo en la misma transacción. El ingreso
      // se asienta ya neto de descuentos (lo que de verdad se cobra).
      await this.contabilidadService.registrarVentaFactura(manager, {
        facturaId: guardada.id,
        numero: numeroFactura(guardada.numeroConsecutivo),
        total,
        costosPorCuenta,
      });

      // Contado: se cobra en el acto — cada pago y su asiento (Caja contra
      // Cuentas por cobrar) quedan en la misma transacción que la factura.
      if (dto.condicionPago === CondicionPago.CONTADO && total > 0) {
        const inicio = Date.now();
        for (const [i, p] of pagos.entries()) {
          await this.pagosService.registrarEnTransaccion(manager, {
            creadoEn: new Date(inicio + i),
            factura: guardada,
            monto: p.monto,
            metodo: p.metodo,
            referencia: p.referencia,
            recibido: p.recibido,
            usuarioId: creadoPorId,
          });
        }
      }

      return { id: guardada.id, descuentoTotal, motivo, pct };
    });

    const emitida = await this.buscar(facturaId.id);
    const numero = numeroFactura(emitida.numeroConsecutivo);
    const condicion =
      emitida.condicionPago === CondicionPago.CONTADO
        ? `contado (${[...new Set((dto.pagos ?? []).map((p) => METODO_PAGO_TEXTO[p.metodo] ?? p.metodo))].join(' + ') || 'sin pago'})`
        : `crédito a ${emitida.diasCredito} días`;
    const conDescuento =
      facturaId.descuentoTotal > 0
        ? `, con descuento de ${colonesExacto(facturaId.descuentoTotal)} (${facturaId.pct.toFixed(1)} %: ${facturaId.motivo})`
        : '';
    await this.actividad.registrar({
      usuarioId: creadoPorId,
      area: 'facturacion',
      accion: 'factura_crear',
      entidadTipo: 'factura',
      entidadId: emitida.id,
      entidadNombre: `Factura ${numero}`,
      descripcion: `Emitió la factura ${numero} a «${emitida.nombreCliente ? `${emitida.nombreCliente} (${emitida.cliente.nombre})` : emitida.cliente.nombre}» por ${colonesExacto(emitida.total)} (venta ${emitida.tipoVenta === TipoVenta.MAYOREO ? 'al por mayor' : 'al detalle'}), ${condicion}${conDescuento}.`,
    });
    return emitida;
  }

  async anular(id: string, usuarioId: string) {
    await this.dataSource.transaction(async (manager) => {
      const facturaRepo = manager.getRepository(Factura);
      const factura = await facturaRepo.findOne({
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!factura) throw new NotFoundException('Factura no encontrada.');
      if (factura.estadoCobro === EstadoCobroFactura.ANULADA) {
        throw new BadRequestException('Esa factura ya está anulada.');
      }
      if (Number(factura.devuelto) > 0) {
        throw new BadRequestException(
          'Esa factura tiene notas de crédito: ya no se puede anular. Devolvé el resto con otra nota de crédito.',
        );
      }

      const numero = numeroFactura(factura.numeroConsecutivo);
      // Una venta histórica no tiene movimientos de inventario: solo se reversan sus asientos.
      await this.anularFactura(manager, factura, numero, usuarioId);
      factura.estadoCobro = EstadoCobroFactura.ANULADA;
      await facturaRepo.save(factura);
    });

    const anulada = await this.buscar(id);
    const numero = numeroFactura(anulada.numeroConsecutivo);
    await this.actividad.registrar({
      usuarioId,
      area: 'facturacion',
      accion: 'factura_anular',
      entidadTipo: 'factura',
      entidadId: id,
      entidadNombre: `Factura ${numero}`,
      descripcion: `Anuló la factura ${numero} de «${anulada.cliente.nombre}» por ${colonesExacto(anulada.total)} (se reversaron sus asientos y la mercancía volvió al inventario).`,
    });
    return anulada;
  }

  // Anular = reversar todo lo que la factura asentó (cobro si lo hubo,
  // venta, costo) y devolver la mercancía al inventario por el mismo
  // camino por el que salió (mismos lotes), con movimientos de
  // devolución en el kardex.
  private async anularFactura(
    manager: EntityManager,
    factura: Factura,
    numero: string,
    usuarioId: string,
  ): Promise<void> {
    // Primero los cobros (si los hubo), luego la venta y el costo.
    await this.pagosService.anularPagosDeFactura(manager, factura);
    await this.contabilidadService.revertirAsiento(
      manager,
      'factura_venta',
      factura.id,
      `Anulación de venta — factura ${numero}`,
    );
    await this.contabilidadService.revertirAsiento(
      manager,
      'factura_costo',
      factura.id,
      `Anulación de costo de ventas — factura ${numero}`,
    );
    await this.contabilidadService.revertirAsiento(
      manager,
      'factura_margen_acuario',
      factura.id,
      `Anulación de ganancia del acuario — factura ${numero}`,
    );

    const movimientoRepo = manager.getRepository(MovimientoInventario);
    const salidas = await movimientoRepo.find({
      where: { facturaId: factura.id, tipo: TipoMovimiento.VENTA_FACTURA },
      relations: { item: true, lote: true, ubicacion: true },
    });
    const principal = await this.ubicaciones.resolver(null, manager);
    for (const salida of salidas) {
      const devuelve = -salida.cantidad;
      const ubicacion = salida.ubicacion ?? principal;
      await this.ubicaciones.aplicar(manager, salida.item.id, ubicacion.id, devuelve, {
        nombreItem: salida.item.nombre,
        nombreUbicacion: ubicacion.nombre,
      });
      salida.item.stock += devuelve;
      await manager.getRepository(InventarioItem).save(salida.item);

      if (salida.lote) {
        salida.lote.cantidadDisponible += devuelve;
        if (salida.lote.estado === EstadoLote.AGOTADO) {
          salida.lote.estado = EstadoLote.DISPONIBLE;
        }
        await manager.getRepository(Lote).save(salida.lote);
      }

      await movimientoRepo.save(
        movimientoRepo.create({
          item: salida.item,
          lote: salida.lote,
          ubicacion,
          tipo: TipoMovimiento.DEVOLUCION_VENTA,
          cantidad: devuelve,
          costoUnitario: salida.costoUnitario,
          facturaId: factura.id,
          creadoPor: { id: usuarioId } as MovimientoInventario['creadoPor'],
        }),
      );
    }
  }
}
