import { IsNumber, IsPositive } from 'class-validator';

export class MontoAcuarioDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'El monto tiene que ser mayor a 0.' })
  monto: number;
}
