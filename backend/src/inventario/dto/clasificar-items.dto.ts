import { ArrayMaxSize, ArrayMinSize, IsArray, IsOptional, IsUUID } from 'class-validator';

// Reclasificación en bloque del catálogo: sobre los productos elegidos cambia la categoría principal,
// agrega secciones extra y/o las quita. Todo opcional; lo que no viene no se toca.
export class ClasificarItemsDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'Elegí al menos un producto.' })
  @ArrayMaxSize(1000)
  @IsUUID('all', { each: true })
  itemIds: string[];

  // Categoría principal nueva; null la quita (queda sin clasificar).
  @IsOptional()
  @IsUUID()
  categoriaId?: string | null;

  // Marca nueva para todos los productos elegidos; null los deja sin marca.
  @IsOptional()
  @IsUUID()
  marcaId?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsUUID('all', { each: true })
  agregar?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsUUID('all', { each: true })
  quitar?: string[];
}
