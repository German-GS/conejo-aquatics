import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { TipoCliente } from '../../common/enums/tipo-cliente.enum.js';

// Para cuando el personal da de alta a un cliente a mano (llamó por
// teléfono, vino a la tienda, se está facturando en el momento) en vez de
// que se registre solo desde la tienda en línea. Lo único obligatorio es el
// nombre: el correo y la contraseña solo hacen falta si el cliente va a
// tener cuenta en la tienda en línea.
export class CrearClienteDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  nombre: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres.' })
  password?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  telefono?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  ubicacion?: string;

  // El cliente de mostrador (anónimo) lo crea el sistema: no se da de alta a mano.
  @IsOptional()
  @IsIn([TipoCliente.DETALLE, TipoCliente.MAYORISTA])
  tipoCliente?: TipoCliente.DETALLE | TipoCliente.MAYORISTA;
}
