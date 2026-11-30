import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { VentaConsignacion } from './venta-consignacion.entity.js';
import { InventarioItem } from '../inventario/inventario-item.entity.js';
import { MovimientoInventario } from '../inventario/movimiento-inventario.entity.js';
import { UbicacionesService } from '../inventario/ubicaciones.service.js';
import { ContabilidadService } from '../contabilidad/contabilidad.service.js';
import { ActividadService } from '../actividad/actividad.service.js';
import { TipoUbicacion } from '../common/enums/tipo-ubicacion.enum.js';
import { TipoItem } from '../common/enums/tipo-item.enum.js';
import { TipoMovimiento } from '../common/enums/tipo-movimiento.enum.js';
import { fechaHoyCostaRica } from '../common/util/fecha.js';
import { redondear } from '../common/util/numero.js';
import { colonesExacto as colones } from '../common/util/formato.js';
import type { RegistrarVentaConsignacionDto } from './dto/registrar-venta-consignacion.dto.js';

// Mercancía de Conejo Aquatics en consignación. Asientos (acordados):
//   venta:  Dr 1210 Cuentas por cobrar a acuarios / Cr 4000 Ventas  (precio de lista)
//   costo:  Dr 5100 Costo de ventas / Cr 1300 Inventario
// La comisión del acuario y el cobro se asientan al liquidar.
@Injectable()
export class ConsignacionService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly ubicaciones: UbicacionesService,
    private readonly contabilidad: ContabilidadService,
    private readonly actividad: ActividadService,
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

      const precio = Number(item.precioDetalle);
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

  // Un renglón por acuario: lo que vendió (en su local y por la web), lo que
  // tiene en existencia y la comisión acumulada según su porcentaje.
  resumen(): Promise<unknown[]> {
    return this.dataSource.query(`
      SELECT u.id, u.nombre, u.activa, u.direccion,
             u.porcentaje_comision AS "porcentajeComision",
             COALESCE((SELECT SUM(v.cantidad) FROM ventas_consignacion v
                       WHERE v.ubicacion_id = u.id AND NOT v.anulada), 0)::int AS "unidadesLocal",
             COALESCE((SELECT SUM(v.total) FROM ventas_consignacion v
                       WHERE v.ubicacion_id = u.id AND NOT v.anulada), 0) AS "ventasLocal",
             COALESCE((SELECT SUM(l.cantidad) FROM factura_lineas l JOIN facturas f ON f.id = l.factura_id
                       WHERE f.ubicacion_id = u.id AND f."estadoCobro" <> 'anulada' AND NOT f.historica), 0)::int AS "unidadesWeb",
             COALESCE((SELECT SUM(f.total - f.devuelto) FROM facturas f
                       WHERE f.ubicacion_id = u.id AND f."estadoCobro" <> 'anulada' AND NOT f.historica), 0) AS "ventasWeb",
             COALESCE((SELECT SUM(s.cantidad) FROM stock_ubicacion s WHERE s.ubicacion_id = u.id), 0)::int AS "enExistencia",
             COALESCE((SELECT SUM(s.cantidad * i.costo_unitario) FROM stock_ubicacion s
                       JOIN inventario_items i ON i.id = s.item_id
                       WHERE s.ubicacion_id = u.id AND i.costo_unitario IS NOT NULL), 0) AS "valorExistencia"
      FROM ubicaciones u
      WHERE u.tipo = 'consignataria'
      ORDER BY u.activa DESC, u.nombre ASC
    `);
  }
}
