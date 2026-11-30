import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsUUID, Min, ValidateNested } from 'class-validator';

export class LineaConteoDto {
  @IsUUID()
  itemId: string;

  @IsInt()
  @Min(0, { message: 'La cantidad contada no puede ser negativa.' })
  contado: number;
}

export class ConteoAcuarioDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => LineaConteoDto)
  lineas: LineaConteoDto[];
}
