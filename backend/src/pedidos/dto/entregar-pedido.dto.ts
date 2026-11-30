import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { MetodoPago } from '../../common/enums/metodo-pago.enum.js';

export class EntregarPedidoDto {
  // Cómo pagó el cliente al recoger (SINPE, transferencia, efectivo o tarjeta).
  @IsEnum(MetodoPago, { message: 'Indicá cómo pagó el cliente.' })
  metodoPago: MetodoPago;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  referencia?: string;
}
