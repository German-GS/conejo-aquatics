import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { InventarioItem } from '../inventario/inventario-item.entity.js';
import { Ubicacion } from '../inventario/ubicacion.entity.js';
import { Usuario } from '../usuarios/usuario.entity.js';

// Venta que hace un acuario con mercancía de Conejo Aquatics en consignación.
// La factura la emite el acuario; acá solo queda el registro para descontar el
// inventario y calcular la comisión.
@Entity({ name: 'ventas_consignacion' })
export class VentaConsignacion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Ubicacion, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'ubicacion_id' })
  ubicacion: Relation<Ubicacion>;

  @ManyToOne(() => InventarioItem, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'item_id' })
  item: Relation<InventarioItem>;

  @Column('int')
  cantidad: number;

  // Precio de lista (detalle) al momento de la venta.
  @Column('numeric', { precision: 12, scale: 2, name: 'precio_unitario' })
  precioUnitario: string;

  @Column('numeric', { precision: 12, scale: 2 })
  total: string;

  @Column('numeric', { precision: 12, scale: 2, name: 'costo_unitario', nullable: true })
  costoUnitario: string | null;

  @Column({ type: 'date', name: 'fecha_venta' })
  fechaVenta: string;

  // Número de la factura que emitió el acuario, si lo anotaron.
  @Column({ type: 'varchar', length: 80, name: 'factura_acuario', nullable: true })
  facturaAcuario: string | null;

  @Column({ type: 'boolean', default: false })
  anulada: boolean;

  @ManyToOne(() => Usuario, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'creado_por_id' })
  creadoPor: Relation<Usuario> | null;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn: Date;
}
