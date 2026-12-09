import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  JoinTable,
  ManyToMany,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  type Relation,
} from 'typeorm';
import { TipoItem } from '../common/enums/tipo-item.enum.js';
import { UnidadMedida } from '../common/enums/unidad-medida.enum.js';
import { Usuario } from '../usuarios/usuario.entity.js';
import { Categoria } from '../catalogo/categoria.entity.js';
import { Marca } from '../catalogo/marca.entity.js';

@Entity({ name: 'inventario_items' })
export class InventarioItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 160 })
  nombre: string;

  // Código interno/SKU para identificar el ítem rápido (ej. en el POS o
  // al buscarlo). No es la clave primaria — es de uso operativo, libre.
  @Column({ type: 'varchar', length: 40, unique: true, nullable: true })
  codigo: string | null;

  @Column({ type: 'enum', enum: TipoItem })
  tipo: TipoItem;

  // Texto libre aparte del nombre — detalles de color, tamaño, cuidados,
  // etc. Nunca se muestra en tablas, solo en el detalle del ítem.
  @Column({ type: 'text', nullable: true })
  descripcion: string | null;

  // Cómo se cuenta/vende (pieza, kg, litro...). Por defecto UNIDAD —
  // la gran mayoría de peces, plantas y equipo se maneja por pieza.
  @Column({
    type: 'enum',
    enum: UnidadMedida,
    name: 'unidad_medida',
    default: UnidadMedida.UNIDAD,
  })
  unidadMedida: UnidadMedida;

  // Montos en colones (₡), sin decimales de céntimo en la práctica pero
  // se guarda con 2 decimales por si algún día hace falta precisión.
  @Column('numeric', { precision: 12, scale: 2, name: 'precio_detalle' })
  precioDetalle: string;

  @Column('numeric', { precision: 12, scale: 2, name: 'precio_mayoreo' })
  precioMayoreo: string;

  // Si el producto se vende al por mayor. Apagado: no tiene precio de mayoreo propio (se guarda igual al detalle,
  // así que un cliente mayorista paga el precio de detalle).
  @Column({ type: 'boolean', default: true, name: 'venta_mayoreo' })
  ventaMayoreo: boolean;

  @Column('numeric', {
    precision: 12,
    scale: 2,
    name: 'costo_unitario',
    nullable: true,
  })
  costoUnitario: string | null;

  // Mercancía en consignación: lo que el acuario nos paga por cada unidad que se vende
  // en su local (el resto del precio al público es su ganancia). Null = no se consigna.
  @Column('numeric', { precision: 12, scale: 2, name: 'precio_acuario', nullable: true })
  precioAcuario: string | null;

  // Cache materializado (sección 3.2 del diseño): NO es la fuente de
  // verdad, se recalcula a partir del kardex (MovimientoInventario). No
  // se edita directamente desde el PATCH general del ítem — solo lo
  // tocan los métodos del service que también escriben un movimiento
  // (ingresarLote, ingresarStock, registrarMortalidad, ajustarStock).
  @Column('int', { default: 0 })
  stock: number;

  // Dónde vive en el árbol de secciones/subsecciones del sitio (ver
  // catalogo/categoria.entity.ts). Nullable porque un ítem puede quedar
  // sin clasificar temporalmente, pero sin categoría no aparece en el
  // navbar público.
  @ManyToOne(() => Categoria, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'categoria_id' })
  categoria: Relation<Categoria> | null;

  // Marca del producto (catálogo de marcas); sirve de filtro en la tienda. Opcional.
  @ManyToOne(() => Marca, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'marca_id' })
  marca: Relation<Marca> | null;

  // Otras secciones donde TAMBIÉN aparece el producto (además de su categoría principal): un mismo producto
  // puede estar, por ejemplo, en «Filtros» y en «Agua Salada». No se carga solo; hay que pedirlo con relations.
  @ManyToMany(() => Categoria)
  @JoinTable({
    name: 'inventario_item_categorias',
    joinColumn: { name: 'item_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'categoria_id', referencedColumnName: 'id' },
  })
  categoriasExtra?: Relation<Categoria[]>;

  // Si aparece en la sección "Destacados" de la página pública.
  @Column({ type: 'boolean', default: false })
  destacado: boolean;

  // Si en la tienda en línea se puede retirar también en los acuarios de consignación (ej. la sal).
  // Falso = solo se retira en el local principal, que es lo normal.
  @Column({ type: 'boolean', name: 'retiro_consignacion', default: false })
  retiroConsignacion: boolean;

  // Bonificación en ventas AL POR MAYOR: por cada `promoLleve` unidades que lleva el
  // cliente se le regalan `promoRegalo` (ej. lleve 3, 1 gratis). Ambas vacías = el
  // producto no tiene promoción. Es opcional por producto.
  @Column({ type: 'int', name: 'promo_lleve', nullable: true })
  promoLleve: number | null;

  @Column({ type: 'int', name: 'promo_regalo', nullable: true })
  promoRegalo: number | null;

  // Ruta pública de la foto (ej. /uploads/inventario/xxxx.jpg), servida
  // como archivo estático — ver ServeStaticModule en app.module.ts.
  @Column({ type: 'varchar', name: 'imagen_url', nullable: true })
  imagenUrl: string | null;

  @ManyToOne(() => Usuario, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'creado_por_id' })
  creadoPor: Relation<Usuario> | null;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn: Date;

  @UpdateDateColumn({ name: 'actualizado_en' })
  actualizadoEn: Date;
}
