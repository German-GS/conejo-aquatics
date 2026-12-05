import { Column, CreateDateColumn, Entity, Generated, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import type { Etapa } from '../seguimiento/etapas.js';

// Pedido de reposición que hace el acuario desde su portal. No cobra nada: al pasar a
// «en camino» se traslada mercancía del local principal al acuario, y la venta se liquida después.
// Etapas: recibido → preparación → listo para enviar → en camino → enviado → recibido firmado
// (la firma la pone el acuario en su portal). También puede quedar cancelado antes de salir.
@Entity({ name: 'solicitudes_acuario' })
export class SolicitudAcuario {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Consecutivo legible (Reposición #N). Secuencia de Postgres: no se repite.
  @Column({ type: 'int', unique: true })
  @Generated('increment')
  numero: number;

  @Column({ type: 'uuid', name: 'ubicacion_id' })
  ubicacionId: string;

  @Column({ type: 'varchar', length: 20, default: 'recibido' })
  etapa: Etapa;

  @Column({ type: 'timestamptz', name: 'etapa_en', default: () => 'now()' })
  etapaEn: Date;

  @Column({ type: 'text', nullable: true })
  nota: string | null;

  @OneToMany(() => SolicitudAcuarioLinea, (l) => l.solicitud, { cascade: true })
  lineas: SolicitudAcuarioLinea[];

  @Column({ type: 'timestamptz', nullable: true, name: 'enviada_en' })
  enviadaEn: Date | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'recibida_en' })
  recibidaEn: Date | null;

  @Column({ type: 'varchar', length: 120, nullable: true, name: 'firmante_nombre' })
  firmanteNombre: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true, name: 'firmante_cedula' })
  firmanteCedula: string | null;

  @Column({ type: 'text', nullable: true, name: 'firma_imagen' })
  firmaImagen: string | null;

  @Column({ type: 'varchar', length: 45, nullable: true, name: 'firmado_ip' })
  firmadoIp: string | null;

  @Column({ type: 'text', nullable: true, name: 'observacion_recepcion' })
  observacionRecepcion: string | null;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn: Date;
}

@Entity({ name: 'solicitudes_acuario_lineas' })
export class SolicitudAcuarioLinea {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => SolicitudAcuario, (s) => s.lineas, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'solicitud_id' })
  solicitud: SolicitudAcuario;

  @Column({ type: 'uuid', name: 'item_id' })
  itemId: string;

  @Column({ type: 'varchar', length: 200, name: 'nombre_item' })
  nombreItem: string;

  @Column({ type: 'int' })
  pedida: number;

  // Lo que Conejo realmente envió (puede ser menos que lo pedido).
  @Column({ type: 'int', nullable: true })
  enviada: number | null;

  // Lo que el acuario confirma que le llegó.
  @Column({ type: 'int', nullable: true })
  recibida: number | null;
}
