import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  type Relation,
} from 'typeorm';
import { InventarioItem } from './inventario-item.entity.js';
import { Ubicacion } from './ubicacion.entity.js';

// Existencias de un producto en cada ubicación. Es un caché de lo que dice
// el kardex (igual que inventario_items.stock, que sigue siendo el total):
// se toca solo con UbicacionesService.aplicar(), en la misma transacción
// que el movimiento que lo causa.
@Entity({ name: 'stock_ubicacion' })
@Index('uq_stock_item_ubicacion', ['item', 'ubicacion'], { unique: true })
export class StockUbicacion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => InventarioItem, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'item_id' })
  item: Relation<InventarioItem>;

  @ManyToOne(() => Ubicacion, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'ubicacion_id' })
  ubicacion: Relation<Ubicacion>;

  @Column('int', { default: 0 })
  cantidad: number;

  @UpdateDateColumn({ name: 'actualizado_en' })
  actualizadoEn: Date;
}
