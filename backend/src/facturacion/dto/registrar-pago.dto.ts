import { IsEnum, Matches, IsNumber, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';
import { MetodoPago } from '../../common/enums/metodo-pago.enum.js';

export class RegistrarPagoDto {
  @IsUUID()
  facturaId: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  monto: number;

  @IsEnum(MetodoPago)
  metodo: MetodoPago;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  referencia?: string;

  // Fecha real del abono (YYYY-MM-DD). Solo se acepta en ventas históricas;
  // en las demás el cobro es de hoy.
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha debe ser AAAA-MM-DD.' })
  fecha?: string;
}
