import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ActividadService } from '../actividad/actividad.service.js';
import { InventarioItem } from '../inventario/inventario-item.entity.js';
import { slugify } from '../common/utils/slugify.js';
import { Marca } from './marca.entity.js';

export type MarcaConConteo = { id: string; nombre: string; slug: string; productos: number };

@Injectable()
export class MarcasService {
  constructor(
    @InjectRepository(Marca) private readonly marcaRepo: Repository<Marca>,
    @InjectRepository(InventarioItem) private readonly itemRepo: Repository<InventarioItem>,
    private readonly actividad: ActividadService,
  ) {}

  // Todas las marcas con cuántos productos tiene cada una.
  async listar(): Promise<MarcaConConteo[]> {
    const filas = await this.marcaRepo
      .createQueryBuilder('m')
      .leftJoin(InventarioItem, 'i', 'i.marca_id = m.id')
      .select(['m.id AS id', 'm.nombre AS nombre', 'm.slug AS slug', 'COUNT(i.id)::int AS productos'])
      .groupBy('m.id')
      .orderBy('LOWER(m.nombre)', 'ASC')
      .getRawMany<MarcaConConteo>();
    return filas.map((f) => ({ ...f, productos: Number(f.productos) }));
  }

  private async verificarNombreLibre(nombre: string, excluirId?: string): Promise<string> {
    const limpio = nombre.trim().replace(/\s+/g, ' ');
    const slug = slugify(limpio);
    const existente = await this.marcaRepo.findOne({ where: [{ slug }] });
    if (existente && existente.id !== excluirId) {
      throw new ConflictException(`La marca «${existente.nombre}» ya existe.`);
    }
    return limpio;
  }

  async crear(nombre: string, usuarioId: string): Promise<Marca> {
    const limpio = await this.verificarNombreLibre(nombre);
    const guardada = await this.marcaRepo.save(this.marcaRepo.create({ nombre: limpio, slug: slugify(limpio) }));
    await this.actividad.registrar({
      usuarioId,
      area: 'catalogo',
      accion: 'marca_crear',
      entidadTipo: 'marca',
      entidadId: guardada.id,
      entidadNombre: guardada.nombre,
      descripcion: `Creó la marca «${guardada.nombre}».`,
    });
    return guardada;
  }

  async renombrar(id: string, nombre: string, usuarioId: string): Promise<Marca> {
    const marca = await this.marcaRepo.findOneBy({ id });
    if (!marca) throw new NotFoundException('Marca no encontrada.');
    const anterior = marca.nombre;
    const limpio = await this.verificarNombreLibre(nombre, id);
    marca.nombre = limpio;
    marca.slug = slugify(limpio);
    const guardada = await this.marcaRepo.save(marca);
    if (anterior !== guardada.nombre) {
      await this.actividad.registrar({
        usuarioId,
        area: 'catalogo',
        accion: 'marca_editar',
        entidadTipo: 'marca',
        entidadId: guardada.id,
        entidadNombre: guardada.nombre,
        descripcion: `Renombró la marca «${anterior}» a «${guardada.nombre}».`,
      });
    }
    return guardada;
  }

  // Los productos de la marca quedan sin marca (la relación es SET NULL).
  async eliminar(id: string, usuarioId: string): Promise<void> {
    const marca = await this.marcaRepo.findOneBy({ id });
    if (!marca) throw new NotFoundException('Marca no encontrada.');
    const afectados = await this.itemRepo.count({ where: { marca: { id } } });
    await this.marcaRepo.remove(marca);
    await this.actividad.registrar({
      usuarioId,
      area: 'catalogo',
      accion: 'marca_eliminar',
      entidadTipo: 'marca',
      entidadId: id,
      entidadNombre: marca.nombre,
      descripcion: `Eliminó la marca «${marca.nombre}»${afectados > 0 ? ` (${afectados} producto${afectados === 1 ? '' : 's'} quedaron sin marca)` : ''}.`,
    });
  }
}
