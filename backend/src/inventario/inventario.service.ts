import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, EntityManager, In, IsNull, Not, Repository } from 'typeorm';
import { InventarioItem } from './inventario-item.entity.js';
import { Lote } from './lote.entity.js';
import { MovimientoInventario } from './movimiento-inventario.entity.js';
import { Categoria } from '../catalogo/categoria.entity.js';
import { Marca } from '../catalogo/marca.entity.js';
import { Ubicacion } from './ubicacion.entity.js';
import { UbicacionesService } from './ubicaciones.service.js';
import { TipoItem } from '../common/enums/tipo-item.enum.js';
import { TipoUbicacion } from '../common/enums/tipo-ubicacion.enum.js';
import { EstadoLote } from '../common/enums/estado-lote.enum.js';
import { UnidadMedida } from '../common/enums/unidad-medida.enum.js';
import { TipoMovimiento } from '../common/enums/tipo-movimiento.enum.js';
import { StorageService } from '../common/storage/storage.service.js';
import { ContabilidadService } from '../contabilidad/contabilidad.service.js';
import { ActividadService, diferencias } from '../actividad/actividad.service.js';
import { colonesExacto as colones } from '../common/util/formato.js';
import type { CrearItemDto } from './dto/crear-item.dto.js';
import type { ActualizarItemDto } from './dto/actualizar-item.dto.js';
import type { ClasificarItemsDto } from './dto/clasificar-items.dto.js';
import type { IngresarLoteDto } from './dto/ingresar-lote.dto.js';
import type { IngresarStockDto } from './dto/ingresar-stock.dto.js';
import { MotivoAjuste, type AjustarStockDto } from './dto/ajustar-stock.dto.js';
import type { RegistrarMortalidadDto } from './dto/registrar-mortalidad.dto.js';
import type { TrasladoStockDto } from './dto/traslado-stock.dto.js';

// El precio al mayoreo (distribuidores) siempre tiene que ser MENOR que el
// precio al detalle (público). Igual o mayor no se acepta.
function verificarPrecios(detalle: number, mayoreo: number): void {
  if (mayoreo >= detalle) {
    throw new BadRequestException(
      'El precio al mayoreo debe ser menor que el precio al detalle.',
    );
  }
}

// La promoción al por mayor va completa o no va: «lleve N, regalan M» (o ninguna de las dos).
function promocionDe(lleve?: number | null, regalo?: number | null) {
  if (!lleve && !regalo) return { promoLleve: null, promoRegalo: null };
  if (!lleve || !regalo) {
    throw new BadRequestException('La promoción necesita las dos cantidades: cuántas lleva y cuántas se regalan.');
  }
  return { promoLleve: lleve, promoRegalo: regalo };
}

@Injectable()
export class InventarioService {
  constructor(
    @InjectRepository(InventarioItem)
    private readonly itemRepo: Repository<InventarioItem>,
    @InjectRepository(Lote)
    private readonly loteRepo: Repository<Lote>,
    @InjectRepository(MovimientoInventario)
    private readonly movimientoRepo: Repository<MovimientoInventario>,
    @InjectRepository(Categoria)
    private readonly categoriaRepo: Repository<Categoria>,
    @InjectRepository(Marca)
    private readonly marcaRepo: Repository<Marca>,
    private readonly contabilidadService: ContabilidadService,
    private readonly actividad: ActividadService,
    private readonly storage: StorageService,
    private readonly ubicaciones: UbicacionesService,
  ) {}

  // Campos de un producto que se siguen en la bitácora, ya en texto legible.
  private instantanea(item: InventarioItem): Record<string, string | null> {
    return {
      nombre: item.nombre,
      codigo: item.codigo,
      tipo: item.tipo === TipoItem.ANIMAL_VIVO ? 'Animal vivo' : 'Producto general',
      descripcion: item.descripcion,
      unidadMedida: item.unidadMedida,
      precioDetalle: colones(item.precioDetalle),
      precioMayoreo: colones(item.precioMayoreo),
      ventaMayoreo: item.ventaMayoreo ? 'Sí' : 'No',
      costoUnitario: item.costoUnitario != null ? colones(item.costoUnitario) : null,
      destacado: item.destacado ? 'Sí' : 'No',
      promocion: item.promoLleve && item.promoRegalo ? `Lleve ${item.promoLleve}, ${item.promoRegalo} gratis` : null,
      categoria: item.categoria?.nombre ?? null,
    };
  }

  listar(): Promise<InventarioItem[]> {
    return this.itemRepo.find({
      relations: { categoria: true, categoriasExtra: true, marca: true },
      order: { creadoEn: 'DESC' },
    });
  }

  // Para la página Catálogo del panel (bodeguero, vendedor, cualquiera
  // logueado) — a diferencia de listar(), NO expone costoUnitario ni
  // creadoPor: eso es información de inventario, no de catálogo, y
  // requiere inventario.ver aparte.
  listarCatalogo(): Promise<InventarioItem[]> {
    return this.itemRepo.find({
      relations: { categoria: true, categoriasExtra: true, marca: true },
      select: {
        id: true,
        nombre: true,
        codigo: true,
        tipo: true,
        unidadMedida: true,
        precioDetalle: true,
        precioMayoreo: true,
        ventaMayoreo: true,
        stock: true,
        imagenUrl: true,
        destacado: true,
        retiroConsignacion: true,
        promoLleve: true,
        promoRegalo: true,
        categoria: { id: true, nombre: true, slug: true },
        categoriasExtra: { id: true, nombre: true, slug: true },
        marca: { id: true, nombre: true, slug: true },
      },
      order: { nombre: 'ASC' },
    });
  }

  // Productos que dicen tener foto pero cuyo archivo ya no existe en el
  // almacenamiento (se ven como imagen rota). Los que nunca tuvieron
  // foto no entran acá.
  async fotosFaltantes(): Promise<{ id: string; nombre: string; codigo: string | null }[]> {
    const [items, existentes] = await Promise.all([
      this.itemRepo.find({
        where: { imagenUrl: Not(IsNull()) },
        select: { id: true, nombre: true, codigo: true, imagenUrl: true },
        order: { nombre: 'ASC' },
      }),
      this.storage.listarNombres(),
    ]);
    return items
      .filter((i) => !existentes.has((i.imagenUrl ?? '').split('/').pop() ?? ''))
      .map(({ id, nombre, codigo }) => ({ id, nombre, codigo }));
  }

  async buscar(id: string): Promise<InventarioItem> {
    // findOne CON relations, no findOneBy: comprobado que findOne SIN
    // relations pierde columnas en esta versión de TypeORM, pero con
    // relations (aunque sea una sola) funciona bien — así que de paso
    // trae la categoría.
    const item = await this.itemRepo.findOne({
      where: { id },
      relations: { categoria: true, categoriasExtra: true, marca: true },
    });
    if (!item) throw new NotFoundException('Ítem de inventario no encontrado.');
    return item;
  }

  async crear(dto: CrearItemDto, creadoPorId: string): Promise<InventarioItem> {
    if (dto.codigo) await this.verificarCodigoDisponible(dto.codigo);

    // Sin venta al por mayor, el precio de mayoreo es el de detalle (no hay descuento que validar).
    const ventaMayoreo = dto.ventaMayoreo ?? true;
    if (ventaMayoreo) verificarPrecios(dto.precioDetalle, dto.precioMayoreo);

    const categoria = dto.categoriaId
      ? await this.buscarCategoria(dto.categoriaId)
      : null;

    const categoriasExtra = await this.buscarCategorias(dto.categoriasExtraIds, dto.categoriaId);
    const marca = dto.marcaId ? await this.buscarMarca(dto.marcaId) : null;

    const item = this.itemRepo.create({
      nombre: dto.nombre,
      codigo: dto.codigo ?? null,
      tipo: dto.tipo,
      descripcion: dto.descripcion ?? null,
      unidadMedida: dto.unidadMedida ?? UnidadMedida.UNIDAD,
      precioDetalle: dto.precioDetalle.toString(),
      precioMayoreo: (ventaMayoreo ? dto.precioMayoreo : dto.precioDetalle).toString(),
      ventaMayoreo,
      costoUnitario: dto.costoUnitario?.toString() ?? null,
      precioAcuario: dto.precioAcuario != null ? dto.precioAcuario.toString() : null,
      stock: 0,
      categoria,
      categoriasExtra,
      marca,
      destacado: dto.destacado ?? false,
      retiroConsignacion: dto.retiroConsignacion ?? false,
      ...promocionDe(dto.promoLleve, dto.promoRegalo),
      creadoPor: { id: creadoPorId } as InventarioItem['creadoPor'],
    });
    const guardado = await this.itemRepo.save(item);
    await this.actividad.registrar({
      usuarioId: creadoPorId,
      area: 'catalogo',
      accion: 'item_crear',
      entidadTipo: 'item',
      entidadId: guardado.id,
      entidadNombre: guardado.nombre,
      descripcion: `Creó el producto «${guardado.nombre}» (detalle ${colones(guardado.precioDetalle)}, mayoreo ${colones(guardado.precioMayoreo)}).`,
    });
    return guardado;
  }

  async actualizar(
    id: string,
    dto: ActualizarItemDto,
    usuarioId: string,
  ): Promise<InventarioItem> {
    const item = await this.buscar(id);
    const antes = this.instantanea(item);

    if (dto.codigo) await this.verificarCodigoDisponible(dto.codigo, id);

    // Solo si este cambio MODIFICA algún precio (el formulario reenvía los dos
    // aunque no se hayan tocado, y no debe bloquear editar el nombre de un
    // producto antiguo), y con los valores ya combinados (un PATCH puede
    // traer solo uno de los dos).
    const cambiaDetalle =
      dto.precioDetalle !== undefined && dto.precioDetalle !== Number(item.precioDetalle);
    const cambiaMayoreo =
      dto.precioMayoreo !== undefined && dto.precioMayoreo !== Number(item.precioMayoreo);
    const ventaMayoreo = dto.ventaMayoreo ?? item.ventaMayoreo;
    const activaMayoreo = dto.ventaMayoreo === true && !item.ventaMayoreo;
    if (ventaMayoreo && (cambiaDetalle || cambiaMayoreo) && !(activaMayoreo && dto.precioMayoreo === undefined)) {
      verificarPrecios(
        dto.precioDetalle ?? Number(item.precioDetalle),
        dto.precioMayoreo ?? Number(item.precioMayoreo),
      );
    }

    // No usar Object.assign(item, dto) ni {...dto}: en un PATCH parcial,
    // class-transformer deja como `undefined` (propiedad propia) cada
    // campo no enviado, y eso pisaría con `undefined` los valores reales
    // del ítem que no se estaban tocando.
    if (dto.nombre !== undefined) item.nombre = dto.nombre;
    if (dto.codigo !== undefined) item.codigo = dto.codigo;
    if (dto.tipo !== undefined) item.tipo = dto.tipo;
    if (dto.descripcion !== undefined) item.descripcion = dto.descripcion;
    if (dto.unidadMedida !== undefined) item.unidadMedida = dto.unidadMedida;
    if (dto.precioDetalle !== undefined) {
      item.precioDetalle = dto.precioDetalle.toString();
    }
    if (dto.precioMayoreo !== undefined) {
      item.precioMayoreo = dto.precioMayoreo.toString();
    }
    item.ventaMayoreo = ventaMayoreo;
    // Sin venta al por mayor el mayoreo sigue siempre al detalle (también si el detalle cambia).
    if (!ventaMayoreo) item.precioMayoreo = item.precioDetalle;
    if (dto.costoUnitario !== undefined) {
      item.costoUnitario = dto.costoUnitario.toString();
    }
    if (dto.precioAcuario !== undefined) {
      item.precioAcuario = dto.precioAcuario != null ? dto.precioAcuario.toString() : null;
    }
    if (dto.destacado !== undefined) item.destacado = dto.destacado;
    if (dto.retiroConsignacion !== undefined) item.retiroConsignacion = dto.retiroConsignacion;
    if (dto.promoLleve !== undefined || dto.promoRegalo !== undefined) {
      Object.assign(
        item,
        promocionDe(
          dto.promoLleve !== undefined ? dto.promoLleve : item.promoLleve,
          dto.promoRegalo !== undefined ? dto.promoRegalo : item.promoRegalo,
        ),
      );
    }
    if (dto.categoriaId !== undefined) {
      item.categoria = dto.categoriaId
        ? await this.buscarCategoria(dto.categoriaId)
        : null;
    }

    if (dto.marcaId !== undefined) {
      item.marca = dto.marcaId ? await this.buscarMarca(dto.marcaId) : null;
    }

    if (dto.categoriasExtraIds !== undefined) {
      item.categoriasExtra = await this.buscarCategorias(dto.categoriasExtraIds, item.categoria?.id);
    }

    const guardado = await this.itemRepo.save(item);
    const cambios = diferencias(antes, this.instantanea(guardado), {
      nombre: 'Nombre',
      codigo: 'Código',
      tipo: 'Tipo',
      descripcion: 'Descripción',
      unidadMedida: 'Unidad de medida',
      precioDetalle: 'Precio al detalle',
      precioMayoreo: 'Precio mayoreo',
      ventaMayoreo: 'Se vende al por mayor',
      costoUnitario: 'Costo',
      destacado: 'Destacado',
      promocion: 'Promoción al por mayor',
      categoria: 'Sección',
    });
    if (cambios.length > 0) {
      await this.actividad.registrar({
        usuarioId,
        area: 'catalogo',
        accion: 'item_editar',
        entidadTipo: 'item',
        entidadId: guardado.id,
        entidadNombre: guardado.nombre,
        descripcion: `Editó «${guardado.nombre}»: ${cambios.map((c) => c.campo.toLowerCase()).join(', ')}.`,
        cambios,
      });
    }
    return guardado;
  }

  async eliminar(id: string, usuarioId: string): Promise<void> {
    const item = await this.buscar(id);
    const { nombre, codigo, stock } = item;
    await this.itemRepo.remove(item);
    await this.actividad.registrar({
      usuarioId,
      area: 'catalogo',
      accion: 'item_eliminar',
      entidadTipo: 'item',
      entidadId: id,
      entidadNombre: nombre,
      descripcion: `Eliminó el producto «${nombre}»${codigo ? ` (código ${codigo})` : ''}, que tenía ${stock} en stock.`,
    });
  }

  async guardarImagen(
    id: string,
    rutaPublica: string,
    usuarioId: string,
  ): Promise<InventarioItem> {
    const item = await this.buscar(id);
    const tenia = item.imagenUrl;
    item.imagenUrl = rutaPublica;
    const guardado = await this.itemRepo.save(item);
    await this.actividad.registrar({
      usuarioId,
      area: 'catalogo',
      accion: 'item_imagen',
      entidadTipo: 'item',
      entidadId: guardado.id,
      entidadNombre: guardado.nombre,
      descripcion: `${tenia ? 'Cambió' : 'Agregó'} la foto de «${guardado.nombre}».`,
    });
    return guardado;
  }

  // Secciones extra: sin repetidas y sin la principal (ya está en ella).
  private async buscarCategorias(ids: string[] | undefined, principalId?: string | null): Promise<Categoria[]> {
    const unicos = [...new Set(ids ?? [])].filter((id) => id !== principalId);
    if (unicos.length === 0) return [];
    const categorias = await this.categoriaRepo.findBy({ id: In(unicos) });
    if (categorias.length !== unicos.length) throw new NotFoundException('Alguna categoría no existe.');
    return categorias;
  }

  // Reclasificación en bloque: cambia la principal, agrega y/o quita secciones extra a varios productos.
  async clasificar(dto: ClasificarItemsDto): Promise<{ actualizados: number }> {
    const principal =
      dto.categoriaId === undefined ? undefined : dto.categoriaId === null ? null : await this.buscarCategoria(dto.categoriaId);
    const marca =
      dto.marcaId === undefined ? undefined : dto.marcaId === null ? null : await this.buscarMarca(dto.marcaId);
    const agregar = await this.buscarCategorias(dto.agregar);
    const quitar = new Set(dto.quitar ?? []);
    const items = await this.itemRepo.find({
      where: { id: In(dto.itemIds) },
      relations: { categoria: true, categoriasExtra: true, marca: true },
    });
    if (items.length === 0) throw new NotFoundException('No se encontró ninguno de los productos.');

    for (const item of items) {
      if (principal !== undefined) item.categoria = principal;
      if (marca !== undefined) item.marca = marca;
      const extras = new Map((item.categoriasExtra ?? []).map((c) => [c.id, c]));
      for (const c of agregar) extras.set(c.id, c);
      for (const id of quitar) extras.delete(id);
      // La principal no se repite entre las extra.
      if (item.categoria) extras.delete(item.categoria.id);
      item.categoriasExtra = [...extras.values()];
    }
    await this.itemRepo.save(items);
    return { actualizados: items.length };
  }

  private async buscarMarca(marcaId: string): Promise<Marca> {
    const marca = await this.marcaRepo.findOneBy({ id: marcaId });
    if (!marca) throw new NotFoundException('Marca no encontrada.');
    return marca;
  }

  private async buscarCategoria(categoriaId: string): Promise<Categoria> {
    const categoria = await this.categoriaRepo.findOneBy({ id: categoriaId });
    if (!categoria) throw new NotFoundException('Categoría no encontrada.');
    return categoria;
  }

  private async verificarCodigoDisponible(
    codigo: string,
    excluirId?: string,
  ): Promise<void> {
    const existente = await this.itemRepo.findOneBy({ codigo });
    if (existente && existente.id !== excluirId) {
      throw new ConflictException(
        `Ya existe un ítem con el código "${codigo}".`,
      );
    }
  }

  // ---- Lotes de animales vivos (sección 3.2 del diseño) ----

  async listarLotes(itemId: string): Promise<Lote[]> {
    const item = await this.buscar(itemId);
    return this.loteRepo.find({
      where: { item: { id: item.id } },
      order: { creadoEn: 'DESC' },
    });
  }

  // Agregado entre todos los ítems — para el dashboard. A diferencia de
  // listarLotes(), no es por ítem: trae todos los lotes en cuarentena
  // del inventario, ordenados por los más viejos primero (los que antes
  // necesitan que alguien los revise).
  lotesEnCuarentena(): Promise<Lote[]> {
    return this.loteRepo.find({
      where: { estado: EstadoLote.CUARENTENA },
      relations: { item: true },
      select: {
        id: true,
        numeroLote: true,
        fechaIngreso: true,
        diasCuarentenaRecomendados: true,
        item: { id: true, nombre: true },
      },
      order: { fechaIngreso: 'ASC' },
    });
  }

  async ingresarLote(
    itemId: string,
    dto: IngresarLoteDto,
    creadoPorId: string,
  ): Promise<Lote> {
    const item = await this.buscar(itemId);
    if (item.tipo !== TipoItem.ANIMAL_VIVO) {
      throw new BadRequestException(
        'Solo los ítems de tipo "animal vivo" reciben lotes — la mercancía general se ingresa con /inventario/:id/ingreso.',
      );
    }

    const lote = this.loteRepo.create({
      item,
      numeroLote: await this.generarNumeroLote(),
      origen: dto.origen,
      valorUnitario: dto.costoUnitario.toString(),
      proveedor: dto.proveedor ?? null,
      fechaIngreso: new Date(),
      cantidadIngresada: dto.cantidadIngresada,
      cantidadDisponible: dto.cantidadIngresada,
      estado: EstadoLote.CUARENTENA,
      diasCuarentenaRecomendados: dto.diasCuarentenaRecomendados ?? null,
    });
    const loteGuardado = await this.loteRepo.save(lote);
    // Los animales viven siempre en el local principal (no se consignan ni se trasladan).
    const principal = await this.ubicaciones.resolver(null);
    await this.ubicaciones.aplicar(this.movimientoRepo.manager, item.id, principal.id, dto.cantidadIngresada, {
      nombreItem: item.nombre,
      nombreUbicacion: principal.nombre,
    });

    await this.registrarMovimiento({
      item,
      lote: loteGuardado,
      tipo: TipoMovimiento.INGRESO_LOTE,
      cantidad: dto.cantidadIngresada,
      costoUnitario: dto.costoUnitario,
      creadoPorId,
      ubicacion: principal,
    });

    item.stock += dto.cantidadIngresada;
    // Costo/valor de referencia más reciente del ítem — se usa para
    // valorar mortalidad y ajustes futuros que no traen su propio costo.
    item.costoUnitario = dto.costoUnitario.toString();
    await this.itemRepo.save(item);

    await this.actividad.registrar({
      usuarioId: creadoPorId,
      area: 'inventario',
      accion: 'lote_ingreso',
      entidadTipo: 'lote',
      entidadId: loteGuardado.id,
      entidadNombre: item.nombre,
      descripcion: `Ingresó el lote ${loteGuardado.numeroLote} de «${item.nombre}»: ${dto.cantidadIngresada} unidades a ${colones(dto.costoUnitario)} c/u (queda en cuarentena).`,
    });

    return loteGuardado;
  }

  async pasarLoteADisponible(loteId: string, usuarioId: string): Promise<Lote> {
    const lote = await this.buscarLote(loteId);
    if (lote.estado !== EstadoLote.CUARENTENA) {
      throw new BadRequestException(
        `Este lote ya está en estado "${lote.estado}", no en cuarentena.`,
      );
    }
    lote.estado = EstadoLote.DISPONIBLE;
    const guardado = await this.loteRepo.save(lote);
    await this.actividad.registrar({
      usuarioId,
      area: 'inventario',
      accion: 'lote_disponible',
      entidadTipo: 'lote',
      entidadId: guardado.id,
      entidadNombre: lote.item.nombre,
      descripcion: `Pasó el lote ${guardado.numeroLote} de «${lote.item.nombre}» de cuarentena a disponible.`,
    });
    return guardado;
  }

  async registrarMortalidad(
    loteId: string,
    dto: RegistrarMortalidadDto,
    creadoPorId: string,
  ): Promise<Lote> {
    const lote = await this.buscarLote(loteId);
    if (dto.cantidad > lote.cantidadDisponible) {
      throw new BadRequestException(
        `No puede registrar ${dto.cantidad} de mortalidad: el lote solo tiene ${lote.cantidadDisponible} disponibles.`,
      );
    }

    const principal = await this.ubicaciones.resolver(null);
    await this.ubicaciones.aplicar(this.movimientoRepo.manager, lote.item.id, principal.id, -dto.cantidad, {
      nombreItem: lote.item.nombre,
      nombreUbicacion: principal.nombre,
    });

    lote.cantidadDisponible -= dto.cantidad;
    if (lote.cantidadDisponible === 0) lote.estado = EstadoLote.AGOTADO;
    const loteGuardado = await this.loteRepo.save(lote);

    await this.registrarMovimiento({
      item: lote.item,
      lote: loteGuardado,
      tipo: TipoMovimiento.MORTALIDAD,
      cantidad: -dto.cantidad,
      ubicacion: principal,
      // El costo del lote específico, no el del ítem en general — otro
      // lote del mismo ítem puede tener un costo distinto.
      costoUnitario:
        loteGuardado.valorUnitario != null
          ? Number(loteGuardado.valorUnitario)
          : undefined,
      creadoPorId,
    });

    const item = await this.buscar(lote.item.id);
    item.stock = Math.max(0, item.stock - dto.cantidad);
    await this.itemRepo.save(item);

    await this.actividad.registrar({
      usuarioId: creadoPorId,
      area: 'inventario',
      accion: 'mortalidad',
      entidadTipo: 'lote',
      entidadId: loteGuardado.id,
      entidadNombre: item.nombre,
      descripcion: `Registró mortalidad de ${dto.cantidad} de «${item.nombre}» en el lote ${loteGuardado.numeroLote}.`,
    });

    return loteGuardado;
  }

  private async buscarLote(loteId: string): Promise<Lote> {
    const lote = await this.loteRepo.findOne({
      where: { id: loteId },
      relations: { item: true },
    });
    if (!lote) throw new NotFoundException('Lote no encontrado.');
    return lote;
  }

  // ---- Mercancía general: ingreso y ajustes simples (sin lote) ----

  async ingresarStock(
    itemId: string,
    dto: IngresarStockDto,
    creadoPorId: string,
  ): Promise<InventarioItem> {
    const item = await this.buscar(itemId);
    if (item.tipo !== TipoItem.PRODUCTO_GENERAL) {
      throw new BadRequestException(
        'Los ítems de tipo "animal vivo" ingresan por lote — usá /inventario/:id/lotes.',
      );
    }
    const ubicacion = await this.ubicaciones.resolver(dto.ubicacionId);

    const guardado = await this.movimientoRepo.manager.transaction(async (manager) => {
      await this.ubicaciones.aplicar(manager, item.id, ubicacion.id, dto.cantidad, {
        nombreItem: item.nombre,
        nombreUbicacion: ubicacion.nombre,
      });
      await this.registrarMovimiento({
        item,
        lote: null,
        tipo: TipoMovimiento.INGRESO_STOCK,
        cantidad: dto.cantidad,
        costoUnitario: dto.costoUnitario,
        creadoPorId,
        ubicacion,
        manager,
      });
      item.stock += dto.cantidad;
      item.costoUnitario = dto.costoUnitario.toString();
      return manager.getRepository(InventarioItem).save(item);
    });

    await this.actividad.registrar({
      usuarioId: creadoPorId,
      area: 'inventario',
      accion: 'stock_ingreso',
      entidadTipo: 'item',
      entidadId: guardado.id,
      entidadNombre: guardado.nombre,
      descripcion: `Ingresó ${dto.cantidad} unidades de «${guardado.nombre}» en ${ubicacion.nombre} a ${colones(dto.costoUnitario)} c/u (stock total: ${guardado.stock}).`,
    });
    return guardado;
  }

  async ajustarStock(
    itemId: string,
    dto: AjustarStockDto,
    creadoPorId: string,
  ): Promise<InventarioItem> {
    const item = await this.buscar(itemId);
    const nuevoStock = item.stock + dto.cantidad;
    if (nuevoStock < 0) {
      throw new BadRequestException(
        `Ese ajuste dejaría el stock en negativo (actual: ${item.stock}).`,
      );
    }
    const ubicacion = await this.ubicaciones.resolver(dto.ubicacionId);

    const stockAnterior = item.stock;
    const guardado = await this.movimientoRepo.manager.transaction(async (manager) => {
      await this.ubicaciones.aplicar(manager, item.id, ubicacion.id, dto.cantidad, {
        nombreItem: item.nombre,
        nombreUbicacion: ubicacion.nombre,
      });
      await this.registrarMovimiento({
        item,
        lote: null,
        tipo:
          dto.motivo === MotivoAjuste.MERMA
            ? TipoMovimiento.AJUSTE_MERMA
            : TipoMovimiento.AJUSTE_CONTEO,
        cantidad: dto.cantidad,
        creadoPorId,
        ubicacion,
        manager,
      });
      item.stock = nuevoStock;
      return manager.getRepository(InventarioItem).save(item);
    });

    await this.actividad.registrar({
      usuarioId: creadoPorId,
      area: 'inventario',
      accion: 'stock_ajuste',
      entidadTipo: 'item',
      entidadId: guardado.id,
      entidadNombre: guardado.nombre,
      descripcion: `Ajuste de ${dto.motivo === MotivoAjuste.MERMA ? 'merma' : 'conteo físico'} en «${guardado.nombre}» (${ubicacion.nombre}): ${dto.cantidad > 0 ? '+' : ''}${dto.cantidad} (stock ${stockAnterior} → ${nuevoStock}).`,
    });
    return guardado;
  }

  // ---- Traslados entre ubicaciones ----
  // Mueve existencias de una ubicación a otra. No cambia el total del producto ni
  // genera asientos: la mercancía sigue siendo la misma, solo cambia de lugar.
  // Lo que sale hacia un acuario en consignación solo se envía con un pedido de reposición (Consignación →
  // Nueva consignación o el portal): así siempre queda el comprobante de recepción firmado. `desdePedido`
  // lo usa únicamente el paso «En camino» de ese pedido.
  async trasladar(itemId: string, dto: TrasladoStockDto, creadoPorId: string, desdePedido = false): Promise<InventarioItem> {
    const item = await this.buscar(itemId);
    if (item.tipo !== TipoItem.PRODUCTO_GENERAL) {
      throw new BadRequestException('Los animales vivos no se trasladan: viven en el local principal.');
    }
    if (dto.desdeId === dto.haciaId) {
      throw new BadRequestException('El origen y el destino son la misma ubicación.');
    }
    const desde = await this.ubicaciones.resolver(dto.desdeId);
    const hacia = await this.ubicaciones.resolver(dto.haciaId);
    if (hacia.tipo === TipoUbicacion.CONSIGNATARIA && !desdePedido) {
      throw new BadRequestException(
        `Para enviar mercancía a «${hacia.nombre}» usá Consignación → Nueva consignación: así queda el comprobante de recepción firmado por el acuario.`,
      );
    }

    await this.movimientoRepo.manager.transaction(async (manager) => {
      await this.ubicaciones.aplicar(manager, item.id, desde.id, -dto.cantidad, {
        nombreItem: item.nombre,
        nombreUbicacion: desde.nombre,
      });
      await this.ubicaciones.aplicar(manager, item.id, hacia.id, dto.cantidad, {
        nombreItem: item.nombre,
        nombreUbicacion: hacia.nombre,
      });
      await this.registrarMovimiento({ item, lote: null, tipo: TipoMovimiento.TRASLADO, cantidad: -dto.cantidad, creadoPorId, ubicacion: desde, manager });
      await this.registrarMovimiento({ item, lote: null, tipo: TipoMovimiento.TRASLADO, cantidad: dto.cantidad, creadoPorId, ubicacion: hacia, manager });
    });

    await this.actividad.registrar({
      usuarioId: creadoPorId,
      area: 'inventario',
      accion: 'stock_traslado',
      entidadTipo: 'item',
      entidadId: item.id,
      entidadNombre: item.nombre,
      descripcion: `Trasladó ${dto.cantidad} de «${item.nombre}» de ${desde.nombre} a ${hacia.nombre}.`,
    });
    return item;
  }

  // ---- Kardex ----

  async listarMovimientos(itemId: string): Promise<MovimientoInventario[]> {
    const item = await this.buscar(itemId);
    return this.movimientoRepo.find({
      where: { item: { id: item.id } },
      relations: { lote: true, creadoPor: true, ubicacion: true },
      // Sin esto, `creadoPor` trae el Usuario completo, passwordHash
      // incluido, directo en la respuesta del API.
      select: {
        creadoPor: { id: true, nombre: true, email: true, rol: true },
      },
      order: { creadoEn: 'DESC' },
    });
  }

  private async registrarMovimiento(datos: {
    item: InventarioItem;
    lote: Lote | null;
    tipo: TipoMovimiento;
    cantidad: number;
    costoUnitario?: number;
    creadoPorId: string;
    ubicacion: Ubicacion;
    // Si viene, el movimiento se guarda dentro de esa transacción (junto con
    // el cambio de existencias); si no, abre la suya.
    manager?: EntityManager;
  }): Promise<MovimientoInventario> {
    const movimiento = this.movimientoRepo.create({
      item: datos.item,
      lote: datos.lote,
      ubicacion: datos.ubicacion,
      tipo: datos.tipo,
      cantidad: datos.cantidad,
      costoUnitario: datos.costoUnitario?.toString() ?? null,
      creadoPor: { id: datos.creadoPorId } as MovimientoInventario['creadoPor'],
    });
    // El valor con el que se asienta: el que trae este movimiento puntual
    // (ingresos) o, si no trae uno, el último costo/valor conocido del
    // ítem (mortalidad, ajustes). Si no hay ninguno (o es 0) no se asienta
    // nada — nunca bloquea la operación; ese movimiento queda visible en
    // el control de Contabilidad como "sin valorar".
    const valorUnitario =
      datos.costoUnitario ??
      (datos.item.costoUnitario != null ? Number(datos.item.costoUnitario) : null);

    // Movimiento y asiento se guardan juntos: si el asiento falla, el
    // movimiento tampoco queda — kardex y mayor no pueden desfasarse.
    const guardar = async (manager: EntityManager) => {
      const g = await manager.getRepository(MovimientoInventario).save(movimiento);
      // Un traslado solo cambia de lugar la mercancía: no asienta nada.
      if (datos.tipo === TipoMovimiento.TRASLADO) return g;
      await this.contabilidadService.registrarMovimientoInventario(
        {
          itemId: datos.item.id,
          tipoItem: datos.item.tipo,
          tipoMovimiento: datos.tipo,
          cantidad: datos.cantidad,
          valorUnitario,
          origenLote: datos.lote?.origen ?? null,
          descripcion: `${datos.tipo} — ${datos.item.nombre}`,
          movimientoInventarioId: g.id,
        },
        manager,
      );
      return g;
    };

    return datos.manager
      ? guardar(datos.manager)
      : this.movimientoRepo.manager.transaction(guardar);
  }

  private async generarNumeroLote(): Promise<string> {
    const year = new Date().getFullYear();
    const inicioAno = new Date(`${year}-01-01T00:00:00.000Z`);
    const finAno = new Date(`${year}-12-31T23:59:59.999Z`);
    const cantidadEsteAno = await this.loteRepo.count({
      where: { creadoEn: Between(inicioAno, finAno) },
    });
    const secuencia = String(cantidadEsteAno + 1).padStart(3, '0');
    return `L-${year}-${secuencia}`;
  }
}
