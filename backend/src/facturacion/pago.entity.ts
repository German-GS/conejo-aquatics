import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Factura } from './factura.entity.js';
import { Usuario } from '../usuarios/usuario.entity.js';
import { MetodoPago } from '../common/enums/metodo-pago.enum.js';

// Un cobro (total o abono) contra una factura. Cada pago genera su
// asiento (Caja y bancos contra Cuentas por cobrar). Nunca se borra: un
// pago equivocado se anula (se reversa su asiento y queda marcado).
// El saldo de una factura NO se guarda: es total − pagos no anulados.
@Entity({ name: 'pagos' })
export class Pago {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Factura, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'factura_id' })
  factura: Relation<Factura>;

  @Column('numeric', { precision: 12, scale: 2 })
  monto: string;

  @Column({ type: 'date' })
  fecha: Date;

  @Column({ type: 'enum', enum: MetodoPago })
  metodo: MetodoPago;

  // Efectivo entregado por el cliente (para calcular el vuelto). Solo pagos en efectivo.
  @Column('numeric', { precision: 12, scale: 2, nullable: true })
  recibido: string | null;

  // N.° de transferencia / SINPE / cheque, etc.
  @Column({ type: 'varchar', length: 80, nullable: true })
  referencia: string | null;

  // Comprobante de pago (foto o PDF): nombre del archivo en el almacenamiento privado
  // (carpeta «comprobantes») y su tipo. Se sirve solo con sesión, nunca por URL pública.
  @Column({ type: 'varchar', length: 120, nullable: true })
  comprobante: string | null;

  @Column({ type: 'varchar', length: 40, name: 'comprobante_tipo', nullable: true })
  comprobanteTipo: string | null;

  @Column({ type: 'boolean', default: false })
  anulado: boolean;

  @ManyToOne(() => Usuario, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'creado_por' })
  creadoPor: Relation<Usuario>;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn: Date;
}
