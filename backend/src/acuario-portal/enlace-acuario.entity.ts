import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import type { DatosLiquidacion } from '../consignacion/liquidacion-pdf.js';

export type TipoEnlaceAcuario = 'liquidacion' | 'portal' | 'entrega';

// Enlaces con token para el acuario. Una liquidación enlaza un documento congelado
// (snapshot) que vence a los 5 días. El portal es un enlace permanente para pedir
// reposición; al generar uno nuevo se revoca el anterior. La entrega es el enlace de UN pedido de
// reposición armado a mano por Conejo: el acuario ve lo que va a recibir y confirma con su firma.
@Entity({ name: 'enlaces_acuario' })
export class EnlaceAcuario {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'ubicacion_id' })
  ubicacionId: string;

  @Column({ type: 'varchar', length: 20 })
  tipo: TipoEnlaceAcuario;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 64, name: 'token_hash' })
  tokenHash: string;

  // Solo para tipo «entrega»: el pedido de reposición al que pertenece el enlace.
  @Column({ type: 'uuid', nullable: true, name: 'solicitud_id' })
  solicitudId: string | null;

  @Column({ type: 'varchar', length: 10, nullable: true })
  desde: string | null;

  @Column({ type: 'varchar', length: 10, nullable: true })
  hasta: string | null;

  // Los montos se congelan al crear el enlace: lo que firma el acuario no cambia si después se mueve el inventario.
  @Column({ type: 'jsonb', nullable: true })
  snapshot: Omit<DatosLiquidacion, 'codigo' | 'firma'> | null;

  @Column({ type: 'varchar', length: 64, nullable: true, name: 'documento_hash' })
  documentoHash: string | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'expira_en' })
  expiraEn: Date | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'revocado_en' })
  revocadoEn: Date | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'firmado_en' })
  firmadoEn: Date | null;

  @Column({ type: 'varchar', length: 120, nullable: true, name: 'firmante_nombre' })
  firmanteNombre: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true, name: 'firmante_cedula' })
  firmanteCedula: string | null;

  @Column({ type: 'text', nullable: true, name: 'firma_imagen' })
  firmaImagen: string | null;

  @Column({ type: 'varchar', length: 45, nullable: true, name: 'firmado_ip' })
  firmadoIp: string | null;

  @Column({ type: 'text', nullable: true })
  observacion: string | null;

  @Column({ type: 'uuid', nullable: true, name: 'creado_por_id' })
  creadoPorId: string | null;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn: Date;
}
