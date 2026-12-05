import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

export class LineaRecepcionEnvioDto {
  @IsUUID()
  lineaId: string;

  @IsInt()
  @Min(0)
  @Max(100_000)
  recibida: number;
}

// Recepción del envío: lo que llegó por línea, quién recibe, su cédula y la firma dibujada.
export class RecibirEnvioDto {
  @ValidateNested({ each: true })
  @Type(() => LineaRecepcionEnvioDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  lineas: LineaRecepcionEnvioDto[];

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
