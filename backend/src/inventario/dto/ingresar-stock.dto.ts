import { IsInt, IsOptional, IsPositive, IsUUID, Min } from 'class-validator';

export class IngresarStockDto {
  @IsInt()
  @IsPositive({ message: 'La cantidad a ingresar debe ser mayor a 0.' })
  cantidad: number;

  // Obligatorio: sin esto, Contabilidad no puede asentar el ingreso.
  @Min(0)
  costoUnitario: number;

  // Dónde entra la mercancía. Si no se indica, va a la ubicación principal.
  @IsOptional()
  @IsUUID()
  ubicacionId?: string;
}
