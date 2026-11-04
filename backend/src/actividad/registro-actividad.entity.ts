import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Usuario } from '../usuarios/usuario.entity.js';

export type CambioCampo = { campo: string; antes: string | null; despues: string | null };

// Bitácora de modificaciones del catálogo e inventario: quién hizo qué y
// cuándo. Solo se agrega, nunca se edita ni se borra (igual que el kardex
// y los asientos). Guarda una copia del nombre del usuario y del ítem tal
// como eran en ese momento, para que el registro siga leyéndose aunque
// después se borre el producto o la cuenta.
@Entity({ name: 'registro_actividad' })
@Index(['creadoEn'])
export class RegistroActividad {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Usuario, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'usuario_id' })
  usuario: Relation<Usuario> | null;

  @Column({ type: 'varchar', length: 120, name: 'usuario_nombre' })
  usuarioNombre: string;

  // catalogo | inventario | facturacion | clientes | usuarios | seguridad | sistema
  @Column({ type: 'varchar', length: 20 })
  area: string;

  // item_crear, item_editar, item_eliminar, item_imagen, stock_ingreso,
  // stock_ajuste, lote_ingreso, lote_disponible, mortalidad, importacion,
  // categoria_crear, categoria_editar, categoria_eliminar, factura_crear,
  // factura_anular, pago_registrar, pago_anular, cliente_crear, cliente_editar,
  // usuario_crear, usuario_editar, usuario_eliminar, usuario_password,
  // usuario_password_propia, usuario_permiso, login_fallido,
  // intento_bloqueado, acceso_denegado, sesiones_cerradas, asiento_manual,
  // asiento_reversado, exportacion
  @Column({ type: 'varchar', length: 40 })
  accion: string;

  @Column({ type: 'varchar', length: 20, name: 'entidad_tipo' })
  entidadTipo: string;

  @Column({ type: 'uuid', name: 'entidad_id', nullable: true })
  entidadId: string | null;

  @Column({ type: 'varchar', length: 200, name: 'entidad_nombre', nullable: true })
  entidadNombre: string | null;

  @Column({ type: 'text' })
  descripcion: string;

  // De dónde vino (solo eventos de seguridad).
  @Column({ type: 'varchar', length: 64, nullable: true })
  ip: string | null;

  // Qué campos cambiaron y de qué a qué (solo ediciones).
  @Column({ type: 'jsonb', nullable: true })
  cambios: CambioCampo[] | null;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn: Date;
}
