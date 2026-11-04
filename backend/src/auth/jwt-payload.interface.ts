import { Rol } from '../common/enums/rol.enum.js';

export interface JwtPayload {
  sub: string; // usuario.id
  email: string;
  rol: Rol;
  // Versión de sesión (ver Usuario.tokenVersion). Los tokens anteriores a esto no la traen: cuentan como 0.
  tv?: number;
}
