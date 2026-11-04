import { BadRequestException, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { CuentaContable, NaturalezaCuenta } from './cuenta-contable.entity.js';
import { AsientoContable } from './asiento-contable.entity.js';
import { LineaAsiento } from './linea-asiento.entity.js';
import { CATALOGO_CUENTAS_BASE } from './catalogo-cuentas.js';
import { TipoItem } from '../common/enums/tipo-item.enum.js';
import { TipoMovimiento } from '../common/enums/tipo-movimiento.enum.js';
import { OrigenLote } from '../common/enums/origen-lote.enum.js';

type LineaAsientoInput = { codigoCuenta: string; debe?: number; haber?: number };

@Injectable()
export class ContabilidadService implements OnModuleInit {
  private readonly logger = new Logger(ContabilidadService.name);

  constructor(
    @InjectRepository(CuentaContable)
    private readonly cuentaRepo: Repository<CuentaContable>,
    @InjectRepository(AsientoContable)
    private readonly asientoRepo: Repository<AsientoContable>,
    @InjectRepository(LineaAsiento)
    private readonly lineaRepo: Repository<LineaAsiento>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  // Siembra el catálogo de cuentas base y, en arranques posteriores,
  // agrega las cuentas nuevas que le falten (por código) sin tocar las
  // que ya existen — así el módulo nunca depende de que alguien recuerde
  // correr un script aparte, y una base ya en uso recibe las cuentas que
  // se sumen al catálogo.
  async onModuleInit() {
    const existentes = new Set((await this.cuentaRepo.find()).map((c) => c.codigo));
    const faltantes = CATALOGO_CUENTAS_BASE.filter((c) => !existentes.has(c.codigo));
    if (faltantes.length === 0) return;

    await this.cuentaRepo.save(this.cuentaRepo.create(faltantes));
    this.logger.log(`Catálogo de cuentas: ${faltantes.length} cuenta(s) agregada(s).`);
  }

  listarCuentas(): Promise<CuentaContable[]> {
    return this.cuentaRepo.find({ order: { codigo: 'ASC' } });
  }

  async listarAsientos(limite = 200): Promise<AsientoContable[]> {
    return this.asientoRepo.find({
      relations: { lineas: true },
      order: { fecha: 'DESC', creadoEn: 'DESC' },
      take: limite,
    });
  }

  // Saldo con signo "natural" de la cuenta: positivo cuando el saldo va
  // en el sentido esperado según su naturaleza (ej. un activo con saldo
  // deudor da positivo).
  async saldosPorCuenta(): Promise<Map<string, number>> {
    const lineas = await this.lineaRepo.find({ relations: { cuenta: true } });
    const saldos = new Map<string, number>();

    for (const linea of lineas) {
      const codigo = linea.cuenta.codigo;
      const debe = Number(linea.debe);
      const haber = Number(linea.haber);
      const delta =
        linea.cuenta.naturaleza === NaturalezaCuenta.DEUDORA
          ? debe - haber
          : haber - debe;
      saldos.set(codigo, (saldos.get(codigo) ?? 0) + delta);
    }

    return saldos;
  }

  // Con `manager` el asiento se guarda dentro de la transacción de quien
  // lo pide — así una operación (ej. una factura) y su asiento se guardan
  // juntos o no se guarda ninguno.
  async registrarAsiento(
    datos: {
      fecha?: Date;
      descripcion: string;
      origenTipo?: string;
      origenId?: string;
      lineas: LineaAsientoInput[];
    },
    manager?: EntityManager,
  ): Promise<AsientoContable> {
    const cuentaRepo = manager?.getRepository(CuentaContable) ?? this.cuentaRepo;
    const asientoRepo = manager?.getRepository(AsientoContable) ?? this.asientoRepo;
    const lineaRepo = manager?.getRepository(LineaAsiento) ?? this.lineaRepo;

    const totalDebe = datos.lineas.reduce((s, l) => s + (l.debe ?? 0), 0);
    const totalHaber = datos.lineas.reduce((s, l) => s + (l.haber ?? 0), 0);
    if (Math.abs(totalDebe - totalHaber) > 0.01) {
      throw new BadRequestException(
        `El asiento no cuadra: debe ${totalDebe} ≠ haber ${totalHaber} ("${datos.descripcion}").`,
      );
    }

    const cuentas = await Promise.all(
      datos.lineas.map((l) => this.obtenerCuenta(l.codigoCuenta, cuentaRepo)),
    );

    const asiento = asientoRepo.create({
      fecha: datos.fecha ?? new Date(),
      descripcion: datos.descripcion,
      origenTipo: datos.origenTipo ?? null,
      origenId: datos.origenId ?? null,
      lineas: datos.lineas.map((l, i) =>
        lineaRepo.create({
          cuenta: cuentas[i],
          debe: (l.debe ?? 0).toString(),
          haber: (l.haber ?? 0).toString(),
        }),
      ),
    });

    return asientoRepo.save(asiento);
  }

  private async obtenerCuenta(
    codigo: string,
    repo: Repository<CuentaContable> = this.cuentaRepo,
  ): Promise<CuentaContable> {
    const cuenta = await repo.findOneBy({ codigo });
    if (!cuenta) {
      throw new BadRequestException(
        `La cuenta contable ${codigo} no existe en el catálogo.`,
      );
    }
    return cuenta;
  }

  // 1310 (NIC 2) solo para lo que ya está listo para vender tal cual se
  // compró. 1320 (NIIF 41) para todo lo que todavía va a transformarse
  // biológicamente bajo nuestro control — ya sea porque nació acá
  // (producción propia) o porque se compró chico y se engorda acá.
  cuentaInventarioPara(
    tipoItem: TipoItem,
    origenLote: OrigenLote | null,
  ): string {
    if (tipoItem === TipoItem.PRODUCTO_GENERAL) return '1300';
    return origenLote === OrigenLote.COMPRA ? '1310' : '1320';
  }

  // Punto de entrada único desde Inventario: traduce un movimiento del
  // kardex a su asiento de partida doble, según el tipo de movimiento y
  // la clasificación NIC 2 / NIIF 41 del ítem o lote involucrado.
  //
  // Devuelve null (sin lanzar error) cuando el movimiento no trae un
  // valor de referencia con qué asentarlo — nunca debe bloquear una
  // operación de inventario (ej. registrar mortalidad) solo porque
  // todavía no se conoce el costo de ese ítem.
  async registrarMovimientoInventario(
    datos: {
      itemId: string;
      tipoItem: TipoItem;
      tipoMovimiento: TipoMovimiento;
      cantidad: number;
      valorUnitario: number | null;
      origenLote: OrigenLote | null;
      descripcion: string;
      movimientoInventarioId: string;
    },
    manager?: EntityManager,
  ): Promise<AsientoContable | null> {
    if (datos.valorUnitario == null || datos.valorUnitario <= 0) return null;

    const monto = Math.round(Math.abs(datos.cantidad) * datos.valorUnitario * 100) / 100;
    if (monto <= 0) return null;

    const cuentaInventario = this.cuentaInventarioPara(
      datos.tipoItem,
      datos.origenLote,
    );
    const base = {
      descripcion: datos.descripcion,
      origenTipo: 'movimiento_inventario',
      origenId: datos.movimientoInventarioId,
    };

    switch (datos.tipoMovimiento) {
      case TipoMovimiento.INGRESO_STOCK:
        return this.registrarAsiento(
          {
          ...base,
          lineas: [
            { codigoCuenta: cuentaInventario, debe: monto },
            { codigoCuenta: '2100', haber: monto },
          ],
          },
          manager,
        );

      case TipoMovimiento.INGRESO_LOTE:
        if (datos.origenLote === OrigenLote.PRODUCCION_PROPIA) {
          return this.registrarAsiento(
            {
            ...base,
            lineas: [
              { codigoCuenta: cuentaInventario, debe: monto },
              { codigoCuenta: '4100', haber: monto },
            ],
            },
            manager,
          );
        }
        return this.registrarAsiento(
          {
          ...base,
          lineas: [
            { codigoCuenta: cuentaInventario, debe: monto },
            { codigoCuenta: '2100', haber: monto },
          ],
          },
          manager,
        );

      case TipoMovimiento.MORTALIDAD:
        return this.registrarAsiento(
          {
          ...base,
          lineas: [
            { codigoCuenta: '5200', debe: monto },
            { codigoCuenta: cuentaInventario, haber: monto },
          ],
          },
          manager,
        );

      case TipoMovimiento.AJUSTE_MERMA:
        return this.registrarAsiento(
          {
          ...base,
          lineas: [
            { codigoCuenta: '5300', debe: monto },
            { codigoCuenta: cuentaInventario, haber: monto },
          ],
          },
          manager,
        );

      case TipoMovimiento.AJUSTE_CONTEO:
        return datos.cantidad > 0
          ? this.registrarAsiento(
              {
              ...base,
              lineas: [
                { codigoCuenta: cuentaInventario, debe: monto },
                { codigoCuenta: '4200', haber: monto },
              ],
              },
              manager,
            )
          : this.registrarAsiento(
              {
              ...base,
              lineas: [
                { codigoCuenta: '5300', debe: monto },
                { codigoCuenta: cuentaInventario, haber: monto },
              ],
              },
              manager,
            );

      default:
        // VENTA_POS / VENTA_WEB / DEVOLUCION_VENTA: todavía no existen
        // POS ni carrito — se conecta cuando se construyan.
        return null;
    }
  }

  // ---- Facturación ----
  // Una factura genera, en la misma transacción que ella: el asiento de
  // venta (cuenta por cobrar contra ventas) y, si se conoce el costo de lo
  // vendido, el de costo de ventas contra inventario. El cobro y las
  // anulaciones también pasan por acá — Facturación no lleva saldos
  // propios, solo el estado para mostrarlo.

  async registrarVentaFactura(
    manager: EntityManager,
    datos: {
      facturaId: string;
      numero: string;
      total: number;
      // monto de costo por cuenta de inventario (1300 / 1310 / 1320)
      costosPorCuenta: Map<string, number>;
      // Solo para ventas históricas: el asiento lleva la fecha original.
      fecha?: Date;
    },
  ): Promise<void> {
    await this.registrarAsiento(
      {
        fecha: datos.fecha,
        descripcion: `Venta — factura ${datos.numero}`,
        origenTipo: 'factura_venta',
        origenId: datos.facturaId,
        lineas: [
          { codigoCuenta: '1200', debe: datos.total },
          { codigoCuenta: '4000', haber: datos.total },
        ],
      },
      manager,
    );

    // Solo se asienta el costo cuando se conoce (> 0): un ítem sin costo
    // cargado no genera costo de ventas hasta que se le registre valor.
    const costos = [...datos.costosPorCuenta].filter(([, monto]) => monto > 0);
    if (costos.length === 0) return;
    const totalCosto = costos.reduce((sum, [, monto]) => sum + monto, 0);
    await this.registrarAsiento(
      {
        descripcion: `Costo de ventas — factura ${datos.numero}`,
        origenTipo: 'factura_costo',
        origenId: datos.facturaId,
        lineas: [
          { codigoCuenta: '5100', debe: Math.round(totalCosto * 100) / 100 },
          ...costos.map(([cuenta, monto]) => ({
            codigoCuenta: cuenta,
            haber: Math.round(monto * 100) / 100,
          })),
        ],
      },
      manager,
    );
  }

  // Nota de crédito: reversa, por lo devuelto, la venta (Ventas contra Cuentas
  // por cobrar) y, si se conoce el costo de la mercancía que volvió al
  // inventario, el costo de ventas (Inventario contra Costo de ventas).
  async registrarNotaCredito(
    manager: EntityManager,
    datos: {
      notaCreditoId: string;
      numero: string;
      facturaNumero: string;
      total: number;
      costosPorCuenta: Map<string, number>;
    },
  ): Promise<void> {
    if (datos.total > 0) {
      await this.registrarAsiento(
        {
          descripcion: `Nota de crédito ${datos.numero} — factura ${datos.facturaNumero}`,
          origenTipo: 'nota_credito_venta',
          origenId: datos.notaCreditoId,
          lineas: [
            { codigoCuenta: '4000', debe: datos.total },
            { codigoCuenta: '1200', haber: datos.total },
          ],
        },
        manager,
      );
    }
    const costos = [...datos.costosPorCuenta].filter(([, monto]) => monto > 0);
    if (costos.length === 0) return;
    const totalCosto = costos.reduce((sum, [, monto]) => sum + monto, 0);
    await this.registrarAsiento(
      {
        descripcion: `Costo devuelto — nota de crédito ${datos.numero}`,
        origenTipo: 'nota_credito_costo',
        origenId: datos.notaCreditoId,
        lineas: [
          ...costos.map(([cuenta, monto]) => ({
            codigoCuenta: cuenta,
            debe: Math.round(monto * 100) / 100,
          })),
          { codigoCuenta: '5100', haber: Math.round(totalCosto * 100) / 100 },
        ],
      },
      manager,
    );
  }

  // Devolución de dinero al cliente: el contrario de un cobro (Cuentas por
  // cobrar contra Caja y bancos). Su origen es el pago negativo que lo registra.
  registrarReembolso(
    manager: EntityManager,
    datos: { pagoId: string; numeroFactura: string; monto: number },
  ): Promise<AsientoContable> {
    return this.registrarAsiento(
      {
        descripcion: `Reembolso — factura ${datos.numeroFactura}`,
        origenTipo: 'pago_cobro',
        origenId: datos.pagoId,
        lineas: [
          { codigoCuenta: '1200', debe: datos.monto },
          { codigoCuenta: '1100', haber: datos.monto },
        ],
      },
      manager,
    );
  }

  // Un cobro (total o abono): el dinero entra a Caja y bancos (1100) y
  // sale de Cuentas por cobrar (1200). El origen es el pago, no la factura.
  registrarPagoCobro(
    manager: EntityManager,
    datos: { pagoId: string; numeroFactura: string; monto: number; fecha?: Date },
  ): Promise<AsientoContable> {
    return this.registrarAsiento(
      {
        fecha: datos.fecha,
        descripcion: `Cobro — factura ${datos.numeroFactura}`,
        origenTipo: 'pago_cobro',
        origenId: datos.pagoId,
        lineas: [
          { codigoCuenta: '1100', debe: datos.monto },
          { codigoCuenta: '1200', haber: datos.monto },
        ],
      },
      manager,
    );
  }

  // Los asientos no se editan ni se borran: corregir es asentar lo
  // contrario. Toma el asiento más reciente de ese origen y lo invierte
  // (debe ↔ haber). Devuelve null si no había ninguno.
  async revertirAsiento(
    manager: EntityManager,
    origenTipo: string,
    origenId: string,
    descripcion: string,
  ): Promise<AsientoContable | null> {
    const original = await manager.getRepository(AsientoContable).findOne({
      where: { origenTipo, origenId },
      relations: { lineas: true },
      order: { creadoEn: 'DESC' },
    });
    if (!original) return null;

    return this.registrarAsiento(
      {
        descripcion,
        origenTipo: `${origenTipo}_reversa`,
        origenId,
        lineas: original.lineas.map((l) => ({
          codigoCuenta: l.cuenta.codigo,
          debe: Number(l.haber),
          haber: Number(l.debe),
        })),
      },
      manager,
    );
  }

  // Ventas de hoy / de ayer y saldo por cobrar — todo leído del mayor,
  // no de las facturas. "Hoy" en hora de Costa Rica.
  async resumenVentas(): Promise<{
    ventasHoy: number;
    ventasAyer: number;
    porCobrar: number;
  }> {
    const [fila] = (await this.dataSource.query(`
      SELECT
        COALESCE(SUM(l.haber - l.debe) FILTER (
          WHERE c.codigo = '4000'
            AND (a.fecha AT TIME ZONE 'America/Costa_Rica')::date
                = (now() AT TIME ZONE 'America/Costa_Rica')::date), 0) AS hoy,
        COALESCE(SUM(l.haber - l.debe) FILTER (
          WHERE c.codigo = '4000'
            AND (a.fecha AT TIME ZONE 'America/Costa_Rica')::date
                = (now() AT TIME ZONE 'America/Costa_Rica')::date - 1), 0) AS ayer,
        COALESCE(SUM(l.debe - l.haber) FILTER (WHERE c.codigo = '1200'), 0) AS por_cobrar
      FROM lineas_asiento l
      JOIN asientos_contables a ON a.id = l.asiento_id
      JOIN cuentas_contables c ON c.id = l.cuenta_id
    `)) as { hoy: string; ayer: string; por_cobrar: string }[];
    return {
      ventasHoy: Number(fila.hoy),
      ventasAyer: Number(fila.ayer),
      porCobrar: Number(fila.por_cobrar),
    };
  }

  // Libro mayor de UNA cuenta: todos sus movimientos en orden con el
  // saldo corrido (positivo en el sentido natural de la cuenta).
  async mayorDeCuenta(codigo: string) {
    const cuenta = await this.cuentaRepo.findOneBy({ codigo });
    if (!cuenta) throw new BadRequestException(`La cuenta ${codigo} no existe.`);

    const lineas = await this.lineaRepo
      .createQueryBuilder('l')
      .innerJoinAndSelect('l.asiento', 'a')
      .innerJoin('l.cuenta', 'c')
      .where('c.codigo = :codigo', { codigo })
      .orderBy('a.fecha', 'ASC')
      .addOrderBy('a.creadoEn', 'ASC')
      .getMany();

    let saldo = 0;
    const movimientos = lineas.map((l) => {
      const debe = Number(l.debe);
      const haber = Number(l.haber);
      saldo += cuenta.naturaleza === NaturalezaCuenta.DEUDORA ? debe - haber : haber - debe;
      return {
        asientoId: l.asiento.id,
        fecha: l.asiento.fecha,
        descripcion: l.asiento.descripcion,
        debe,
        haber,
        saldo: Math.round(saldo * 100) / 100,
      };
    });

    return {
      cuenta: {
        codigo: cuenta.codigo,
        nombre: cuenta.nombre,
        tipo: cuenta.tipo,
        naturaleza: cuenta.naturaleza,
      },
      movimientos,
      saldo: Math.round(saldo * 100) / 100,
    };
  }

  // Productos con el mayoreo igual al detalle (precio sin definir bien): los
  // mismos que cuenta `control().productosDetalleIgualMayoreo`.
  productosPendientesDePrecio() {
    return this.dataSource.query(`
      SELECT id, nombre, codigo, stock,
             precio_detalle AS "precioDetalle", precio_mayoreo AS "precioMayoreo", costo_unitario AS "costoUnitario"
      FROM inventario_items
      WHERE precio_detalle = precio_mayoreo AND precio_mayoreo > 0
      ORDER BY nombre ASC
    `) as Promise<
      {
        id: string;
        nombre: string;
        codigo: string | null;
        stock: number;
        precioDetalle: string;
        precioMayoreo: string;
        costoUnitario: string | null;
      }[]
    >;
  }

  // Control de integridad: qué quedó fuera del mayor o sin respaldo.
  async control() {
    const sinAsiento = (await this.dataSource.query(`
      SELECT m.tipo, COUNT(*)::int AS cantidad
      FROM movimientos_inventario m
      WHERE m.tipo IN ('ingreso_lote','ingreso_stock','mortalidad','ajuste_merma','ajuste_conteo')
        AND NOT EXISTS (SELECT 1 FROM asientos_contables a WHERE a.origen_id = m.id)
      GROUP BY m.tipo ORDER BY m.tipo
    `)) as { tipo: string; cantidad: number }[];

    // Asientos cuyo origen ya no existe y que no fueron reversados.
    const [sinOrigen] = (await this.dataSource.query(`
      SELECT COUNT(*)::int AS n FROM asientos_contables a
      WHERE a.origen_tipo IS NOT NULL AND a.origen_tipo NOT LIKE '%\\_reversa'
        AND NOT EXISTS (SELECT 1 FROM asientos_contables r
                        WHERE r.origen_id = a.origen_id AND r.origen_tipo = a.origen_tipo || '_reversa')
        AND NOT EXISTS (SELECT 1 FROM asientos_contables r
                        WHERE r.origen_tipo = 'reversa_manual' AND r.origen_id = a.id)
        AND (
          (a.origen_tipo = 'movimiento_inventario'
            AND NOT EXISTS (SELECT 1 FROM movimientos_inventario m WHERE m.id = a.origen_id))
          OR (a.origen_tipo LIKE 'factura\\_%'
            AND NOT EXISTS (SELECT 1 FROM facturas f WHERE f.id = a.origen_id))
          OR (a.origen_tipo = 'pago_cobro'
            AND NOT EXISTS (SELECT 1 FROM pagos p WHERE p.id = a.origen_id))
          OR (a.origen_tipo LIKE 'nota\\_credito\\_%'
            AND NOT EXISTS (SELECT 1 FROM notas_credito n WHERE n.id = a.origen_id))
        )
    `)) as { n: number }[];

    const [totales] = (await this.dataSource.query(`
      SELECT COALESCE(SUM(debe),0) AS debe, COALESCE(SUM(haber),0) AS haber FROM lineas_asiento
    `)) as { debe: string; haber: string }[];
    const [descuadrados] = (await this.dataSource.query(`
      SELECT COUNT(*)::int AS n FROM (
        SELECT asiento_id FROM lineas_asiento GROUP BY asiento_id
        HAVING ABS(SUM(debe) - SUM(haber)) > 0.01) x
    `)) as { n: number }[];

    // Productos con el precio al detalle igual al de mayoreo: casi siempre
    // un valor provisional (ver la nota en la pantalla de Contabilidad).
    const [provisionales] = (await this.dataSource.query(`
      SELECT COUNT(*)::int AS n FROM inventario_items
      WHERE precio_detalle = precio_mayoreo AND precio_mayoreo > 0
    `)) as { n: number }[];

    const totalDebe = Number(totales.debe);
    const totalHaber = Number(totales.haber);
    return {
      productosDetalleIgualMayoreo: provisionales.n,
      movimientosSinAsiento: sinAsiento,
      asientosSinOrigen: sinOrigen.n,
      asientosDescuadrados: descuadrados.n,
      totalDebe,
      totalHaber,
      cuadra: Math.abs(totalDebe - totalHaber) < 0.01 && descuadrados.n === 0,
    };
  }

  // ---- Correcciones (administrador del sistema) ----
  // Reglas estándar de cualquier sistema contable:
  //  - Lo asentado NUNCA se edita ni se borra: se corrige con un asiento de
  //    ajuste o una reversa, siempre con su motivo, y queda en la bitácora.
  //  - Las cuentas de control (cuentas por cobrar e inventarios) no admiten
  //    asientos manuales: su saldo sale de las facturas, pagos y movimientos
  //    de inventario, y se corrigen desde esos documentos.
  //  - Un asiento generado por un documento vigente (factura, pago,
  //    movimiento) se corrige anulando ese documento, no a mano.

  static readonly CUENTAS_DE_CONTROL = ['1200', '1300', '1310', '1320'];

  async registrarAjusteManual(datos: {
    motivo: string;
    lineas: { codigoCuenta: string; debe?: number; haber?: number }[];
  }): Promise<AsientoContable> {
    const motivo = datos.motivo.trim();
    if (motivo.length < 10) {
      throw new BadRequestException('Explicá el motivo del ajuste (al menos 10 caracteres).');
    }
    if (datos.lineas.length < 2 || datos.lineas.length > 10) {
      throw new BadRequestException('Un ajuste necesita entre 2 y 10 líneas.');
    }
    for (const l of datos.lineas) {
      const debe = l.debe ?? 0;
      const haber = l.haber ?? 0;
      if (debe < 0 || haber < 0 || (debe > 0) === (haber > 0)) {
        throw new BadRequestException(
          'Cada línea debe tener un monto en el debe o en el haber (uno solo, mayor a 0).',
        );
      }
      if (ContabilidadService.CUENTAS_DE_CONTROL.includes(l.codigoCuenta)) {
        throw new BadRequestException(
          `La cuenta ${l.codigoCuenta} es una cuenta de control: su saldo sale de facturas, pagos e inventario y no admite asientos manuales.`,
        );
      }
      const cuenta = await this.cuentaRepo.findOneBy({ codigo: l.codigoCuenta });
      if (!cuenta || !cuenta.activa) {
        throw new BadRequestException(`La cuenta ${l.codigoCuenta} no existe o está inactiva.`);
      }
    }
    return this.registrarAsiento({
      descripcion: `Ajuste manual: ${motivo}`.slice(0, 240),
      origenTipo: 'ajuste_manual',
      lineas: datos.lineas,
    });
  }

  // Por qué un asiento no se puede reversar a mano (o null si sí se puede).
  private async razonNoReversible(
    asiento: AsientoContable,
    reversados: Set<string>,
    docExiste: (tipo: string, id: string) => boolean,
  ): Promise<string | null> {
    const tipo = asiento.origenTipo;
    if (tipo === 'reversa_manual' || (tipo ?? '').endsWith('_reversa')) {
      return 'Es una reversa; no se reversa una reversa.';
    }
    if (reversados.has(asiento.id)) return 'Ya fue reversado.';
    if (tipo === null || tipo === 'ajuste_manual') return null;
    if (asiento.origenId && !docExiste(tipo, asiento.origenId)) return null; // huérfano
    const doc =
      tipo === 'movimiento_inventario'
        ? 'el movimiento de inventario'
        : tipo.startsWith('factura_')
          ? 'la factura'
          : tipo === 'pago_cobro'
            ? 'el pago'
            : tipo.startsWith('nota_credito')
              ? 'la nota de crédito'
              : 'el documento de origen';
    return `Lo generó ${doc} vigente: se corrige anulando o ajustando ese documento, no a mano.`;
  }

  private async existenciaDeOrigenes(asientos: AsientoContable[]) {
    const ids = (tipos: (t: string) => boolean) =>
      asientos.filter((a) => a.origenId && a.origenTipo && tipos(a.origenTipo)).map((a) => a.origenId!);
    const consultar = async (tabla: string, lista: string[]) => {
      if (lista.length === 0) return new Set<string>();
      const filas = (await this.dataSource.query(`SELECT id FROM ${tabla} WHERE id = ANY($1::uuid[])`, [
        lista,
      ])) as { id: string }[];
      return new Set(filas.map((f) => f.id));
    };
    const [mov, fac, pag, nc] = await Promise.all([
      consultar('movimientos_inventario', ids((t) => t === 'movimiento_inventario')),
      consultar('facturas', ids((t) => t.startsWith('factura_'))),
      consultar('pagos', ids((t) => t === 'pago_cobro')),
      consultar('notas_credito', ids((t) => t.startsWith('nota_credito'))),
    ]);
    return (tipo: string, id: string) =>
      tipo === 'movimiento_inventario'
        ? mov.has(id)
        : tipo === 'pago_cobro'
          ? pag.has(id)
          : tipo.startsWith('nota_credito')
            ? nc.has(id)
            : fac.has(id);
  }

  // De estos asientos, cuáles ya fueron reversados: por una reversa manual
  // (origen = el asiento) o por la reversa automática de su documento
  // (mismo origen, tipo "<tipo>_reversa"), que es como se reversaron los
  // asientos de facturas, pagos y los huérfanos corregidos por SQL.
  private async idsReversados(ids: string[], manager?: EntityManager): Promise<Set<string>> {
    if (ids.length === 0) return new Set();
    const filas = (await (manager ?? this.dataSource).query(
      `SELECT a.id FROM asientos_contables a
       WHERE a.id = ANY($1::uuid[]) AND EXISTS (
         SELECT 1 FROM asientos_contables r
         WHERE (r.origen_tipo = 'reversa_manual' AND r.origen_id = a.id)
            OR (a.origen_id IS NOT NULL AND a.origen_tipo IS NOT NULL
                AND r.origen_id = a.origen_id AND r.origen_tipo = a.origen_tipo || '_reversa'))`,
      [ids],
    )) as { id: string }[];
    return new Set(filas.map((f) => f.id));
  }

  // Lista de asientos con su estado: reversado o no, y si se puede reversar.
  async listarAsientosConEstado(limite = 200) {
    const asientos = await this.listarAsientos(limite);
    const reversados = await this.idsReversados(asientos.map((a) => a.id));
    const docExiste = await this.existenciaDeOrigenes(asientos);
    return Promise.all(
      asientos.map(async (a) => {
        const razon = await this.razonNoReversible(a, reversados, docExiste);
        return { ...a, reversado: reversados.has(a.id), reversible: razon === null, razonNoReversible: razon };
      }),
    );
  }

  async reversarAsiento(id: string, motivo: string): Promise<AsientoContable> {
    const razon = motivo.trim();
    if (razon.length < 10) {
      throw new BadRequestException('Explicá el motivo de la reversa (al menos 10 caracteres).');
    }
    return this.dataSource.transaction(async (manager) => {
      const asiento = await manager.getRepository(AsientoContable).findOne({
        where: { id },
        relations: { lineas: true },
      });
      if (!asiento) throw new BadRequestException('El asiento no existe.');
      const reversados = await this.idsReversados([id], manager);
      const docExiste = await this.existenciaDeOrigenes([asiento]);
      const noPuede = await this.razonNoReversible(asiento, reversados, docExiste);
      if (noPuede) throw new BadRequestException(noPuede);

      return this.registrarAsiento(
        {
          descripcion: `Reversa de «${asiento.descripcion}»: ${razon}`.slice(0, 240),
          origenTipo: 'reversa_manual',
          origenId: id,
          lineas: asiento.lineas.map((l) => ({
            codigoCuenta: l.cuenta.codigo,
            debe: Number(l.haber),
            haber: Number(l.debe),
          })),
        },
        manager,
      );
    });
  }
}
