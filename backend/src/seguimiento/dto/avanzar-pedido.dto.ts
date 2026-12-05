import { Type } from 'class-transformer';
import { ArrayMaxSize, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { LineaEnvioSolicitudDto } from '../../acuario-portal/dto/acuario-portal.dto.js';

export class AvanzarPedidoDto {
  @IsString()
  @MaxLength(20)
  etapa: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  nota?: string;

  // Solo al pasar a «listo para enviar» en una reposición de acuario: cuánto sale de cada producto.
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => LineaEnvioSolicitudDto)
  @ArrayMaxSize(50)
  lineas?: LineaEnvioSolicitudDto[];
}
