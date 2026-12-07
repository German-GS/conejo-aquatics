import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ActividadService, diferencias } from '../actividad/actividad.service.js';
import { Categoria } from './categoria.entity.js';
import { InventarioItem } from '../inventario/inventario-item.entity.js';
import { slugify } from '../common/utils/slugify.js';
import type { CrearCategoriaDto } from './dto/crear-categoria.dto.js';
import type { ActualizarCategoriaDto } from './dto/actualizar-categoria.dto.js';

export type NodoCategoria = {
  id: string;
  nombre: string;
  slug: string;
  orden: number;
  hijos: NodoCategoria[];
};

@Injectable()
export class CategoriasService {
  constructor(
    @InjectRepository(Categoria)
    private readonly categoriaRepo: Repository<Categoria>,
    @InjectRepository(InventarioItem)
    private readonly itemRepo: Repository<InventarioItem>,
    private readonly actividad: ActividadService,
  ) {}

  private listarPlano(): Promise<Categoria[]> {
    return this.categoriaRepo.find({
      relations: { parent: true },
      order: { orden: 'ASC', nombre: 'ASC' },
    });
  }

  async arbol(): Promise<NodoCategoria[]> {
    const todas = await this.listarPlano();

    const nodos = new Map<string, NodoCategoria>(
      todas.map((c) => [c.id, { id: c.id, nombre: c.nombre, slug: c.slug, orden: c.orden, hijos: [] }]),
    );

    const raices: NodoCategoria[] = [];
    for (const categoria of todas) {
      const nodo = nodos.get(categoria.id)!;
      if (categoria.parent) {
        nodos.get(categoria.parent.id)?.hijos.push(nodo);
      } else {
        raices.push(nodo);
      }
    }
    return raices;
  }

  async crear(dto: CrearCategoriaDto, usuarioId: string): Promise<Categoria> {
    let parent: Categoria | null = null;
    if (dto.parentId) {
      parent = await this.categoriaRepo.findOneBy({ id: dto.parentId });
      if (!parent) throw new NotFoundException('Categoría padre no encontrada.');
    }

    const slug = await this.generarSlugUnico(dto.nombre);
    const categoria = this.categoriaRepo.create({
      nombre: dto.nombre,
      slug,
      parent,
      orden: dto.orden ?? 0,
    });
    const guardada = await this.categoriaRepo.save(categoria);
    await this.actividad.registrar({
      usuarioId,
      area: 'catalogo',
      accion: 'categoria_crear',
      entidadTipo: 'categoria',
      entidadId: guardada.id,
      entidadNombre: guardada.nombre,
      descripcion: `Creó la sección «${guardada.nombre}»${parent ? ` dentro de «${parent.nombre}»` : ''}.`,
    });
    return guardada;
  }

  async actualizar(
    id: string,
    dto: ActualizarCategoriaDto,
    usuarioId: string,
  ): Promise<Categoria> {
    const categoria = await this.categoriaRepo.findOne({
      where: { id },
      relations: { parent: true },
    });
    if (!categoria) throw new NotFoundException('Categoría no encontrada.');
    const antes = {
      nombre: categoria.nombre,
      orden: String(categoria.orden),
      parent: categoria.parent?.nombre ?? null,
    };

    if (dto.nombre !== undefined) categoria.nombre = dto.nombre;
    if (dto.orden !== undefined) categoria.orden = dto.orden;

    if (dto.parentId !== undefined) {
      if (dto.parentId === null) {
        categoria.parent = null;
      } else {
        if (dto.parentId === id) {
          throw new BadRequestException('Una categoría no puede ser su propio padre.');
        }
        const nuevoParent = await this.categoriaRepo.findOneBy({ id: dto.parentId });
        if (!nuevoParent) throw new NotFoundException('Categoría padre no encontrada.');
        if (await this.esDescendiente(dto.parentId, id)) {
          throw new BadRequestException(
            'No se puede mover una categoría dentro de una de sus propias subcategorías.',
          );
        }
        categoria.parent = nuevoParent;
      }
    }

    const guardada = await this.categoriaRepo.save(categoria);
    const cambios = diferencias(
      antes,
      {
        nombre: guardada.nombre,
        orden: String(guardada.orden),
        parent: guardada.parent?.nombre ?? null,
      },
      { nombre: 'Nombre', orden: 'Orden', parent: 'Dentro de' },
    );
    if (cambios.length > 0) {
      await this.actividad.registrar({
        usuarioId,
        area: 'catalogo',
        accion: 'categoria_editar',
        entidadTipo: 'categoria',
        entidadId: guardada.id,
        entidadNombre: guardada.nombre,
        descripcion: `Editó la sección «${guardada.nombre}»: ${cambios.map((c) => c.campo.toLowerCase()).join(', ')}.`,
        cambios,
      });
    }
    return guardada;
  }

  async eliminar(id: string, usuarioId: string): Promise<void> {
    const categoria = await this.categoriaRepo.findOneBy({ id });
    if (!categoria) throw new NotFoundException('Categoría no encontrada.');

    const tieneHijos = await this.categoriaRepo.exists({
      where: { parent: { id } },
    });
    if (tieneHijos) {
      throw new BadRequestException(
        'Esta categoría tiene subcategorías — borrá o movés esas primero.',
      );
    }

    // Los productos NO bloquean el borrado ni se pierden: si la sección era su principal pasan a la siguiente
    // sección donde ya aparecían o, si no tenían otra, quedan «sin clasificar» hasta que se les asigne una.
    // (Como extra, el vínculo se quita solo al borrar la sección.)
    const nombre = categoria.nombre;
    const afectados = await this.itemRepo.manager.transaction(async (manager) => {
      const items = await manager.getRepository(InventarioItem).find({
        where: { categoria: { id } },
        relations: { categoria: true, categoriasExtra: true },
      });
      for (const item of items) {
        const restantes = (item.categoriasExtra ?? []).filter((c) => c.id !== id);
        item.categoria = restantes[0] ?? null;
        item.categoriasExtra = restantes.slice(1);
      }
      if (items.length > 0) await manager.getRepository(InventarioItem).save(items);
      await manager.getRepository(Categoria).remove(categoria);
      return items.length;
    });
    await this.actividad.registrar({
      usuarioId,
      area: 'catalogo',
      accion: 'categoria_eliminar',
      entidadTipo: 'categoria',
      entidadId: id,
      entidadNombre: nombre,
      descripcion: `Eliminó la sección «${nombre}»${afectados > 0 ? ` (${afectados} producto${afectados === 1 ? '' : 's'} pasaron a su siguiente sección o quedaron sin clasificar)` : ''}.`,
    });
  }

  /** ¿`posibleDescendienteId` está en el subárbol de `raizId`? */
  private async esDescendiente(
    posibleDescendienteId: string,
    raizId: string,
  ): Promise<boolean> {
    if (posibleDescendienteId === raizId) return true;
    const hijosDirectos = await this.categoriaRepo.find({
      where: { parent: { id: raizId } },
    });
    for (const hijo of hijosDirectos) {
      if (await this.esDescendiente(posibleDescendienteId, hijo.id)) return true;
    }
    return false;
  }

  private async generarSlugUnico(nombre: string): Promise<string> {
    const base = slugify(nombre) || 'categoria';
    let slug = base;
    let sufijo = 1;
    while (await this.categoriaRepo.findOneBy({ slug })) {
      sufijo += 1;
      slug = `${base}-${sufijo}`;
    }
    return slug;
  }
}
