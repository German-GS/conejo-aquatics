import { Body, Controller, Get, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { ipDe } from '../actividad/actividad.service.js';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { CambiarPasswordDto } from './dto/cambiar-password.dto.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { CurrentUser } from './decorators/current-user.decorator.js';
import { UsuariosService } from '../usuarios/usuarios.service.js';
import type { UsuarioAutenticado } from './usuario-autenticado.interface.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly usuariosService: UsuariosService,
  ) {}

  // Tope contra fuerza bruta: 10 intentos por minuto por IP.
  @Post('login')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.authService.login(dto.email, dto.password, ipDe(req));
  }

  // Entrada desde el Panel Conejo (portal unificado): cambia un pase firmado por una sesión.
  @Post('portal')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  portal(@Body() body: { pase?: unknown }) {
    return this.authService.loginPortal(body?.pase);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() usuario: UsuarioAutenticado) {
    return { ...usuario, permisos: [...usuario.permisos] };
  }

  // Disponible para cualquier usuario autenticado, sin importar el rol:
  // es lo único que un bodeguero o vendedor puede cambiar de sí mismo.
  @Patch('password')
  @UseGuards(JwtAuthGuard)
  async cambiarPassword(
    @Body() dto: CambiarPasswordDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    await this.usuariosService.cambiarPassword(usuario.id, dto);
    return { actualizado: true };
  }
}
