import {
  Column,
  CreateDateColumn,
  Entity,
  Generated,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  type Relation,
} from 'typeorm';
import { EstadoPedido } from '../common/enums/estado-pedido.enum.js';
import type { Etapa } from '../seguimiento/etapas.js';
import { Ubicacion } from '../inventario/ubicacion.entity.js';
import { Factura } from '../facturacion/factura.entity.js';
import { PedidoWebLinea } from './pedido-web-linea.entity.js';

@Entity({ name: 'pedidos_web' })
export class PedidoWeb {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Consecutivo legible para el cliente y el equipo. Secuencia de Postgres: nunca se repite.
  @Column({ type: 'int', unique: true })
  @Generated('increment')
  numero: number;

  // Punto donde recoge el cliente.
  @ManyToOne(() => Ubicacion, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'ubicacion_id' })
  ubicacion: Relation<Ubicacion>;

  @Column({ type: 'varchar', length: 120 })
  nombre: string;

  @Column({ type: 'varchar', length: 40 })
  telefono: string;

  @Column({ type: 'varchar', length: 160, nullable: true })
  email: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  nota: string | null;

  @Column({ type: 'enum', enum: EstadoPedido, default: EstadoPedido.PENDIENTE })
  estado: EstadoPedido;

  // Etapa del seguimiento (tablero). Complementa `estado`, que controla la reserva y la venta.
  @Column({ type: 'varchar', length: 20, nullable: true })
  etapa: Etapa | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'etapa_en' })
  etapaEn: Date | null;

  @Column('numeric', { precision: 12, scale: 2 })
  total: string;

  @OneToMany(() => PedidoWebLinea, (linea) => linea.pedido, { cascade: true })
  lineas: Relation<PedidoWebLinea>[];

  // Factura que se emitió al entregar el pedido.
  @ManyToOne(() => Factura, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'factura_id' })
  factura: Relation<Factura> | null;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn: Date;

  @UpdateDateColumn({ name: 'actualizado_en' })
  actualizadoEn: Date;
}
