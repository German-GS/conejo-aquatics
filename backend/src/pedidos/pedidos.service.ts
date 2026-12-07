import { BadRequestException, Injectable, NotFoundException, type OnApplicationBootstrap } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { PedidoWeb } from './pedido-web.entity.js';
import { PedidoWebLinea } from './pedido-web-linea.entity.js';
import { Cliente } from '../clientes/cliente.entity.js';
import { InventarioItem } from '../inventario/inventario-item.entity.js';
import { UbicacionesService } from '../inventario/ubicaciones.service.js';
import { FacturasService } from '../facturacion/facturas.service.js';
import { EstadoPedido } from '../common/enums/estado-pedido.enum.js';
import { TipoItem } from '../common/enums/tipo-item.enum.js';
import { TipoVenta } from '../common/enums/tipo-venta.enum.js';
import { CondicionPago } from '../common/enums/condicion-pago.enum.js';
import { TipoCliente } from '../common/enums/tipo-cliente.enum.js';
import { redondear } from '../common/util/numero.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.interface.js';
import type { CrearPedidoWebDto } from './dto/crear-pedido-web.dto.js';
import type { EntregarPedidoDto } from './dto/entregar-pedido.dto.js';
import { registrarEvento } from '../seguimiento/registrar-evento.js';
import { validarAvance, type Etapa } from '../seguimiento/etapas.js';
import type { UsuarioAutenticado as Usuario } from '../auth/usuario-autenticado.interface.js';

const ESTADOS_ACTIVOS = [EstadoPedido.PENDIENTE, EstadoPedido.LISTO];

// Pedidos de la tienda en línea. Un pedido aparta mercancía de su punto de retiro
// (no se descuenta hasta que se entrega). Al entregarlo se factura como cualquier venta.
@Injectable()
export class PedidosService implements OnApplicationBootstrap {
  constructor(
    @InjectRepository(PedidoWeb)
    private readonly pedidoRepo: Repository<PedidoWeb>,
    @InjectRepository(Cliente)
    private readonly clienteRepo: Repository<Cliente>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly ubicaciones: UbicacionesService,
    private readonly facturas: FacturasService,
  ) {}

  // Pedidos anteriores al seguimiento: se les asigna la etapa que les corresponde por su estado.
  async onApplicationBootstrap(): Promise<void> {
    await this.dataSource.query(
      `UPDATE pedidos_web SET
         etapa = CASE estado WHEN 'pendiente' THEN 'recibido' WHEN 'listo' THEN 'listo_envio'
                             WHEN 'entregado' THEN 'confirmado' ELSE 'cancelado' END,
         etapa_en = COALESCE(etapa_en, actualizado_en)
       WHERE etapa IS NULL`,
    );
  }

  // ---- Público (tienda en línea) ----

  puntosRetiro(): Promise<unknown[]> {
    return this.dataSource.query(
      `SELECT id, nombre, tipo, direccion, es_principal AS "esPrincipal" FROM ubicaciones WHERE activa ORDER BY es_principal DESC, nombre ASC`,
    );
  }

  // Lo que se puede pedir desde un punto: lo que hay menos lo que ya está apartado.
  async disponibilidad(ubicacionId: string): Promise<{ itemId: string; disponible: number }[]> {
    await this.ubicaciones.resolver(ubicacionId);
    return this.dataSource.query(
      `SELECT s.item_id AS "itemId", (s.cantidad - COALESCE(r.reservado, 0))::int AS disponible
       FROM stock_ubicacion s
       JOIN inventario_items i ON i.id = s.item_id AND i.tipo = 'producto_general'
       LEFT JOIN (
         SELECT l.item_id, SUM(l.cantidad)::int AS reservado
         FROM pedido_web_lineas l JOIN pedidos_web p ON p.id = l.pedido_id
         WHERE p.ubicacion_id = $1 AND p.estado IN ('pendiente', 'listo')
         GROUP BY l.item_id
       ) r ON r.item_id = s.item_id
       WHERE s.ubicacion_id = $1 AND (s.cantidad - COALESCE(r.reservado, 0)) > 0`,
      [ubicacionId],
    );
  }

  // Existencias de todos los puntos para armar el catálogo de una sola vez: el local principal con todos
  // sus productos, y los acuarios de consignación solo con lo que se puede retirar ahí.
  existencias(): Promise<{ itemId: string; ubicacionId: string; disponible: number }[]> {
    return this.dataSource.query(
      `SELECT s.item_id AS "itemId", s.ubicacion_id AS "ubicacionId",
              (s.cantidad - COALESCE(r.reservado, 0))::int AS disponible
       FROM stock_ubicacion s
       JOIN ubicaciones u ON u.id = s.ubicacion_id AND u.activa
       JOIN inventario_items i ON i.id = s.item_id AND i.tipo = 'producto_general'
       LEFT JOIN (
         SELECT l.item_id, p.ubicacion_id, SUM(l.cantidad)::int AS reservado
         FROM pedido_web_lineas l JOIN pedidos_web p ON p.id = l.pedido_id
         WHERE p.estado IN ('pendiente', 'listo')
         GROUP BY l.item_id, p.ubicacion_id
       ) r ON r.item_id = s.item_id AND r.ubicacion_id = s.ubicacion_id
       WHERE (s.cantidad - COALESCE(r.reservado, 0)) > 0
         AND (u.es_principal OR i.retiro_consignacion)`,
    );
  }

  // Un pedido por punto de retiro: lo del local en uno y, por ejemplo, la sal que se retira en Heredia en otro.
  // Todo en una sola transacción: o se crean todos o ninguno. El primero (el del punto por defecto) es el que
  // se devuelve como pedido principal; `pedidos` trae la lista completa.
  async crearPedido(dto: CrearPedidoWebDto): Promise<{
    id: string;
    numero: number;
    total: string;
    pedidos: { id: string; numero: number; total: string; ubicacion: string }[];
  }> {
    const guardados = await this.dataSource.transaction(async (manager) => {
      // Agrupa por punto de retiro (la línea sin punto va al del pedido). Si el mismo producto viene
      // repetido en un punto, se suma antes de validar el stock.
      const porPunto = new Map<string, Map<string, number>>();
      porPunto.set(dto.ubicacionId, new Map());
      for (const linea of dto.lineas) {
        const punto = linea.ubicacionId ?? dto.ubicacionId;
        const cantidades = porPunto.get(punto) ?? new Map<string, number>();
        cantidades.set(linea.itemId, (cantidades.get(linea.itemId) ?? 0) + linea.cantidad);
        porPunto.set(punto, cantidades);
      }

      const creados: PedidoWeb[] = [];
      for (const [puntoId, cantidades] of porPunto) {
        if (cantidades.size === 0) continue;
        const ubicacion = await this.ubicaciones.resolver(puntoId, manager);

        const lineas: PedidoWebLinea[] = [];
        let total = 0;
        for (const [itemId, cantidad] of cantidades) {
          const item = await manager.getRepository(InventarioItem).findOneBy({ id: itemId });
          if (!item) throw new NotFoundException('Uno de los productos ya no existe.');
          if (item.tipo !== TipoItem.PRODUCTO_GENERAL) {
            throw new BadRequestException(`«${item.nombre}» no se vende en línea por ahora: consultalo por WhatsApp.`);
          }
          if (!ubicacion.esPrincipal && !item.retiroConsignacion) {
            throw new BadRequestException(`«${item.nombre}» solo se retira en el local, no en ${ubicacion.nombre}.`);
          }
          const disponible = await this.disponibleEn(manager, itemId, ubicacion.id);
          if (cantidad > disponible) {
            throw new BadRequestException(
              disponible > 0
                ? `Solo quedan ${disponible} de «${item.nombre}» en ${ubicacion.nombre}.`
                : `«${item.nombre}» ya no está disponible en ${ubicacion.nombre}.`,
            );
          }
          const precio = Number(item.precioDetalle);
          const subtotal = redondear(precio * cantidad);
          total += subtotal;
          lineas.push(
            manager.getRepository(PedidoWebLinea).create({
              item,
              cantidad,
              precioUnitario: precio.toString(),
              subtotal: subtotal.toString(),
            }),
          );
        }

        const guardado = await manager.getRepository(PedidoWeb).save(
          manager.getRepository(PedidoWeb).create({
            ubicacion,
            nombre: dto.nombre.trim(),
            telefono: dto.telefono.trim(),
            email: dto.email?.trim().toLowerCase() || null,
            nota: dto.nota?.trim() || null,
            estado: EstadoPedido.PENDIENTE,
            etapa: 'recibido',
            etapaEn: new Date(),
            total: redondear(total).toString(),
            lineas,
          }),
        );
        await registrarEvento(manager, { tipo: 'web', pedidoId: guardado.id, desde: null, hasta: 'recibido' });
        creados.push(guardado);
      }
      return creados;
    });
    const [primero] = guardados;
    return {
      id: primero.id,
      numero: primero.numero,
      total: primero.total,
      pedidos: guardados.map((g) => ({
        id: g.id,
        numero: g.numero,
        total: g.total,
        ubicacion: g.ubicacion.nombre,
      })),
    };
  }

  // Lo que ve el cliente de su pedido (sin datos de contacto).
  async detallePublico(id: string) {
    const pedido = await this.pedidoRepo.findOne({
      where: { id },
      relations: { ubicacion: true, lineas: { item: true } },
    });
    if (!pedido) throw new NotFoundException('Pedido no encontrado.');
    return {
      id: pedido.id,
      numero: pedido.numero,
      estado: pedido.estado,
      etapa: pedido.etapa,
      total: pedido.total,
      creadoEn: pedido.creadoEn,
      ubicacion: { nombre: pedido.ubicacion.nombre, direccion: pedido.ubicacion.direccion },
      lineas: pedido.lineas.map((l) => ({
        nombre: l.item.nombre,
        cantidad: l.cantidad,
        precioUnitario: l.precioUnitario,
        subtotal: l.subtotal,
      })),
    };
  }

  // ---- Administración ----

  async listar(estado?: EstadoPedido) {
    const pedidos = await this.pedidoRepo.find({
      where: estado ? { estado } : {},
      relations: { ubicacion: true, lineas: { item: true }, factura: true },
      order: { creadoEn: 'DESC' },
      take: 200,
    });
    return pedidos.map((p) => ({
      id: p.id,
      numero: p.numero,
      estado: p.estado,
      etapa: p.etapa,
      etapaEn: p.etapaEn,
      total: p.total,
      nombre: p.nombre,
      telefono: p.telefono,
      email: p.email,
      nota: p.nota,
      creadoEn: p.creadoEn,
      ubicacion: { id: p.ubicacion.id, nombre: p.ubicacion.nombre, direccion: p.ubicacion.direccion },
      lineas: p.lineas.map((l) => ({
        itemId: l.item.id,
        nombre: l.item.nombre,
        cantidad: l.cantidad,
        precioUnitario: l.precioUnitario,
        subtotal: l.subtotal,
      })),
      factura: p.factura ? { id: p.factura.id, numeroConsecutivo: p.factura.numeroConsecutivo } : null,
    }));
  }

  async marcarListo(id: string, usuario?: Usuario): Promise<PedidoWeb> {
    const pedido = await this.buscarActivo(id);
    if (pedido.estado !== EstadoPedido.PENDIENTE) {
      throw new BadRequestException('Solo se marca como listo un pedido pendiente.');
    }
    return this.moverWeb(pedido, 'listo_envio', { estado: EstadoPedido.LISTO }, null, usuario?.nombre ?? null);
  }

  // Cancelar libera la mercancía apartada (deja de contar como reservada).
  async cancelar(id: string, usuario?: Usuario): Promise<PedidoWeb> {
    const pedido = await this.buscarActivo(id);
    return this.moverWeb(pedido, 'cancelado', { estado: EstadoPedido.CANCELADO }, null, usuario?.nombre ?? null);
  }

  // Avance por el tablero (recibido → preparación → listo → en camino → enviado).
  // «Listo para enviar» también marca el pedido listo, y con eso queda apartado para la entrega.
  async avanzarEtapaWeb(id: string, nueva: Etapa, nota: string | null, usuario: Usuario): Promise<PedidoWeb> {
    const pedido = await this.buscarActivo(id);
    validarAvance((pedido.etapa ?? 'recibido') as Etapa, nueva);
    const cambios = nueva === 'listo_envio' ? { estado: EstadoPedido.LISTO } : {};
    return this.moverWeb(pedido, nueva, cambios, nota, usuario.nombre);
  }

  // Entrega: factura el pedido como venta de contado en su punto de retiro y lo
  // deja como entregado. Si la factura falla (por ejemplo, otra venta tomó la
  // mercancía), el pedido queda como estaba.
  async entregar(id: string, dto: EntregarPedidoDto, usuario: UsuarioAutenticado) {
    const pedido = await this.pedidoRepo.findOne({
      where: { id },
      relations: { ubicacion: true, lineas: { item: true } },
    });
    if (!pedido) throw new NotFoundException('Pedido no encontrado.');
    if (!ESTADOS_ACTIVOS.includes(pedido.estado)) {
      throw new BadRequestException(`Este pedido está ${pedido.estado} y no se puede entregar.`);
    }

    const cliente = await this.clientePara(pedido);
    const factura = await this.facturas.crear(
      {
        clienteId: cliente.id,
        tipoVenta: TipoVenta.DETALLE,
        condicionPago: CondicionPago.CONTADO,
        pagos: [
          {
            metodo: dto.metodoPago,
            monto: Number(pedido.total),
            ...(dto.referencia?.trim() && { referencia: dto.referencia.trim() }),
          },
        ],
        ubicacionId: pedido.ubicacion.id,
        lineas: pedido.lineas.map((l) => ({ itemId: l.item.id, cantidad: l.cantidad })),
        nota: `Pedido en línea N.° ${pedido.numero}${pedido.nota ? ` — ${pedido.nota}` : ''}`.slice(0, 300),
      },
      usuario,
    );

    pedido.factura = { id: factura.id } as PedidoWeb['factura'];
    await this.moverWeb(pedido, 'confirmado', { estado: EstadoPedido.ENTREGADO }, `Entregado y facturado (factura ${factura.numeroConsecutivo ?? ''})`.trim(), usuario.nombre);
    return { pedido, factura };
  }

  // Cambia la etapa (y el estado, si corresponde) y deja el evento en el historial, todo en una transacción.
  private async moverWeb(
    pedido: PedidoWeb,
    hasta: Etapa,
    cambios: { estado?: EstadoPedido },
    nota: string | null,
    usuarioNombre: string | null,
  ): Promise<PedidoWeb> {
    const desde = (pedido.etapa ?? null) as Etapa | null;
    await this.pedidoRepo.manager.transaction(async (manager) => {
      pedido.etapa = hasta;
      pedido.etapaEn = new Date();
      if (cambios.estado) pedido.estado = cambios.estado;
      await manager.getRepository(PedidoWeb).save(pedido);
      await registrarEvento(manager, { tipo: 'web', pedidoId: pedido.id, desde, hasta, nota, usuarioNombre });
    });
    return pedido;
  }

  // ---- Auxiliares ----

  // Mercancía que se puede apartar en un punto: lo que hay menos lo ya apartado.
  // Bloquea la fila de existencias para que dos pedidos no tomen lo mismo a la vez.
  private async disponibleEn(manager: EntityManager, itemId: string, ubicacionId: string): Promise<number> {
    const [fila] = (await manager.query(
      `SELECT cantidad FROM stock_ubicacion WHERE item_id = $1 AND ubicacion_id = $2 FOR UPDATE`,
      [itemId, ubicacionId],
    )) as { cantidad: number }[];
    const [reserva] = (await manager.query(
      `SELECT COALESCE(SUM(l.cantidad), 0)::int AS n
       FROM pedido_web_lineas l JOIN pedidos_web p ON p.id = l.pedido_id
       WHERE l.item_id = $1 AND p.ubicacion_id = $2 AND p.estado IN ('pendiente', 'listo')`,
      [itemId, ubicacionId],
    )) as { n: number }[];
    return (fila ? Number(fila.cantidad) : 0) - Number(reserva.n);
  }

  private async buscarActivo(id: string): Promise<PedidoWeb> {
    const pedido = await this.pedidoRepo.findOneBy({ id });
    if (!pedido) throw new NotFoundException('Pedido no encontrado.');
    if (!ESTADOS_ACTIVOS.includes(pedido.estado)) {
      throw new BadRequestException(`Este pedido ya está ${pedido.estado}.`);
    }
    return pedido;
  }

  // Cliente de la factura: el que ya tiene ese teléfono, o uno nuevo con los datos del pedido.
  private async clientePara(pedido: PedidoWeb): Promise<Cliente> {
    const existente = await this.clienteRepo.findOneBy({ telefono: pedido.telefono });
    if (existente) return existente;
    const emailLibre = pedido.email && !(await this.clienteRepo.findOneBy({ email: pedido.email }));
    return this.clienteRepo.save(
      this.clienteRepo.create({
        nombre: pedido.nombre,
        telefono: pedido.telefono,
        email: emailLibre ? pedido.email : null,
        tipoCliente: TipoCliente.DETALLE,
        activo: true,
      }),
    );
  }
}
