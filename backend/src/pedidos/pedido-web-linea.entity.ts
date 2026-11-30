import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, type Relation } from 'typeorm';
import { InventarioItem } from '../inventario/inventario-item.entity.js';
import { PedidoWeb } from './pedido-web.entity.js';

@Entity({ name: 'pedido_web_lineas' })
export class PedidoWebLinea {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => PedidoWeb, (pedido) => pedido.lineas, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'pedido_id' })
  pedido: Relation<PedidoWeb>;

  @ManyToOne(() => InventarioItem, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'item_id' })
  item: Relation<InventarioItem>;

  @Column('int')
  cantidad: number;

  @Column('numeric', { precision: 12, scale: 2, name: 'precio_unitario' })
  precioUnitario: string;

  @Column('numeric', { precision: 12, scale: 2 })
  subtotal: string;
}
