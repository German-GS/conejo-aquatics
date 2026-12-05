import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export type TipoPedidoSeguimiento = 'web' | 'acuario';

// Historial de cada pedido: cada cambio de etapa queda con su quién, cuándo y una nota.
@Entity({ name: 'seguimiento_eventos' })
@Index(['tipo', 'pedidoId'])
export class SeguimientoEvento {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 10 })
  tipo: TipoPedidoSeguimiento;

  @Column({ type: 'uuid', name: 'pedido_id' })
  pedidoId: string;

  @Column({ type: 'varchar', length: 20, nullable: true, name: 'etapa_anterior' })
  etapaAnterior: string | null;

  @Column({ type: 'varchar', length: 20, name: 'etapa_nueva' })
  etapaNueva: string;

  @Column({ type: 'text', nullable: true })
  nota: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true, name: 'usuario_nombre' })
  usuarioNombre: string | null;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn: Date;
}
