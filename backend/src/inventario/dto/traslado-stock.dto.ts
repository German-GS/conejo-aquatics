import { IsInt, IsPositive, IsUUID } from 'class-validator';

export class TrasladoStockDto {
  @IsUUID()
  desdeId: string;

  @IsUUID()
  haciaId: string;

  @IsInt()
  @IsPositive({ message: 'La cantidad a trasladar debe ser mayor a 0.' })
  cantidad: number;
}
