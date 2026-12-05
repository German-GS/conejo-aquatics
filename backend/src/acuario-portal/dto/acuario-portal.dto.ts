import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export class EnlaceLiquidacionDto {
  @IsOptional()
  @Matches(FECHA, { message: 'Las fechas tienen que venir como AAAA-MM-DD.' })
  desde?: string;

  @IsOptional()
  @Matches(FECHA, { message: 'Las fechas tienen que venir como AAAA-MM-DD.' })
  hasta?: string;
}

// Firma del acuario sobre la liquidación: quién recibe, cédula, la firma dibujada y una observación opcional.
export class FirmarAcuarioDto {
  @IsString()
  @MinLength(3, { message: 'Escribí el nombre de quien firma.' })
  @MaxLength(120)
  nombre: string;

  @Matches(/^[A-Za-z0-9-]{6,20}$/, { message: 'Indicá una cédula válida.' })
  cedula: string;

  @IsString()
  @MaxLength(300_000)
  firma: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  observacion?: string;
}

export class LineaSolicitudAcuarioDto {
  @IsUUID()
  itemId: string;

  @IsInt()
  @Min(1, { message: 'La cantidad tiene que ser al menos 1.' })
  @Max(500, { message: 'Para una cantidad tan grande escribinos por WhatsApp.' })
  cantidad: number;
}

export class CrearSolicitudAcuarioDto {
  @ValidateNested({ each: true })
  @Type(() => LineaSolicitudAcuarioDto)
  @ArrayMinSize(1, { message: 'Agregá al menos un producto.' })
  @ArrayMaxSize(50)
  lineas: LineaSolicitudAcuarioDto[];

  @IsOptional()
  @IsString()
  @MaxLength(300)
  nota?: string;
}

export class LineaEnvioSolicitudDto {
  @IsUUID()
  itemId: string;

  @IsInt()
  @Min(0)
  @Max(500)
  cantidad: number;
}

// Conejo indica cuánto envía de cada línea (puede ser menos de lo pedido, o 0).
export class EnviarSolicitudAcuarioDto {
  @ValidateNested({ each: true })
  @Type(() => LineaEnvioSolicitudDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  lineas: LineaEnvioSolicitudDto[];
}

export class LineaRecepcionDto {
  @IsUUID()
  itemId: string;

  @IsInt()
  @Min(0)
  @Max(500)
  recibida: number;
}

export class RecibirSolicitudAcuarioDto {
  @ValidateNested({ each: true })
  @Type(() => LineaRecepcionDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  lineas: LineaRecepcionDto[];

  @IsString()
  @MinLength(3, { message: 'Escribí el nombre de quien recibe.' })
  @MaxLength(120)
  nombre: string;

  @Matches(/^[A-Za-z0-9-]{6,20}$/, { message: 'Indicá una cédula válida.' })
  cedula: string;

  @IsString()
  @MaxLength(300_000)
  firma: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  observacion?: string;
}
