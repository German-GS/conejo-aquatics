import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Rol } from '../common/enums/rol.enum.js';
import { UsuarioPermiso } from './usuario-permiso.entity.js';

@Entity({ name: 'usuarios' })
export class Usuario {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 120 })
  nombre: string;

  @Column({ type: 'varchar', unique: true, length: 160 })
  email: string;

  @Column({ type: 'varchar', name: 'password_hash' })
  passwordHash: string;

  @Column({ type: 'enum', enum: Rol })
  rol: Rol;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  // Cuenta del sistema (respaldo de acceso): ningún administrador puede
  // editarla, desactivarla, borrarla, resetearle la contraseña ni tocarle
  // los permisos. No se puede marcar desde la API — solo desde el seed o
  // directo en la base de datos, a propósito.
  @Column({ type: 'boolean', default: false })
  protegido: boolean;

  // Versión de las sesiones de esta cuenta: cada token lleva la que tenía al
  // emitirse. Subirla (ej. "cerrar todas las sesiones", o restablecer la
  // contraseña) invalida al instante todos los tokens ya emitidos.
  @Column({ type: 'int', name: 'token_version', default: 0 })
  tokenVersion: number;

  @Column({ type: 'timestamptz', name: 'ultimo_acceso', nullable: true })
  ultimoAcceso: Date | null;

  // Presencia: la última petición autenticada de la cuenta y desde dónde (ver MonitorService).
  // Alimenta "quién está conectado" de la pantalla Estado del sistema.
  @Column({ type: 'timestamptz', name: 'ultima_actividad', nullable: true })
  ultimaActividad: Date | null;

  @Column({ type: 'varchar', length: 64, name: 'ultima_ip', nullable: true })
  ultimaIp: string | null;

  @Column({ type: 'varchar', length: 200, name: 'ultimo_dispositivo', nullable: true })
  ultimoDispositivo: string | null;

  @OneToMany(() => UsuarioPermiso, (permiso) => permiso.usuario)
  permisos: Relation<UsuarioPermiso>[];

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn: Date;
}
