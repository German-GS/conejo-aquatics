import { IsEnum, IsInt, IsOptional, IsUUID } from 'class-validator';

export enum MotivoAjuste {
  MERMA = 'merma',
  CONTEO = 'conteo',
}

export class AjustarStockDto {
  // Puede ser negativo (se perdió/dañó mercancía) o positivo (el conteo
  // físico encontró más de lo que el sistema tenía registrado).
  @IsInt()
  cantidad: number;

  @IsEnum(MotivoAjuste)
  motivo: MotivoAjuste;

  // Ubicación donde se hizo el conteo o donde ocurrió la merma. Null = principal.
  @IsOptional()
  @IsUUID()
  ubicacionId?: string;
}
