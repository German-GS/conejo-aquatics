import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { TipoUbicacion } from '../common/enums/tipo-ubicacion.enum.js';

// Un punto donde hay existencias: el local y los acuarios con consignación.
// Exactamente una ubicación es la principal: es la que se usa por defecto en
// ingresos, ajustes y ventas, y donde viven los lotes de animales vivos.
@Entity({ name: 'ubicaciones' })
export class Ubicacion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 120, unique: true })
  nombre: string;

  @Column({ type: 'enum', enum: TipoUbicacion, default: TipoUbicacion.PROPIA })
  tipo: TipoUbicacion;

  @Column({ type: 'varchar', length: 200, nullable: true })
  direccion: string | null;

  // Para los acuarios en consignación: el cliente mayorista (con consignación habilitada) dueño del punto.
  // Las ubicaciones creadas antes de existir este vínculo quedan sin cliente hasta que se asigne.
  @Column({ type: 'uuid', name: 'cliente_id', nullable: true })
  clienteId: string | null;

  @Column({ type: 'boolean', name: 'es_principal', default: false })
  esPrincipal: boolean;

  // Una ubicación inactiva no recibe ingresos, traslados ni ventas, pero su
  // historial se conserva.
  @Column({ type: 'boolean', default: true })
  activa: boolean;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn: Date;
}
