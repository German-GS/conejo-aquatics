import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SitioConfig } from './sitio-config.entity.js';
import { StorageService } from '../common/storage/storage.service.js';
import type { ActualizarSitioConfigDto } from './dto/actualizar-sitio-config.dto.js';

@Injectable()
export class SitioService {
  constructor(
    @InjectRepository(SitioConfig)
    private readonly repo: Repository<SitioConfig>,
    private readonly storage: StorageService,
  ) {}

  async obtener(): Promise<SitioConfig> {
    const [existente] = await this.repo.find({ take: 1 });
    if (existente) return existente;
    return this.repo.save(this.repo.create());
  }

  async actualizar(dto: ActualizarSitioConfigDto): Promise<SitioConfig> {
    const config = await this.obtener();

    if (dto.heroInsignia !== undefined) config.heroInsignia = dto.heroInsignia;
    if (dto.heroTitulo !== undefined) config.heroTitulo = dto.heroTitulo;
    if (dto.heroTituloDestacado !== undefined) config.heroTituloDestacado = dto.heroTituloDestacado;
    if (dto.heroSubtitulo !== undefined) config.heroSubtitulo = dto.heroSubtitulo;
    if (dto.heroCta1Label !== undefined) config.heroCta1Label = dto.heroCta1Label;
    if (dto.heroCta2Label !== undefined) config.heroCta2Label = dto.heroCta2Label;

    if (dto.bannerMayoreoTitulo !== undefined) config.bannerMayoreoTitulo = dto.bannerMayoreoTitulo;
    if (dto.bannerMayoreoSubtitulo !== undefined) config.bannerMayoreoSubtitulo = dto.bannerMayoreoSubtitulo;
    if (dto.bannerMayoreoCtaLabel !== undefined) config.bannerMayoreoCtaLabel = dto.bannerMayoreoCtaLabel;

    if (dto.footerDescripcion !== undefined) config.footerDescripcion = dto.footerDescripcion;
    if (dto.direccion !== undefined) config.direccion = dto.direccion;
    if (dto.telefono !== undefined) config.telefono = dto.telefono;
    if (dto.email !== undefined) config.email = dto.email;
    if (dto.instagramUrl !== undefined) config.instagramUrl = dto.instagramUrl;
    if (dto.facebookUrl !== undefined) config.facebookUrl = dto.facebookUrl;

    if (dto.avisos !== undefined) config.avisos = dto.avisos.map((a) => a.trim()).filter(Boolean);
    if (dto.destacadosTitulo !== undefined) config.destacadosTitulo = dto.destacadosTitulo;
    if (dto.aguaDulceTitulo !== undefined) config.aguaDulceTitulo = dto.aguaDulceTitulo;
    if (dto.aguaDulceTexto !== undefined) config.aguaDulceTexto = dto.aguaDulceTexto;
    if (dto.aguaSaladaTitulo !== undefined) config.aguaSaladaTitulo = dto.aguaSaladaTitulo;
    if (dto.aguaSaladaTexto !== undefined) config.aguaSaladaTexto = dto.aguaSaladaTexto;
    if (dto.mostrarAvisos !== undefined) config.mostrarAvisos = dto.mostrarAvisos;
    if (dto.mostrarCategorias !== undefined) config.mostrarCategorias = dto.mostrarCategorias;
    if (dto.mostrarDestacados !== undefined) config.mostrarDestacados = dto.mostrarDestacados;
    if (dto.mostrarAguaDulce !== undefined) config.mostrarAguaDulce = dto.mostrarAguaDulce;
    if (dto.mostrarAguaSalada !== undefined) config.mostrarAguaSalada = dto.mostrarAguaSalada;
    if (dto.mostrarBeneficios !== undefined) config.mostrarBeneficios = dto.mostrarBeneficios;
    if (dto.mostrarMayoreo !== undefined) config.mostrarMayoreo = dto.mostrarMayoreo;
    if (dto.heroMostrarTexto !== undefined) config.heroMostrarTexto = dto.heroMostrarTexto;
    if (dto.ocultarAgotados !== undefined) config.ocultarAgotados = dto.ocultarAgotados;

    return this.repo.save(config);
  }

  // Fotos de la portada: el banner y las dos secciones. Se guardan con nombre único (nunca se reutiliza,
  // así el navegador puede cachearlas) y la foto anterior se borra.
  async guardarImagen(clave: ClaveImagen, nombre: string, contenido: Buffer): Promise<SitioConfig> {
    const config = await this.obtener();
    const campo = CAMPO_IMAGEN[clave];
    const anterior = config[campo];
    await this.storage.guardar(nombre, contenido);
    config[campo] = `/uploads/inventario/${nombre}`;
    const guardada = await this.repo.save(config);
    await this.borrarArchivo(anterior);
    return guardada;
  }

  // Carrusel del banner: varias fotos (máximo MAX_HERO), en el orden en que se suben.
  async agregarFotoHero(nombre: string, contenido: Buffer): Promise<SitioConfig> {
    const config = await this.obtener();
    if ((config.heroImagenes ?? []).length >= MAX_HERO) {
      throw new BadRequestException(`El carrusel admite máximo ${MAX_HERO} fotos. Quita una antes de subir otra.`);
    }
    await this.storage.guardar(nombre, contenido);
    config.heroImagenes = [...(config.heroImagenes ?? []), `/uploads/inventario/${nombre}`];
    return this.repo.save(config);
  }

  async quitarFotoHero(archivo: string): Promise<SitioConfig> {
    const config = await this.obtener();
    const ruta = (config.heroImagenes ?? []).find((r) => r.split('/').pop() === archivo);
    if (!ruta) throw new NotFoundException('Esa foto no está en el carrusel.');
    config.heroImagenes = config.heroImagenes.filter((r) => r !== ruta);
    const guardada = await this.repo.save(config);
    await this.borrarArchivo(ruta);
    return guardada;
  }

  // Quita la foto personalizada: la portada vuelve a la foto por defecto.
  async quitarImagen(clave: ClaveImagen): Promise<SitioConfig> {
    const config = await this.obtener();
    const campo = CAMPO_IMAGEN[clave];
    const anterior = config[campo];
    config[campo] = null;
    const guardada = await this.repo.save(config);
    await this.borrarArchivo(anterior);
    return guardada;
  }

  private async borrarArchivo(ruta: string | null) {
    const nombre = ruta?.split('/').pop();
    if (nombre?.startsWith('sitio-')) await this.storage.eliminar(nombre).catch(() => undefined);
  }
}

export const MAX_HERO = 8;
export const CLAVES_IMAGEN = ['dulce', 'salada'] as const;
export type ClaveImagen = (typeof CLAVES_IMAGEN)[number];
const CAMPO_IMAGEN = {
  dulce: 'aguaDulceImagenUrl',
  salada: 'aguaSaladaImagenUrl',
} as const satisfies Record<ClaveImagen, keyof SitioConfig>;
