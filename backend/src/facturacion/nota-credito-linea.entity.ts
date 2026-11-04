import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, type Relation } from 'typeorm';
import { NotaCredito } from './nota-credito.entity.js';
import { FacturaLinea } from './factura-linea.entity.js';

@Entity({ name: 'nota_credito_lineas' })
export class NotaCreditoLinea {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => NotaCredito, (n) => n.lineas, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'nota_credito_id' })
  notaCredito: Relation<NotaCredito>;

  @ManyToOne(() => FacturaLinea, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'factura_linea_id' })
  facturaLinea: Relation<FacturaLinea>;

  // Copia del nombre tal como se facturó.
  @Column({ type: 'varchar', length: 200 })
  descripcion: string;

  @Column('int')
  cantidad: number;

  // Monto devuelto por esta línea: ya neto de los descuentos de la factura.
  @Column('numeric', { precision: 12, scale: 2 })
  subtotal: string;
}
