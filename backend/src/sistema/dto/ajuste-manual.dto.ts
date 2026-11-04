import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class LineaAjusteDto {
  @IsString()
  @Matches(/^\d{4}$/, { message: 'Código de cuenta inválido.' })
  codigoCuenta: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999_999_999)
  debe?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999_999_999)
  haber?: number;
}

export class AjusteManualDto {
  @IsString()
  @MinLength(10, { message: 'Explicá el motivo (al menos 10 caracteres).' })
  @MaxLength(180)
  motivo: string;

  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => LineaAjusteDto)
  lineas: LineaAjusteDto[];
}

export class ReversarAsientoDto {
  @IsString()
  @MinLength(10, { message: 'Explicá el motivo (al menos 10 caracteres).' })
  @MaxLength(180)
  motivo: string;
}
