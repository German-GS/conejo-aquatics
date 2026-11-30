import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { CondicionPago } from '../../common/enums/condicion-pago.enum.js';
import { MetodoPago } from '../../common/enums/metodo-pago.enum.js';
import { TipoVenta } from '../../common/enums/tipo-venta.enum.js';

export class LineaFacturaDto {
  @IsUUID()
  itemId: string;

  @IsInt()
  @Min(1)
  cantidad: number;

  // Descuento en colones sobre ESTA línea (la pantalla permite escribirlo en %
  // o en ₡ y manda siempre el monto). El precio unitario ya no se escribe a
  // mano: sale de la lista del tipo de venta, y rebajarlo es dar descuento.
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  descuento?: number;
}

// Un pago de una factura de contado (se puede pagar combinado: parte en
// efectivo, parte con tarjeta…).
export class PagoInicialDto {
  @IsEnum(MetodoPago)
  metodo: MetodoPago;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  monto: number;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  referencia?: string;

  // Efectivo entregado por el cliente (para el vuelto). Solo en efectivo.
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  recibido?: number;
}

export class CrearFacturaDto {
  @IsUUID()
  clienteId: string;

  // Cómo se vende: al por mayor (tiendas, lista de precios de mayoreo) o al
  // detalle (público, lista de detalle). Se marca al facturar — no sale del
  // tipo del cliente — y define tanto el precio de cada producto como la
  // clasificación de la venta en los informes.
  @IsEnum(TipoVenta, { message: 'Indicá si la venta es al por mayor o al detalle.' })
  tipoVenta: TipoVenta;

  @IsEnum(CondicionPago)
  condicionPago: CondicionPago;

  // Solo crédito: en cuántos días vence (se cuenta desde la emisión).
  @ValidateIf((o: CrearFacturaDto) => o.condicionPago === CondicionPago.CREDITO)
  @IsInt()
  @Min(1)
  @Max(365)
  diasCredito?: number;

  // Solo contado: cómo pagó. Los pagos se registran junto con la factura y
  // tienen que sumar exactamente el total.
  @ValidateIf((o: CrearFacturaDto) => o.condicionPago === CondicionPago.CONTADO)
  @IsArray()
  @ArrayMinSize(1, { message: 'Indicá cómo se pagó la factura de contado.' })
  @ArrayMaxSize(6)
  @ValidateNested({ each: true })
  @Type(() => PagoInicialDto)
  pagos?: PagoInicialDto[];

  // De qué ubicación sale la mercancía (local principal o un acuario). Si no se indica, el principal.
  @IsOptional()
  @IsUUID()
  ubicacionId?: string;

  // Descuento en colones sobre el total de la factura (además de los de línea).
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  descuento?: number;

  // Obligatorio cuando hay algún descuento.
  @IsOptional()
  @IsString()
  @MaxLength(200)
  motivoDescuento?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  nota?: string;

  // «A nombre de» (útil con el cliente de mostrador).
  @IsOptional()
  @IsString()
  @MaxLength(120)
  nombreCliente?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'La factura necesita al menos un producto.' })
  @ValidateNested({ each: true })
  @Type(() => LineaFacturaDto)
  lineas: LineaFacturaDto[];
}
