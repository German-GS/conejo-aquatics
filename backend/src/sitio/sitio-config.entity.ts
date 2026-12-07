import { Column, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Fila única (singleton) con el contenido editable del sitio público —
// portada, banner de mayoreo y datos de contacto del pie de página.
// `SitioService.obtener()` la crea con estos valores por defecto la
// primera vez que se pide o se edita, así el sitio nunca queda sin texto.
@Entity({ name: 'sitio_config' })
export class SitioConfig {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 120, default: '🐠 Nuevos ingresos cada semana' })
  heroInsignia: string;

  @Column({ type: 'varchar', length: 160, default: 'Todo para tu acuario,' })
  heroTitulo: string;

  @Column({ type: 'varchar', length: 160, default: 'directo del experto' })
  heroTituloDestacado: string;

  @Column({
    type: 'text',
    default:
      'Peces, plantas, alimento y equipo con trazabilidad por lote y cuarentena verificada. Venta al detalle en tienda y al por mayor para otros negocios, con factura electrónica en cada compra.',
  })
  heroSubtitulo: string;

  @Column({ type: 'varchar', length: 60, default: 'Ver catálogo' })
  heroCta1Label: string;

  @Column({ type: 'varchar', length: 60, default: 'Comprar al por mayor' })
  heroCta2Label: string;

  @Column({ type: 'varchar', length: 160, default: '¿Tenés un pet shop o negocio propio?' })
  bannerMayoreoTitulo: string;

  @Column({
    type: 'text',
    default:
      'Creá una cuenta mayorista y accedé a precios especiales en todo el catálogo, con factura electrónica en cada pedido.',
  })
  bannerMayoreoSubtitulo: string;

  @Column({ type: 'varchar', length: 60, default: 'Solicitar cuenta mayorista' })
  bannerMayoreoCtaLabel: string;

  @Column({
    type: 'text',
    default:
      'Peces, plantas y equipo para tu acuario. Venta al detalle y al por mayor, con trazabilidad y factura electrónica.',
  })
  footerDescripcion: string;

  @Column({ type: 'varchar', length: 160, default: 'San José, Costa Rica' })
  direccion: string;

  @Column({ type: 'varchar', length: 40, default: '+506 0000-0000' })
  telefono: string;

  @Column({ type: 'varchar', length: 120, default: 'hola@conejoaquatics.cr' })
  email: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  instagramUrl: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  facebookUrl: string | null;

  // --- Portada: foto del banner, barra de avisos, secciones de agua dulce y salada ---

  // Fotos del carrusel del banner (rutas /uploads/inventario/sitio-hero-….jpg), en orden. Vacío = la foto por defecto.
  @Column({ type: 'jsonb', default: () => `'[]'` })
  heroImagenes: string[];

  @Column({
    type: 'jsonb',
    default: () => `'["Cuarentena garantizada","Retiro en tienda","Envíos en el GAM","Mayoreo con factura"]'`,
  })
  avisos: string[];

  @Column({ type: 'varchar', length: 120, default: 'Destacados de esta semana' })
  destacadosTitulo: string;

  @Column({ type: 'varchar', length: 120, default: 'Jardines acuáticos llenos de vida' })
  aguaDulceTitulo: string;

  @Column({
    type: 'text',
    default: 'Peces tropicales, plantas, sustratos y todo para un acuario plantado estable, con trazabilidad por lote.',
  })
  aguaDulceTexto: string;

  @Column({ type: 'varchar', length: 300, nullable: true })
  aguaDulceImagenUrl: string | null;

  @Column({ type: 'varchar', length: 120, default: 'Arrecifes que se sienten vivos' })
  aguaSaladaTitulo: string;

  @Column({
    type: 'text',
    default: 'Peces marinos, corales e invertebrados con cuarentena verificada, y el equipo para mantenerlos.',
  })
  aguaSaladaTexto: string;

  @Column({ type: 'varchar', length: 300, nullable: true })
  aguaSaladaImagenUrl: string | null;

  // --- Qué secciones se muestran en la portada ---
  @Column({ type: 'boolean', default: true })
  mostrarAvisos: boolean;

  @Column({ type: 'boolean', default: true })
  mostrarCategorias: boolean;

  @Column({ type: 'boolean', default: true })
  mostrarDestacados: boolean;

  @Column({ type: 'boolean', default: true })
  mostrarAguaDulce: boolean;

  @Column({ type: 'boolean', default: true })
  mostrarAguaSalada: boolean;

  @Column({ type: 'boolean', default: true })
  mostrarBeneficios: boolean;

  @Column({ type: 'boolean', default: true })
  mostrarMayoreo: boolean;

  // Texto y botones encima de las fotos del banner. Apagado = la foto se ve completa (para banners con su propio diseño).
  @Column({ type: 'boolean', default: true })
  heroMostrarTexto: boolean;

  // Tienda: encendido = los productos sin existencias no aparecen en el sitio; apagado = aparecen con «Fuera de stock» en rojo.
  @Column({ type: 'boolean', default: false })
  ocultarAgotados: boolean;

  @UpdateDateColumn({ name: 'actualizado_en' })
  actualizadoEn: Date;
}
