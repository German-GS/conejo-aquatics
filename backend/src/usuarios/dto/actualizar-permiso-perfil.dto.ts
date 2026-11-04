import { IsBoolean, IsEnum } from 'class-validator';
import { Permiso } from '../../common/enums/permiso.enum.js';
import { Rol } from '../../common/enums/rol.enum.js';

// Otorgar o quitar un permiso a todo un perfil (todos los bodegueros o todos los vendedores).
export class ActualizarPermisoPerfilDto {
  @IsEnum(Rol)
  rol: Rol;

  @IsEnum(Permiso)
  permiso: Permiso;

  @IsBoolean()
  concedido: boolean;
}
