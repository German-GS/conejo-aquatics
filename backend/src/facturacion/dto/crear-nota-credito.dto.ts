import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { MetodoPago } from '../../common/enums/metodo-pago.enum.js';

export class LineaNotaCreditoDto {
  @IsUUID()
  facturaLineaId: string;

  @IsInt()
  @Min(1)
  cantidad: number;
}

// Cómo se devuelve el dinero cuando la factura ya estaba pagada.
export class ReembolsoDto {
  @IsEnum(MetodoPago)
  metodo: MetodoPago;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  referencia?: string;
}

export class CrearNotaCreditoDto {
  @IsUUID()
  facturaId: string;

  @IsString()
  @MinLength(5, { message: 'Explicá el motivo de la devolución (al menos 5 caracteres).' })
  @MaxLength(200)
  motivo: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Elegí al menos un producto para devolver.' })
  @ValidateNested({ each: true })
  @Type(() => LineaNotaCreditoDto)
  lineas: LineaNotaCreditoDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => ReembolsoDto)
  reembolso?: ReembolsoDto;
}
