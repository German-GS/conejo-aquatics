import {
  Column,
  CreateDateColumn,
  Entity,
  Generated,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Factura } from './factura.entity.js';
import { Usuario } from '../usuarios/usuario.entity.js';
import { NotaCreditoLinea } from './nota-credito-linea.entity.js';

// Devolución parcial o total de una factura ya emitida. No se edita ni se
// borra: reversa, por lo devuelto, la venta y el costo en el mayor, regresa
// la mercancía al inventario y, si la factura ya estaba pagada, devuelve el
// dinero. Un documento interno más (no es una nota de crédito electrónica).
@Entity({ name: 'notas_credito' })
export class NotaCredito {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Consecutivo propio, independiente del de las facturas.
  @Column({ type: 'int', unique: true })
  @Generated('increment')
  numeroConsecutivo: number;

  @ManyToOne(() => Factura, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'factura_id' })
  factura: Relation<Factura>;

  @Column({ type: 'date' })
  fecha: Date;

  @Column({ type: 'varchar', length: 200 })
  motivo: string;

  @OneToMany(() => NotaCreditoLinea, (l) => l.notaCredito, { cascade: true })
  lineas: Relation<NotaCreditoLinea>[];

  // Total de la nota (neto de descuentos, como lo cobró la factura).
  @Column('numeric', { precision: 12, scale: 2 })
  total: string;

  // Dinero que se devolvió al cliente con esta nota (0 si la factura estaba sin pagar).
  @Column('numeric', { precision: 12, scale: 2, default: 0 })
  reembolso: string;

  @ManyToOne(() => Usuario, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'creado_por' })
  creadoPor: Relation<Usuario>;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn: Date;
}
