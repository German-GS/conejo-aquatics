import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class LineaPedidoWebDto {
  @IsUUID()
  itemId: string;

  @IsInt()
  @IsPositive({ message: 'La cantidad tiene que ser al menos 1.' })
  @Max(500, { message: 'Para una cantidad tan grande escribinos por WhatsApp.' })
  cantidad: number;

  // Dónde se retira esta línea. Sin él va al punto del pedido (el local). Solo los productos marcados
  // «se retira en consignación» pueden ir a un acuario.
  @IsOptional()
  @IsUUID()
  ubicacionId?: string;
}

export class CrearPedidoWebDto {
  @IsUUID()
  ubicacionId: string;

  @IsString()
  @MinLength(2, { message: 'Indicá tu nombre.' })
  @MaxLength(120)
  nombre: string;

  @Matches(/^[0-9+()\s-]{6,20}$/, { message: 'Indicá un teléfono válido para avisarte cuando esté listo.' })
  telefono: string;

  @IsOptional()
  @IsEmail({}, { message: 'El correo no es válido.' })
  @MaxLength(160)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  nota?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Agregá al menos un producto.' })
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => LineaPedidoWebDto)
  lineas: LineaPedidoWebDto[];
}
