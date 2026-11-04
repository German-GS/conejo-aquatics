import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UsuariosService } from '../usuarios/usuarios.service.js';
import type { Usuario } from '../usuarios/usuario.entity.js';
import { permisosEfectivos } from '../common/permisos/permisos.util.js';
import { ActividadService } from '../actividad/actividad.service.js';
import type { JwtPayload } from './jwt-payload.interface.js';
import { verificarPasePortal } from './portal-pase.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly usuariosService: UsuariosService,
    private readonly jwtService: JwtService,
    private readonly actividad: ActividadService,
    private readonly config: ConfigService,
  ) {}

  // El motivo real del rechazo solo queda en la bitácora (la respuesta al
  // cliente es siempre la misma, para no revelar qué correos existen).
  private async registrarFallo(
    email: string,
    motivo: 'sin_cuenta' | 'inactiva' | 'clave',
    ip: string | null,
    usuario?: { id: string; nombre: string; protegido: boolean } | null,
  ) {
    const razon = {
      sin_cuenta: 'no existe una cuenta con ese correo',
      inactiva: 'la cuenta está inactiva',
      clave: 'contraseña incorrecta',
    }[motivo];
    await this.actividad.registrarSeguridad({
      // Autor: nadie (no hubo sesión). La cuenta atacada queda como entidad.
      usuarioId: null,
      actorNombre: 'Sin sesión',
      area: 'seguridad',
      accion: 'login_fallido',
      entidadTipo: 'sesion',
      entidadId: usuario?.id ?? null,
      entidadNombre: usuario?.nombre ?? null,
      // Solo el correo que se probó — nunca la contraseña.
      descripcion: `Inicio de sesión fallido con «${email.slice(0, 160)}»${usuario?.protegido ? ' (cuenta del sistema)' : ''}: ${razon}.`,
      ip,
    });
  }

  async login(email: string, password: string, ip: string | null = null) {
    const usuario = await this.usuariosService.buscarPorEmailConPermisos(
      email,
    );
    if (!usuario) {
      await this.registrarFallo(email, 'sin_cuenta', ip);
      throw new UnauthorizedException('Correo o contraseña incorrectos.');
    }
    if (!usuario.activo) {
      await this.registrarFallo(email, 'inactiva', ip, usuario);
      throw new UnauthorizedException('Correo o contraseña incorrectos.');
    }

    const passwordValida = await bcrypt.compare(
      password,
      usuario.passwordHash,
    );
    if (!passwordValida) {
      await this.registrarFallo(email, 'clave', ip, usuario);
      throw new UnauthorizedException('Correo o contraseña incorrectos.');
    }

    return this.abrirSesion(usuario, ip);
  }

  // Entrada desde el Panel Conejo: el pase firmado por el portal reemplaza al correo y la
  // contraseña, y abre sesión como la cuenta administradora designada en PORTAL_CUENTA_EMAIL.
  async loginPortal(pase: unknown) {
    const clavePublicaPem = this.config.get<string>('PORTAL_PUBLIC_KEY')?.replace(/\\n/g, '\n');
    const email = this.config.get<string>('PORTAL_CUENTA_EMAIL');
    if (!clavePublicaPem || !email) throw new NotFoundException();

    try {
      verificarPasePortal(pase, { clavePublicaPem, audiencia: 'aquatics' });
    } catch {
      throw new UnauthorizedException('Pase del portal inválido o vencido.');
    }
    const usuario = await this.usuariosService.buscarPorEmailConPermisos(email);
    if (!usuario?.activo) throw new UnauthorizedException('La cuenta del portal no está activa.');
    return this.abrirSesion(usuario);
  }

  private async abrirSesion(usuario: Usuario, ip: string | null = null) {
    const payload: JwtPayload = {
      sub: usuario.id,
      email: usuario.email,
      rol: usuario.rol,
      tv: usuario.tokenVersion,
    };
    await this.usuariosService.registrarAcceso(usuario.id);
    // Queda anotado el ingreso correcto (para la vista «Accesos» del panel). La cuenta protegida no se anota:
    // es el administrador del sistema y no debe verse en ninguna lista.
    if (!usuario.protegido) {
      await this.actividad.registrarSeguridad({
        usuarioId: usuario.id,
        actorNombre: usuario.nombre,
        area: 'seguridad',
        accion: 'login_ok',
        entidadTipo: 'sesion',
        entidadId: usuario.id,
        entidadNombre: usuario.nombre,
        descripcion: `Inicio de sesión de «${usuario.email.slice(0, 160)}».`,
        ip,
      });
    }

    const overrides = usuario.permisos.map((p) => ({
      permiso: p.permiso,
      concedido: p.concedido,
    }));

    return {
      accessToken: await this.jwtService.signAsync(payload),
      usuario: {
        id: usuario.id,
        nombre: usuario.nombre,
        email: usuario.email,
        rol: usuario.rol,
        protegido: usuario.protegido,
        permisos: [
          ...permisosEfectivos(
            usuario.rol,
            overrides,
            await this.usuariosService.permisosBaseDeRol(usuario.rol),
          ),
        ],
      },
    };
  }
}
