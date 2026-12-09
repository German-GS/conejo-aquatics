import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Catálogo de marcas (Jebao, Mantis, Aquaforest…): cada producto puede tener una. Se administra en
// Configuración → Página y se usa de filtro en la tienda en línea.
@Entity({ name: 'marcas' })
export class Marca {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 80, unique: true })
  nombre: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  slug: string;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn: Date;
}
