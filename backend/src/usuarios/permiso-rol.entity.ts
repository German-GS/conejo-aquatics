import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, Unique } from 'typeorm';

// Ajuste de un permiso para TODO un perfil (rol), por encima de lo que trae de
// fábrica (PERMISOS_POR_DEFECTO). Solo guarda lo que el administrador cambió: lo
// que no aparece acá sigue como viene de fábrica. El Administrador no se ajusta
// nunca (siempre tiene todos los permisos).
@Entity({ name: 'permisos_rol' })
@Unique(['rol', 'permiso'])
export class PermisoRol {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 30 })
  rol: string;

  @Column({ type: 'varchar', length: 60 })
  permiso: string;

  @Column({ type: 'boolean' })
  concedido: boolean;

  @Column({ type: 'uuid', name: 'actualizado_por', nullable: true })
  actualizadoPor: string | null;

  @CreateDateColumn({ name: 'actualizado_en' })
  actualizadoEn: Date;
}
