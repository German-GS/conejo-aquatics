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
import { Cliente } from '../clientes/cliente.entity.js';
import { Usuario } from '../usuarios/usuario.entity.js';
import { EstadoCobroFactura } from '../common/enums/estado-cobro-factura.enum.js';
import { CondicionPago } from '../common/enums/condicion-pago.enum.js';
import { TipoVenta } from '../common/enums/tipo-venta.enum.js';
import { FacturaLinea } from './factura-linea.entity.js';
import { Ubicacion } from '../inventario/ubicacion.entity.js';

// Facturación interna — documento de venta con numeración consecutiva,
// imprimible/exportable en PDF. NO es factura electrónica ante Hacienda
// (eso necesita certificado digital, XML firmado y CABYS por línea —
// un proyecto aparte, más grande y regulado). El "N.° de factura" acá
// es un consecutivo propio del sistema, no el consecutivo de 20 dígitos
// que exige el Ministerio de Hacienda.
@Entity({ name: 'facturas' })
export class Factura {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Respaldado por una secuencia de Postgres (vía @Generated) — atómico
  // bajo concurrencia, nunca se repite. Puede tener saltos si una
  // creación falla a medio camino; normal en este tipo de numeración.
  @Column({ type: 'int', unique: true })
  @Generated('increment')
  numeroConsecutivo: number;

  @ManyToOne(() => Cliente, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'cliente_id' })
  cliente: Relation<Cliente>;

  @Column({ type: 'date', name: 'fecha_emision' })
  fechaEmision: Date;

  // Venta al por mayor o al detalle (ver tipo-venta.enum.ts).
  @Column({ type: 'enum', enum: TipoVenta, name: 'tipo_venta', default: TipoVenta.DETALLE })
  tipoVenta: TipoVenta;

  // Contado se cobra al emitir (se registra el pago en el mismo acto).
  // Crédito vence `diasCredito` días después de la emisión; el saldo
  // queda en Cuentas por cobrar (1200) hasta que se registren pagos.
  @Column({
    type: 'enum',
    enum: CondicionPago,
    name: 'condicion_pago',
    default: CondicionPago.CREDITO,
  })
  condicionPago: CondicionPago;

  @Column({ type: 'int', name: 'dias_credito', nullable: true })
  diasCredito: number | null;

  @Column({ type: 'date', name: 'fecha_vencimiento', nullable: true })
  fechaVencimiento: Date | null;

  // Venta pasada cargada desde un registro externo (Excel). NO movió
  // inventario ni generó asientos: no existe en el kardex ni en el
  // mayor. Se ve y se imprime con su fecha original, pero sus montos no
  // entran a los totales contables.
  @Column({ type: 'boolean', default: false })
  historica: boolean;

  // Clave estable de la fila de origen: hace repetible la importación
  // (la misma venta nunca se carga dos veces).
  @Column({ type: 'varchar', length: 200, name: 'origen_clave', unique: true, nullable: true })
  origenClave: string | null;

  // Rebaja sobre la suma de las líneas (precio de lista − lo cobrado).
  @Column('numeric', { precision: 12, scale: 2, default: 0 })
  descuento: string;

  @Column({ type: 'text', nullable: true })
  nota: string | null;

  // Por qué se dio descuento (obligatorio cuando hay alguno).
  @Column({ type: 'varchar', length: 200, name: 'motivo_descuento', nullable: true })
  motivoDescuento: string | null;

  // «A nombre de»: para anotar quién compró cuando el cliente es el de mostrador.
  @Column({ type: 'varchar', length: 120, name: 'nombre_cliente', nullable: true })
  nombreCliente: string | null;

  // Total devuelto con notas de crédito. El total EFECTIVO de la factura es
  // total − devuelto; se mantiene en la misma transacción que cada nota.
  @Column('numeric', { precision: 12, scale: 2, default: 0 })
  devuelto: string;

  // Lo que nos debemos al acuario por las unidades vendidas aquí (ventas web desde un
  // acuario en consignación). Null = no aplica.
  @Column('numeric', { precision: 12, scale: 2, name: 'margen_acuario', nullable: true })
  margenAcuario: string | null;

  // De dónde salió la mercancía. Null = facturas anteriores a las ubicaciones.
  @ManyToOne(() => Ubicacion, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'ubicacion_id' })
  ubicacion: Relation<Ubicacion> | null;

  @OneToMany(() => FacturaLinea, (linea) => linea.factura, { cascade: true })
  lineas: Relation<FacturaLinea>[];

  @Column('numeric', { precision: 12, scale: 2 })
  total: string;

  @Column({
    type: 'enum',
    enum: EstadoCobroFactura,
    default: EstadoCobroFactura.POR_COBRAR,
  })
  estadoCobro: EstadoCobroFactura;

  @ManyToOne(() => Usuario, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'creado_por' })
  creadoPor: Relation<Usuario>;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn: Date;
}
