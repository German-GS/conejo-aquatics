import { IsInt, IsOptional, IsPositive, IsString, IsUUID, MaxLength } from 'class-validator';

export class RegistrarVentaConsignacionDto {
  @IsUUID()
  ubicacionId: string;

  @IsUUID()
  itemId: string;

  @IsInt()
  @IsPositive({ message: 'La cantidad vendida debe ser mayor a 0.' })
  cantidad: number;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  facturaAcuario?: string;
}
