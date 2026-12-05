import { IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { TipoUbicacion } from '../../common/enums/tipo-ubicacion.enum.js';

export class CrearUbicacionDto {
  @IsString()
  @MinLength(2, { message: 'Ponele un nombre a la ubicación.' })
  @MaxLength(120)
  nombre: string;

  @IsEnum(TipoUbicacion, { message: 'Indicá si es local propio o acuario en consignación.' })
  tipo: TipoUbicacion;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  direccion?: string;

  // Obligatorio para un acuario en consignación: el cliente mayorista con consignación habilitada.
  @IsOptional()
  @IsUUID()
  clienteId?: string;
}
