import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { VentaConsignacion } from './venta-consignacion.entity.js';
import { InventarioItem } from '../inventario/inventario-item.entity.js';
import { MovimientoInventario } from '../inventario/movimiento-inventario.entity.js';
import { UbicacionesService } from '../inventario/ubicaciones.service.js';
import { ContabilidadService } from '../contabilidad/contabilidad.service.js';
import { ActividadService } from '../actividad/actividad.service.js';
import { InventarioService } from '../inventario/inventario.service.js';
import { MotivoAjuste } from '../inventario/dto/ajustar-stock.dto.js';
import { TipoUbicacion } from '../common/enums/tipo-ubicacion.enum.js';
import { TipoItem } from '../common/enums/tipo-item.enum.js';
import { TipoMovimiento } from '../common/enums/tipo-movimiento.enum.js';
import { fechaHoyCostaRica } from '../common/util/fecha.js';
import { redondear } from '../common/util/numero.js';
import { colonesExacto as colones } from '../common/util/formato.js';
import type { RegistrarVentaConsignacionDto } from './dto/registrar-venta-consignacion.dto.js';
import type { DatosLiquidacion } from './liquidacion-pdf.js';

// Asientos que pertenecen a un acuario: los suyos (cobros, pagos, compensaciones,
// faltantes), y los de sus ventas directas, ventas web (ganancia) y notas de crédito.
// Las reversas (…_reversa) cuentan igual que el original, así que las anulaciones cuadran.
const CTE_ASIENTOS_ACUARIO = `asientos_acuario AS (
  SELECT a.id, a.origen_tipo, a.fecha FROM asientos_contables a
  WHERE (a.origen_tipo IN ('cobro_acuario', 'pago_acuario', 'compensacion_acuario', 'faltante_acuario') AND a.origen_id = $1)
     OR (a.origen_tipo LIKE 'venta_consignacion%' AND a.origen_id IN (SELECT id FROM ventas_consignacion WHERE ubicacion_id = $1))
     OR (a.origen_tipo LIKE 'factura_margen_acuario%' AND a.origen_id IN (SELECT id FROM facturas WHERE ubicacion_id = $1))
     OR (a.origen_tipo LIKE 'nota_credito_margen_acuario%' AND a.origen_id IN
         (SELECT n.id FROM notas_credito n JOIN facturas f ON f.id = n.factura_id WHERE f.ubicacion_id = $1))
)`;
const FECHA_ASIENTO = `(aa.fecha AT TIME ZONE 'America/Costa_Rica')::date`;

// Saldos de un acuario: por cobrar (1210) y por pagar (2110), a una fecha de corte (o a hoy si es NULL).
function saldosSQL(refId: string, corte: string): string {
  return `(WITH ${CTE_ASIENTOS_ACUARIO.replace(/\$1/g, refId)}
    SELECT COALESCE(SUM(CASE WHEN c.codigo = '1210' THEN l.debe - l.haber END), 0) AS "porCobrar",
           COALESCE(SUM(CASE WHEN c.codigo = '2110' THEN l.haber - l.debe END), 0) AS "porPagar"
    FROM asientos_acuario aa
    JOIN lineas_asiento l ON l.asiento_id = aa.id
    JOIN cuentas_contables c ON c.id = l.cuenta_id
    WHERE ${corte} IS NULL OR ${FECHA_ASIENTO} <= ${corte})`;
}

export class ConsignacionService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly ubicaciones: UbicacionesService,
    private readonly contabilidad: ContabilidadService,
    private readonly actividad: ActividadService,
    private readonly inventario: InventarioService,
  ) {}

  async registrarVenta(dto: RegistrarVentaConsignacionDto, usuarioId: string): Promise<VentaConsignacion> {
    const { venta, descripcion } = await this.dataSource.transaction(async (manager) => {
      const ubicacion = await this.ubicaciones.resolver(dto.ubicacionId, manager);
      if (ubicacion.tipo !== TipoUbicacion.CONSIGNATARIA) {
        throw new BadRequestException(`«${ubicacion.nombre}» no es un acuario en consignación.`);
      }
      const itemRepo = manager.getRepository(InventarioItem);
      const item = await itemRepo.findOneBy({ id: dto.itemId });
      if (!item) throw new NotFoundException('Producto no encontrado.');
      if (item.tipo !== TipoItem.PRODUCTO_GENERAL) {
        throw new BadRequestException('Los animales vivos no se venden en consignación.');
      }

      await this.ubicaciones.aplicar(manager, item.id, ubicacion.id, -dto.cantidad, {
        nombreItem: item.nombre,
        nombreUbicacion: ubicacion.nombre,
      });

      if (item.precioAcuario == null) {
        throw new BadRequestException(
          `«${item.nombre}» no tiene precio para el acuario: cargalo en el producto antes de registrar ventas de ese producto.`,
        );
      }
      const precio = Number(item.precioAcuario);
      const total = redondear(precio * dto.cantidad);
      const costo = Number(item.costoUnitario ?? 0);
      const costoTotal = redondear(costo * dto.cantidad);

      item.stock -= dto.cantidad;
      await itemRepo.save(item);

      const ventaRepo = manager.getRepository(VentaConsignacion);
      const guardada = await ventaRepo.save(
        ventaRepo.create({
          ubicacion,
          item,
          cantidad: dto.cantidad,
          precioUnitario: precio.toString(),
          total: total.toString(),
          costoUnitario: costo > 0 ? costo.toString() : null,
          fechaVenta: fechaHoyCostaRica(),
          facturaAcuario: dto.facturaAcuario?.trim() || null,
          creadoPor: { id: usuarioId } as VentaConsignacion['creadoPor'],
        }),
      );

      await manager.getRepository(MovimientoInventario).save(
        manager.getRepository(MovimientoInventario).create({
          item,
          ubicacion,
          lote: null,
          tipo: TipoMovimiento.VENTA_CONSIGNACION,
          cantidad: -dto.cantidad,
          costoUnitario: costo > 0 ? costo.toString() : null,
          creadoPor: { id: usuarioId } as MovimientoInventario['creadoPor'],
        }),
      );

      const descripcionVenta = `Venta en consignación — ${ubicacion.nombre}: ${item.nombre} x${dto.cantidad}`;
      if (total > 0) {
        await this.contabilidad.registrarAsiento(
          {
            descripcion: descripcionVenta,
            origenTipo: 'venta_consignacion',
            origenId: guardada.id,
            lineas: [
              { codigoCuenta: '1210', debe: total },
              { codigoCuenta: '4000', haber: total },
            ],
          },
          manager,
        );
      }
      if (costoTotal > 0) {
        await this.contabilidad.registrarAsiento(
          {
            descripcion: `Costo de venta en consignación — ${ubicacion.nombre}: ${item.nombre} x${dto.cantidad}`,
            origenTipo: 'venta_consignacion_costo',
            origenId: guardada.id,
            lineas: [
              { codigoCuenta: '5100', debe: costoTotal },
              { codigoCuenta: this.contabilidad.cuentaInventarioPara(item.tipo, null), haber: costoTotal },
            ],
          },
          manager,
        );
      }
      return { venta: guardada, descripcion: descripcionVenta };
    });

    await this.actividad.registrar({
      usuarioId,
      area: 'inventario',
      accion: 'consignacion_venta',
      entidadTipo: 'ubicacion',
      entidadId: venta.id,
      entidadNombre: descripcion,
      descripcion: `${descripcion} por ${colones(Number(venta.total))}${venta.facturaAcuario ? ` (factura del acuario ${venta.facturaAcuario})` : ''}.`,
    });
    return venta;
  }

  async anularVenta(id: string, usuarioId: string): Promise<VentaConsignacion> {
    const venta = await this.dataSource.transaction(async (manager) => {
      const ventaRepo = manager.getRepository(VentaConsignacion);
      const venta = await ventaRepo.findOne({ where: { id }, relations: { ubicacion: true, item: true } });
      if (!venta) throw new NotFoundException('Venta no encontrada.');
      if (venta.anulada) throw new BadRequestException('Esa venta ya está anulada.');

      await this.ubicaciones.aplicar(manager, venta.item.id, venta.ubicacion.id, venta.cantidad, {
        nombreItem: venta.item.nombre,
        nombreUbicacion: venta.ubicacion.nombre,
      });
      venta.item.stock += venta.cantidad;
      await manager.getRepository(InventarioItem).save(venta.item);

      await manager.getRepository(MovimientoInventario).save(
        manager.getRepository(MovimientoInventario).create({
          item: venta.item,
          ubicacion: venta.ubicacion,
          lote: null,
          tipo: TipoMovimiento.DEVOLUCION_VENTA,
          cantidad: venta.cantidad,
          costoUnitario: venta.costoUnitario,
          creadoPor: { id: usuarioId } as MovimientoInventario['creadoPor'],
        }),
      );

      const motivo = `Anulación de venta en consignación — ${venta.ubicacion.nombre}`;
      await this.contabilidad.revertirAsiento(manager, 'venta_consignacion', venta.id, motivo);
      await this.contabilidad.revertirAsiento(manager, 'venta_consignacion_costo', venta.id, motivo);

      venta.anulada = true;
      return ventaRepo.save(venta);
    });

    await this.actividad.registrar({
      usuarioId,
      area: 'inventario',
      accion: 'consignacion_anular',
      entidadTipo: 'ubicacion',
      entidadId: venta.id,
      entidadNombre: venta.ubicacion?.nombre ?? null,
      descripcion: `Anuló una venta en consignación de ${venta.cantidad} unidades.`,
    });
    return venta;
  }

  listarVentas(ubicacionId?: string): Promise<unknown[]> {
    return this.dataSource.query(
      `SELECT v.id, v.cantidad, v.precio_unitario AS "precioUnitario", v.total, v.fecha_venta AS "fechaVenta",
              v.factura_acuario AS "facturaAcuario", v.anulada, v.creado_en AS "creadoEn",
              u.id AS "ubicacionId", u.nombre AS "ubicacionNombre",
              i.id AS "itemId", i.nombre AS "itemNombre", i.codigo AS "itemCodigo",
              us.nombre AS "creadoPorNombre"
       FROM ventas_consignacion v
       JOIN ubicaciones u ON u.id = v.ubicacion_id
       JOIN inventario_items i ON i.id = v.item_id
       LEFT JOIN usuarios us ON us.id = v.creado_por_id
       WHERE ($1::uuid IS NULL OR v.ubicacion_id = $1::uuid)
       ORDER BY v.creado_en DESC
       LIMIT 300`,
      [ubicacionId ?? null],
    );
  }

  // Un renglón por acuario: lo vendido, lo que tiene en existencia y los saldos
  // con él: por cobrar (ventas directas en su local) y por pagar (ganancia de sus
  // ventas web), descontando los cobros y pagos ya registrados.
  resumen(): Promise<unknown[]> {
    return this.dataSource.query(`
      SELECT u.id, u.nombre, u.activa, u.direccion,
             COALESCE((SELECT SUM(v.cantidad) FROM ventas_consignacion v
                       WHERE v.ubicacion_id = u.id AND NOT v.anulada), 0)::int AS "unidadesLocal",
             COALESCE((SELECT SUM(l.cantidad) FROM factura_lineas l JOIN facturas f ON f.id = l.factura_id
                       WHERE f.ubicacion_id = u.id AND f."estadoCobro" <> 'anulada' AND NOT f.historica), 0)::int AS "unidadesWeb",
             COALESCE((SELECT SUM(v.total) FROM ventas_consignacion v
                       WHERE v.ubicacion_id = u.id AND NOT v.anulada), 0) AS "ventasLocal",
             COALESCE((SELECT SUM(f.total - f.devuelto) FROM facturas f
                       WHERE f.ubicacion_id = u.id AND f."estadoCobro" <> 'anulada' AND NOT f.historica), 0) AS "ventasWeb",
             sal."porCobrar" AS "porCobrar",
             sal."porPagar" AS "porPagar",
             COALESCE((SELECT SUM(s.cantidad) FROM stock_ubicacion s WHERE s.ubicacion_id = u.id), 0)::int AS "enExistencia",
             COALESCE((SELECT SUM(s.cantidad * i.costo_unitario) FROM stock_ubicacion s
                       JOIN inventario_items i ON i.id = s.item_id
                       WHERE s.ubicacion_id = u.id AND i.costo_unitario IS NOT NULL), 0) AS "valorExistencia"
      FROM ubicaciones u
      LEFT JOIN LATERAL ${saldosSQL('u.id', 'NULL::date')} sal ON true
      WHERE u.tipo = 'consignataria'
      ORDER BY u.activa DESC, u.nombre ASC
    `);
  }

  // Cobro al acuario: nos paga lo que nos debe por sus ventas directas.
  async registrarCobro(ubicacionId: string, monto: number, usuarioId: string) {
    return this.movimientoConAcuario(ubicacionId, monto, usuarioId, 'cobro');
  }

  // Pago al acuario: le damos su ganancia de las ventas web.
  async registrarPago(ubicacionId: string, monto: number, usuarioId: string) {
    return this.movimientoConAcuario(ubicacionId, monto, usuarioId, 'pago');
  }

  private async movimientoConAcuario(
    ubicacionId: string,
    monto: number,
    usuarioId: string,
    tipo: 'cobro' | 'pago',
  ) {
    const ubicacion = await this.ubicaciones.buscar(ubicacionId);
    if (ubicacion.tipo !== TipoUbicacion.CONSIGNATARIA) {
      throw new BadRequestException(`«${ubicacion.nombre}» no es un acuario en consignación.`);
    }
    const monto2 = redondear(monto);
    if (!(monto2 > 0)) throw new BadRequestException('El monto tiene que ser mayor a 0.');

    await this.dataSource.transaction(async (manager) => {
      const [saldos] = (await manager.query(
        `SELECT sal."porCobrar", sal."porPagar" FROM ubicaciones u JOIN LATERAL ${saldosSQL('u.id', 'NULL::date')} sal ON true WHERE u.id = $1`,
        [ubicacionId],
      )) as { porCobrar: string; porPagar: string }[];
      const saldo = Number(tipo === 'cobro' ? saldos.porCobrar : saldos.porPagar);
      if (monto2 > saldo) {
        throw new BadRequestException(
          `${tipo === 'cobro' ? 'Solo nos debe' : 'Solo le debemos'} ${saldo.toFixed(2)} a ${ubicacion.nombre}.`,
        );
      }
      const cobro = tipo === 'cobro';
      await this.contabilidad.registrarAsiento(
        {
          descripcion: `${cobro ? 'Cobro a' : 'Pago a'} ${ubicacion.nombre}`,
          origenTipo: cobro ? 'cobro_acuario' : 'pago_acuario',
          origenId: ubicacion.id,
          lineas: cobro
            ? [
                { codigoCuenta: '1100', debe: monto2 },
                { codigoCuenta: '1210', haber: monto2 },
              ]
            : [
                { codigoCuenta: '2110', debe: monto2 },
                { codigoCuenta: '1100', haber: monto2 },
              ],
        },
        manager,
      );
    });

    await this.actividad.registrar({
      usuarioId,
      area: 'inventario',
      accion: tipo === 'cobro' ? 'consignacion_cobro' : 'consignacion_pago',
      entidadTipo: 'ubicacion',
      entidadId: ubicacion.id,
      entidadNombre: ubicacion.nombre,
      descripcion: `${tipo === 'cobro' ? 'Registró un cobro a' : 'Registró un pago a'} ${ubicacion.nombre} por ${colones(monto2)}.`,
    });
    return { ubicacionId, monto: monto2 };
  }

  // Conteo del acuario: por producto, lo que recibió, lo que se vendió (web y en su
  // local) y lo que hay según el sistema. Lo contado se compara con el sistema.
  async conteo(ubicacionId: string) {
    const ubicacion = await this.ubicaciones.buscar(ubicacionId);
    if (ubicacion.tipo !== TipoUbicacion.CONSIGNATARIA) {
      throw new BadRequestException(`«${ubicacion.nombre}» no es un acuario en consignación.`);
    }
    const filas = (await this.dataSource.query(
      `SELECT i.id AS "itemId", i.nombre, i.codigo,
              COALESCE(s.cantidad, 0)::int AS "enSistema",
              COALESCE((SELECT SUM(m.cantidad) FROM movimientos_inventario m
                        WHERE m.item_id = i.id AND m.ubicacion_id = $1
                          AND m.tipo IN ('traslado', 'ingreso_stock') AND m.cantidad > 0), 0)::int AS "recibido",
              COALESCE((SELECT SUM(l.cantidad) FROM factura_lineas l JOIN facturas f ON f.id = l.factura_id
                        WHERE l.item_id = i.id AND f.ubicacion_id = $1 AND f."estadoCobro" <> 'anulada'
                          AND NOT f.historica), 0)::int AS "vendidoWeb",
              COALESCE((SELECT SUM(v.cantidad) FROM ventas_consignacion v
                        WHERE v.item_id = i.id AND v.ubicacion_id = $1 AND NOT v.anulada), 0)::int AS "vendidoLocal",
              i.precio_acuario AS "precioAcuario"
       FROM inventario_items i
       LEFT JOIN stock_ubicacion s ON s.item_id = i.id AND s.ubicacion_id = $1
       WHERE i.tipo = 'producto_general'
         AND (COALESCE(s.cantidad, 0) <> 0
              OR EXISTS (SELECT 1 FROM movimientos_inventario m
                         WHERE m.item_id = i.id AND m.ubicacion_id = $1 AND m.tipo = 'traslado' AND m.cantidad > 0))
       ORDER BY i.nombre`,
      [ubicacionId],
    )) as unknown[];
    const [saldos] = (await this.dataSource.query(
      `SELECT sal."porCobrar", sal."porPagar" FROM ubicaciones u JOIN LATERAL ${saldosSQL('u.id', 'NULL::date')} sal ON true WHERE u.id = $1`,
      [ubicacionId],
    )) as { porCobrar: string; porPagar: string }[];
    return { ubicacion: { id: ubicacion.id, nombre: ubicacion.nombre }, lineas: filas, ...saldos };
  }

  // Aplica el conteo: cada diferencia con el sistema queda como ajuste (merma si faltó,
  // conteo si sobró), en la ubicación del acuario. Lo que faltó se le cobra al acuario a costo.
  async aplicarConteo(ubicacionId: string, lineas: { itemId: string; contado: number }[], usuarioId: string) {
    const ubicacion = await this.ubicaciones.buscar(ubicacionId);
    if (ubicacion.tipo !== TipoUbicacion.CONSIGNATARIA) {
      throw new BadRequestException(`«${ubicacion.nombre}» no es un acuario en consignación.`);
    }
    const ajustes: { itemId: string; diferencia: number }[] = [];
    for (const linea of lineas) {
      const enSistema = await this.dataSource.query(
        `SELECT COALESCE((SELECT cantidad FROM stock_ubicacion WHERE item_id = $1 AND ubicacion_id = $2), 0)::int AS n`,
        [linea.itemId, ubicacionId],
      ).then((r: { n: number }[]) => r[0].n);
      const diferencia = linea.contado - enSistema;
      if (diferencia === 0) continue;
      await this.inventario.ajustarStock(
        linea.itemId,
        { cantidad: diferencia, motivo: diferencia < 0 ? MotivoAjuste.MERMA : MotivoAjuste.CONTEO, ubicacionId },
        usuarioId,
      );
      if (diferencia < 0) {
        const costo = await this.dataSource
          .query(`SELECT costo_unitario AS c FROM inventario_items WHERE id = $1`, [linea.itemId])
          .then((r: { c: string | null }[]) => Number(r[0]?.c ?? 0));
        const monto = redondear(costo * -diferencia);
        if (monto > 0) {
          await this.contabilidad.registrarAsiento({
            descripcion: `Faltante cargado a ${ubicacion.nombre}`,
            origenTipo: 'faltante_acuario',
            origenId: ubicacion.id,
            lineas: [
              { codigoCuenta: '1210', debe: monto },
              { codigoCuenta: '5300', haber: monto },
            ],
          });
        }
      }
      ajustes.push({ itemId: linea.itemId, diferencia });
    }
    await this.actividad.registrar({
      usuarioId,
      area: 'inventario',
      accion: 'consignacion_conteo',
      entidadTipo: 'ubicacion',
      entidadId: ubicacion.id,
      entidadNombre: ubicacion.nombre,
      descripcion: `Conteo de ${ubicacion.nombre}: ${ajustes.length} producto(s) con diferencia.`,
    });
    return { ajustes: ajustes.length };
  }

  // Compensa lo que nos debe con lo que le debemos (sin mover dinero): reduce ambos saldos.
  async compensar(ubicacionId: string, usuarioId: string) {
    const ubicacion = await this.ubicaciones.buscar(ubicacionId);
    if (ubicacion.tipo !== TipoUbicacion.CONSIGNATARIA) {
      throw new BadRequestException(`«${ubicacion.nombre}» no es un acuario en consignación.`);
    }
    const compensado = await this.dataSource.transaction(async (manager) => {
      const [saldos] = (await manager.query(
        `SELECT sal."porCobrar", sal."porPagar" FROM ubicaciones u JOIN LATERAL ${saldosSQL('u.id', 'NULL::date')} sal ON true WHERE u.id = $1`,
        [ubicacionId],
      )) as { porCobrar: string; porPagar: string }[];
      const cobrar = Number(saldos.porCobrar);
      const pagar = Number(saldos.porPagar);
      const monto = redondear(Math.min(cobrar, pagar));
      if (!(monto > 0)) return 0;
      await this.contabilidad.registrarAsiento(
        {
          descripcion: `Compensación de saldos con ${ubicacion.nombre}`,
          origenTipo: 'compensacion_acuario',
          origenId: ubicacion.id,
          lineas: [
            { codigoCuenta: '2110', debe: monto },
            { codigoCuenta: '1210', haber: monto },
          ],
        },
        manager,
      );
      return monto;
    });
    await this.actividad.registrar({
      usuarioId,
      area: 'inventario',
      accion: 'consignacion_compensar',
      entidadTipo: 'ubicacion',
      entidadId: ubicacion.id,
      entidadNombre: ubicacion.nombre,
      descripcion: `Compensó saldos con ${ubicacion.nombre} por ${colones(compensado)}.`,
    });
    return { compensado };
  }

  // Datos del documento de liquidación de un acuario para un período: unidades por
  // producto (con su saldo de inicio y de cierre) y montos de cada movimiento de dinero.
  async datosLiquidacion(ubicacionId: string, desde?: string, hasta?: string): Promise<DatosLiquidacion> {
    const ubicacion = await this.ubicaciones.buscar(ubicacionId);
    if (ubicacion.tipo !== TipoUbicacion.CONSIGNATARIA) {
      throw new BadRequestException(`«${ubicacion.nombre}» no es un acuario en consignación.`);
    }
    const hoy = fechaHoyCostaRica();
    const fin = hasta ?? hoy;
    const inicio = desde ?? '1900-01-01';
    if (inicio > fin) throw new BadRequestException('La fecha de inicio es posterior a la de fin.');
    const diaAntes = (await this.dataSource.query(`SELECT ($1::date - 1)::text AS d`, [inicio]))[0].d as string;

    const [ini] = (await this.dataSource.query(
      `SELECT s."porCobrar", s."porPagar" FROM ${saldosSQL('$1::uuid', '$2::date')} s`,
      [ubicacionId, diaAntes],
    )) as { porCobrar: string; porPagar: string }[];
    const [cie] = (await this.dataSource.query(
      `SELECT s."porCobrar", s."porPagar" FROM ${saldosSQL('$1::uuid', '$2::date')} s`,
      [ubicacionId, fin],
    )) as { porCobrar: string; porPagar: string }[];

    // Movimientos de dinero del período, por tipo de asiento (las reversas restan).
    const asientos = (await this.dataSource.query(
      `WITH ${CTE_ASIENTOS_ACUARIO.replace(/\$1/g, '$1::uuid')}
       SELECT regexp_replace(aa.origen_tipo, '_reversa$', '') AS tipo, c.codigo,
              COALESCE(SUM(l.debe), 0) AS debe, COALESCE(SUM(l.haber), 0) AS haber
       FROM asientos_acuario aa
       JOIN lineas_asiento l ON l.asiento_id = aa.id
       JOIN cuentas_contables c ON c.id = l.cuenta_id
       WHERE c.codigo IN ('1210', '2110')
         AND ${FECHA_ASIENTO} BETWEEN $2::date AND $3::date
       GROUP BY 1, 2`,
      [ubicacionId, inicio, fin],
    )) as { tipo: string; codigo: string; debe: string; haber: string }[];
    const monto = (tipo: string, codigo: string, positivo: 'debe' | 'haber') => {
      const f = asientos.find((a) => a.tipo === tipo && a.codigo === codigo);
      if (!f) return 0;
      return redondear(positivo === 'debe' ? Number(f.debe) - Number(f.haber) : Number(f.haber) - Number(f.debe));
    };

    // Unidades por producto: abre, movimientos del período por tipo y cierre.
    const lineas = (await this.dataSource.query(
      `SELECT i.id AS "itemId", i.nombre, i.codigo,
              COALESCE(SUM(m.cantidad) FILTER (WHERE m.fd < $2::date), 0)::int AS abre,
              COALESCE(SUM(m.cantidad) FILTER (WHERE m.fd BETWEEN $2::date AND $3::date
                AND m.tipo IN ('traslado', 'ingreso_stock')), 0)::int AS recibido,
              COALESCE(-SUM(m.cantidad) FILTER (WHERE m.fd BETWEEN $2::date AND $3::date
                AND m.tipo = 'venta_factura'), 0)::int AS "vendidoWeb",
              COALESCE(-SUM(m.cantidad) FILTER (WHERE m.fd BETWEEN $2::date AND $3::date
                AND m.tipo = 'venta_consignacion'), 0)::int AS "vendidoLocal",
              COALESCE(SUM(m.cantidad) FILTER (WHERE m.fd BETWEEN $2::date AND $3::date
                AND m.tipo = 'devolucion_venta'), 0)::int AS devueltos,
              COALESCE(-SUM(m.cantidad) FILTER (WHERE m.fd BETWEEN $2::date AND $3::date
                AND m.tipo = 'ajuste_merma'), 0)::int AS mermas,
              COALESCE(SUM(m.cantidad) FILTER (WHERE m.fd BETWEEN $2::date AND $3::date
                AND m.tipo = 'ajuste_conteo'), 0)::int AS "ajustesConteo",
              COALESCE(SUM(m.cantidad) FILTER (WHERE m.fd <= $3::date), 0)::int AS cierre
       FROM (SELECT mv.*, (mv.creado_en AT TIME ZONE 'America/Costa_Rica')::date AS fd
             FROM movimientos_inventario mv WHERE mv.ubicacion_id = $1) m
       JOIN inventario_items i ON i.id = m.item_id
       GROUP BY i.id, i.nombre, i.codigo
       HAVING COALESCE(SUM(m.cantidad) FILTER (WHERE m.fd <= $3::date), 0) <> 0
           OR COALESCE(SUM(m.cantidad) FILTER (WHERE m.fd < $2::date), 0) <> 0
           OR COUNT(*) FILTER (WHERE m.fd BETWEEN $2::date AND $3::date) > 0
       ORDER BY i.nombre`,
      [ubicacionId, inicio, fin],
    )) as DatosLiquidacion['lineas'];

    const ventasLocal = monto('venta_consignacion', '1210', 'debe');
    const faltantes = monto('faltante_acuario', '1210', 'debe');
    const cobros = monto('cobro_acuario', '1210', 'haber');
    const gananciaWeb = monto('factura_margen_acuario', '2110', 'haber');
    const devolucionGanancia = monto('nota_credito_margen_acuario', '2110', 'debe');
    const pagos = monto('pago_acuario', '2110', 'debe');
    const compensado = monto('compensacion_acuario', '2110', 'debe');

    const neto = (s: { porCobrar: string; porPagar: string }) => redondear(Number(s.porCobrar) - Number(s.porPagar));
    return {
      ubicacion: { nombre: ubicacion.nombre, direccion: ubicacion.direccion },
      desde: desde ?? null,
      hasta: fin,
      lineas,
      saldoInicio: { porCobrar: ini.porCobrar, porPagar: ini.porPagar, neto: neto(ini) },
      saldoCierre: { porCobrar: cie.porCobrar, porPagar: cie.porPagar, neto: neto(cie) },
      movimientos: { ventasLocal, faltantes, cobros, gananciaWeb, devolucionGanancia, pagos, compensado },
    };
  }
}
