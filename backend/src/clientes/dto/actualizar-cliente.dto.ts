import { IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { TipoCliente } from '../../common/enums/tipo-cliente.enum.js';

// Lo que el personal puede tocar desde el panel. El correo y la contraseña
// siguen siendo del cliente (son de su cuenta en la tienda).
export class ActualizarClienteDto {
  @IsOptional()
  @IsBoolean()
  activo?: boolean;

  // Pasar a Mayorista lo aprueba el administrador o quien tenga clientes.gestionar.
  @IsOptional()
  @IsIn([TipoCliente.DETALLE, TipoCliente.MAYORISTA])
  tipoCliente?: TipoCliente.DETALLE | TipoCliente.MAYORISTA;

  // Autoriza (o quita) la consignación. Solo aplica a mayoristas.
  @IsOptional()
  @IsBoolean()
  consignacionHabilitada?: boolean;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  nombre?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  telefono?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  ubicacion?: string;
}
