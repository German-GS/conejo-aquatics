import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import type { DatosEnvio } from './comprobante-envio-pdf.js';

// Comprobante de envío de productos de una factura: el documento se congela al generar el enlace y el
// cliente (acuario o mayorista) lo abre con el token, confirma lo que recibió y firma. En la base solo
// se guarda el hash del token.
@Entity({ name: 'envios_producto' })
export class EnvioProducto {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid', name: 'factura_id' })
  facturaId: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 64, name: 'token_hash' })
  tokenHash: string;

  @Column({ type: 'jsonb' })
  snapshot: DatosEnvio;

  @Column({ type: 'varchar', length: 64, name: 'documento_hash' })
  documentoHash: string;

  @Column({ type: 'timestamptz', nullable: true, name: 'revocado_en' })
  revocadoEn: Date | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'recibido_en' })
  recibidoEn: Date | null;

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

  // Lo que el cliente confirmó recibir por línea de la factura.
  @Column({ type: 'jsonb', nullable: true, name: 'lineas_recibidas' })
  lineasRecibidas: { lineaId: string; recibida: number }[] | null;

  @Column({ type: 'uuid', nullable: true, name: 'creado_por_id' })
  creadoPorId: string | null;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn: Date;
}
