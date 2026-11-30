import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

// El tipo de una ubicación no se cambia: un local no pasa a acuario ni al revés
// sin revisar antes qué existencias tiene.
export class ActualizarUbicacionDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  nombre?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  direccion?: string;

  @IsOptional()
  @IsBoolean()
  activa?: boolean;
}
