import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TipoCliente } from '../common/enums/tipo-cliente.enum.js';

// Cuenta de un cliente de la tienda en línea — separada por completo de
// Usuario (cuentas del personal: administrador/bodeguero/vendedor). Un
// cliente nunca tiene permisos ni acceso al panel administrativo; solo
// puede comprar y ver sus propios datos.
@Entity({ name: 'clientes' })
export class Cliente {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 120 })
  nombre: string;

  // Null para clientes importados de registros históricos (Excel de
  // ventas pasadas): existen para poder facturarles, no tienen cuenta
  // en la tienda en línea ni forma de iniciar sesión.
  @Column({ type: 'varchar', unique: true, length: 160, nullable: true })
  email: string | null;

  @Column({ type: 'varchar', name: 'password_hash', nullable: true })
  passwordHash: string | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  telefono: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  ubicacion: string | null;

  @Column({
    type: 'enum',
    enum: TipoCliente,
    default: TipoCliente.DETALLE,
  })
  tipoCliente: TipoCliente;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  // Solo para mayoristas: habilita tener un acuario en consignación. Es una autorización
  // manual (no todos los mayoristas la tienen).
  @Column({ type: 'boolean', name: 'consignacion_habilitada', default: false })
  consignacionHabilitada: boolean;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn: Date;
}
