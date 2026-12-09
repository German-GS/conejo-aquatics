import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, FindOperator, MoreThan, Repository } from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import { InventarioItem } from '../inventario/inventario-item.entity.js';
import { CategoriasService } from '../catalogo/categorias.service.js';
import { SitioService } from '../sitio/sitio.service.js';
import { DISPONIBLE_SQL } from '../inventario/disponibilidad.sql.js';

// Selección de campos "seguros" para exponer sin autenticación: nada de
// costoUnitario, creadoPor, ni nada interno del negocio.
const CAMPOS_PUBLICOS = {
  id: true,
  nombre: true,
  descripcion: true,
  tipo: true,
  precioDetalle: true,
  precioMayoreo: true,
  ventaMayoreo: true,
  stock: true,
  imagenUrl: true,
  destacado: true,
  retiroConsignacion: true,
  categoria: { id: true, nombre: true, slug: true },
  categoriasExtra: { id: true },
  marca: { id: true, nombre: true, slug: true },
} as const;

@Injectable()
export class PublicoService {
  constructor(
    @InjectRepository(InventarioItem)
    private readonly itemRepo: Repository<InventarioItem>,
    private readonly categoriasService: CategoriasService,
    private readonly sitioService: SitioService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  categorias() {
    return this.categoriasService.arbol();
  }

  sitioConfig() {
    return this.sitioService.obtener();
  }

  // Con «ocultar agotados» encendido en la configuración del sitio, los productos sin existencias no se publican.
  private async soloConStock(): Promise<{ stock?: FindOperator<number> }> {
    const sitio = await this.sitioService.obtener();
    return sitio.ocultarAgotados ? { stock: MoreThan(0) } : {};
  }

  async productos(categoriaId?: string) {
    return this.itemRepo.find({
      where: { ...(categoriaId ? { categoria: { id: categoriaId } } : {}), ...(await this.soloConStock()) },
      relations: { categoria: true, categoriasExtra: true, marca: true },
      select: CAMPOS_PUBLICOS,
      order: { nombre: 'ASC' },
    });
  }

  // Un producto para su página propia. Si «ocultar agotados» está encendido y no hay existencias, no existe para el público.
  async producto(id: string) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new NotFoundException('Producto no encontrado.');
    const item = await this.itemRepo.findOne({
      where: { id, ...(await this.soloConStock()) },
      relations: { categoria: true, categoriasExtra: true, marca: true },
      select: CAMPOS_PUBLICOS,
    });
    if (!item) throw new NotFoundException('Producto no encontrado.');
    return item;
  }

  // Marcas que tienen al menos un producto publicado (con stock si «ocultar agotados» está encendido).
  async marcas(): Promise<{ id: string; nombre: string; slug: string }[]> {
    const sitio = await this.sitioService.obtener();
    const consulta = this.itemRepo
      .createQueryBuilder('i')
      .innerJoin('i.marca', 'm')
      .select(['m.id AS id', 'm.nombre AS nombre', 'm.slug AS slug'])
      .distinct(true)
      .orderBy('m.nombre', 'ASC');
    if (sitio.ocultarAgotados) consulta.where('i.stock > 0');
    return consulta.getRawMany();
  }

  async destacados() {
    return this.itemRepo.find({
      where: { destacado: true, ...(await this.soloConStock()) },
      relations: { categoria: true, categoriasExtra: true, marca: true },
      select: CAMPOS_PUBLICOS,
      order: { nombre: 'ASC' },
    });
  }

  // ---- Catálogo para WhatsApp (Meta Commerce Manager) ----
  // Meta lee esta lista por internet cada cierto tiempo y arma con ella el catálogo
  // de WhatsApp Business. Solo datos públicos: precio de detalle, nada de costos ni
  // precios de mayoreo. Los productos sin foto o sin precio no se pueden publicar
  // (Meta los rechaza), así que se dejan fuera y se cuentan aparte.
  async catalogoWhatsapp(baseApi: string) {
    const filas = (await this.dataSource.query(`
      SELECT i.id, i.nombre, i.descripcion, i.precio_detalle AS precio, i.imagen_url AS imagen,
             c.nombre AS categoria,
             ${DISPONIBLE_SQL} AS disponible
      FROM inventario_items i LEFT JOIN categorias c ON c.id = i.categoria_id
      ORDER BY i.nombre
    `)) as {
      id: string;
      nombre: string;
      descripcion: string | null;
      precio: string;
      imagen: string | null;
      categoria: string | null;
      disponible: string | number;
    }[];

    const sitio = process.env.CATALOGO_SITIO_URL ?? 'https://conejo-motors.web.app/ac';
    const publicables = filas.filter((f) => f.imagen && Number(f.precio) > 0);
    const resumen = {
      total: filas.length,
      publicados: publicables.length,
      sinFoto: filas.filter((f) => !f.imagen).length,
      sinPrecio: filas.filter((f) => f.imagen && !(Number(f.precio) > 0)).length,
      agotados: publicables.filter((f) => Number(f.disponible) <= 0).length,
    };
    const limpiar = (t: string) => t.replace(/\s+/g, ' ').trim();
    const celda = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const encabezado = [
      'id', 'title', 'description', 'availability', 'condition', 'price',
      'link', 'image_link', 'brand', 'product_type',
    ];
    const lineas = publicables.map((f) => {
      const titulo = limpiar(f.nombre).slice(0, 200);
      const imagen = f.imagen!.startsWith('http') ? f.imagen! : `${baseApi}${f.imagen}`;
      return [
        f.id,
        titulo,
        limpiar(f.descripcion || f.nombre).slice(0, 5000),
        Number(f.disponible) > 0 ? 'in stock' : 'out of stock',
        'new',
        `${Number(f.precio).toFixed(2)} CRC`,
        sitio,
        imagen,
        'Conejo Aquatics',
        f.categoria ?? '',
      ]
        .map((v) => celda(String(v)))
        .join(',');
    });
    return { csv: [encabezado.join(','), ...lineas].join('\n') + '\n', resumen };
  }
}
