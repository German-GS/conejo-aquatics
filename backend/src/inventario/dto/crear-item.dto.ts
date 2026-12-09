import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsInt, IsOptional, IsPositive, IsString, IsUUID, Max, Min, MinLength } from 'class-validator';
import { TipoItem } from '../../common/enums/tipo-item.enum.js';
import { UnidadMedida } from '../../common/enums/unidad-medida.enum.js';

// Sin `stock`: un ítem nuevo siempre arranca en 0. El stock se agrega
// después con un ingreso real (POST /inventario/:id/lotes para animales
// vivos, POST /inventario/:id/ingreso para mercancía general), para que
// quede su propio movimiento en el kardex desde el primer momento.
export class CrearItemDto {
  @IsString()
  @MinLength(2)
  nombre: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  codigo?: string;

  @IsEnum(TipoItem)
  tipo: TipoItem;

  @IsOptional()
  @IsString()
  descripcion?: string;

  @IsOptional()
  @IsEnum(UnidadMedida)
  unidadMedida?: UnidadMedida;

  @IsPositive({ message: 'El precio de detalle debe ser mayor a 0.' })
  precioDetalle: number;

  @IsPositive({ message: 'El precio de mayoreo debe ser mayor a 0.' })
  precioMayoreo: number;

  // false = producto que no se vende al por mayor (no tiene precio de mayoreo propio). Por defecto sí se vende.
  @IsOptional()
  @IsBoolean()
  ventaMayoreo?: boolean;

  @IsOptional()
  @Min(0)
  costoUnitario?: number;

  // Solo para mercancía que se consigna en un acuario: lo que nos paga el acuario por unidad.
  @IsOptional()
  @Min(0)
  precioAcuario?: number | null;

  // Dónde va a aparecer en el navbar del sitio (sección/subsección). Se
  // puede dejar sin clasificar y asignarla después.
  @IsOptional()
  @IsUUID()
  categoriaId?: string;

  // Marca del producto (del catálogo de marcas). null/ausente = sin marca.
  @IsOptional()
  @IsUUID()
  marcaId?: string | null;

  // Otras secciones donde también aparece (además de la principal).
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsUUID('all', { each: true })
  categoriasExtraIds?: string[];

  @IsOptional()
  @IsBoolean()
  destacado?: boolean;

  @IsOptional()
  @IsBoolean()
  retiroConsignacion?: boolean;

  // Promoción al por mayor: «lleve N, regalan M». Las dos juntas o ninguna (null las quita).
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  promoLleve?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  promoRegalo?: number | null;
}
