import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { Usuario } from './usuario.entity.js';
import { UsuarioPermiso } from './usuario-permiso.entity.js';
import { PermisoRol } from './permiso-rol.entity.js';
import { Permiso } from '../common/enums/permiso.enum.js';
import { PERMISOS_POR_DEFECTO } from '../common/permisos/permisos-por-defecto.js';
import type { CrearUsuarioDto } from './dto/crear-usuario.dto.js';
import type { ActualizarPermisoDto } from './dto/actualizar-permiso.dto.js';
import type { ActualizarUsuarioDto } from './dto/actualizar-usuario.dto.js';
import type { CambiarPasswordDto } from '../auth/dto/cambiar-password.dto.js';
import { permisosEfectivos } from '../common/permisos/permisos.util.js';
import { Rol } from '../common/enums/rol.enum.js';
import { ActividadService, diferencias } from '../actividad/actividad.service.js';

const SALT_ROUNDS = 12;

const ROL_TEXTO: Record<string, string> = {
  administrador: 'Administrador',
  bodeguero: 'Bodeguero',
  vendedor: 'Vendedor',
};

// Datos de una cuenta que se siguen en la bitácora. NUNCA el hash ni la
// contraseña: de las claves solo queda constancia de que se cambiaron.
const instantaneaUsuario = (u: Usuario): Record<string, string | null> => ({
  nombre: u.nombre,
  email: u.email,
  rol: ROL_TEXTO[u.rol] ?? u.rol,
  activo: u.activo ? 'Activo' : 'Inactivo',
});

const PERMISO_TEXTO: Record<string, string> = {
  'inventario.ver': 'ver inventario',
  'inventario.crear': 'agregar al inventario',
  'inventario.editar': 'editar inventario',
  'inventario.eliminar': 'eliminar del inventario',
  'catalogo.gestionar': 'gestionar catálogo',
  'pos.vender': 'vender en el punto de venta',
  'clientes.gestionar': 'gestionar clientes',
  'informes.ver': 'ver informes',
  'facturacion.gestionar': 'gestionar facturación',
  'contabilidad.ver': 'ver contabilidad',
  'pagos.registrar': 'registrar pagos',
  'facturacion.anular': 'anular facturas',
  'facturacion.descuentos': 'dar descuentos sin límite y vender bajo el costo',
};

const PERFIL_TEXTO: Record<string, string> = { bodeguero: 'Bodeguero', vendedor: 'Vendedor' };

// Las operaciones de administración sobre una cuenta protegida se
// rechazan siempre, sin importar quién las pida. Lo único que queda
// permitido es que su dueño cambie su propia contraseña con la actual
// (cambiarPassword), para poder rotarla si se filtra.
function asegurarNoProtegido(usuario: Usuario): void {
  if (usuario.protegido) {
    throw new ForbiddenException(
      'Esta es una cuenta del sistema (respaldo de acceso) y no se puede modificar.',
    );
  }
}

@Injectable()
export class UsuariosService {
  constructor(
    @InjectRepository(Usuario)
    private readonly usuarioRepo: Repository<Usuario>,
    @InjectRepository(UsuarioPermiso)
    private readonly permisoRepo: Repository<UsuarioPermiso>,
    @InjectRepository(PermisoRol)
    private readonly permisoRolRepo: Repository<PermisoRol>,
    private readonly actividad: ActividadService,
  ) {}

  // ---- Permisos por perfil (rol) ----
  // Lo que cada perfil puede hacer = lo de fábrica + los ajustes que guardó el
  // administrador. Se cachea unos segundos porque se consulta en cada petición.
  private cachePerfiles: { en: number; mapa: Map<string, Set<Permiso>> } | null = null;

  private async perfiles(): Promise<Map<string, Set<Permiso>>> {
    if (this.cachePerfiles && Date.now() - this.cachePerfiles.en < 5000) {
      return this.cachePerfiles.mapa;
    }
    const ajustes = await this.permisoRolRepo.find();
    const mapa = new Map<string, Set<Permiso>>();
    for (const rol of [Rol.BODEGUERO, Rol.VENDEDOR] as const) {
      const base = new Set<Permiso>(PERMISOS_POR_DEFECTO[rol]);
      for (const a of ajustes.filter((x) => x.rol === rol)) {
        if (a.concedido) base.add(a.permiso as Permiso);
        else base.delete(a.permiso as Permiso);
      }
      mapa.set(rol, base);
    }
    this.cachePerfiles = { en: Date.now(), mapa };
    return mapa;
  }

  async permisosBaseDeRol(rol: Rol): Promise<Permiso[]> {
    if (rol === Rol.ADMINISTRADOR) return Object.values(Permiso);
    return [...((await this.perfiles()).get(rol) ?? [])];
  }

  /** Matriz perfil × permiso para la pantalla «Perfiles y permisos». */
  async matrizPerfiles() {
    const mapa = await this.perfiles();
    return {
      administrador: Object.values(Permiso),
      bodeguero: [...(mapa.get(Rol.BODEGUERO) ?? [])],
      vendedor: [...(mapa.get(Rol.VENDEDOR) ?? [])],
      deFabrica: {
        bodeguero: PERMISOS_POR_DEFECTO[Rol.BODEGUERO],
        vendedor: PERMISOS_POR_DEFECTO[Rol.VENDEDOR],
      },
    };
  }

  async actualizarPermisoDePerfil(
    rol: Rol,
    permiso: Permiso,
    concedido: boolean,
    adminId: string,
  ) {
    if (rol === Rol.ADMINISTRADOR) {
      throw new BadRequestException(
        'El Administrador siempre tiene todos los permisos: no se puede restringir.',
      );
    }
    const antes = (await this.permisosBaseDeRol(rol)).includes(permiso);
    if (antes !== concedido) {
      let fila = await this.permisoRolRepo.findOneBy({ rol, permiso });
      if (!fila) fila = this.permisoRolRepo.create({ rol, permiso });
      fila.concedido = concedido;
      fila.actualizadoPor = adminId;
      await this.permisoRolRepo.save(fila);
      this.cachePerfiles = null;
      await this.actividad.registrar({
        usuarioId: adminId,
        area: 'usuarios',
        accion: 'perfil_permiso',
        entidadTipo: 'usuario',
        entidadNombre: PERFIL_TEXTO[rol] ?? rol,
        descripcion: `${concedido ? 'Otorgó' : 'Quitó'} al perfil ${PERFIL_TEXTO[rol] ?? rol} el permiso de ${PERMISO_TEXTO[permiso] ?? permiso} (aplica a todas las cuentas de ese perfil).`,
        cambios: [
          {
            campo: PERMISO_TEXTO[permiso] ?? permiso,
            antes: antes ? 'Sí' : 'No',
            despues: concedido ? 'Sí' : 'No',
          },
        ],
      });
    }
    return this.matrizPerfiles();
  }

  async registrarAcceso(id: string): Promise<void> {
    await this.usuarioRepo.update({ id }, { ultimoAcceso: new Date() });
  }

  // Invalida todas las sesiones abiertas de la cuenta (los tokens ya
  // emitidos dejan de servir). Lo usan "cerrar sesiones" y el reseteo de clave.
  async cerrarSesiones(id: string): Promise<void> {
    await this.usuarioRepo.increment({ id }, 'tokenVersion', 1);
  }

  async crear(dto: CrearUsuarioDto, adminId: string): Promise<Usuario> {
    const existente = await this.usuarioRepo.findOneBy({ email: dto.email });
    if (existente) {
      throw new ConflictException('Ya existe un usuario con ese correo.');
    }

    const passwordHash = await bcrypt.hash(dto.password, SALT_ROUNDS);
    const usuario = this.usuarioRepo.create({
      nombre: dto.nombre,
      email: dto.email,
      passwordHash,
      rol: dto.rol,
    });
    const guardado = await this.usuarioRepo.save(usuario);
    await this.actividad.registrar({
      usuarioId: adminId,
      area: 'usuarios',
      accion: 'usuario_crear',
      entidadTipo: 'usuario',
      entidadId: guardado.id,
      entidadNombre: guardado.nombre,
      descripcion: `Creó la cuenta de «${guardado.nombre}» (${ROL_TEXTO[guardado.rol] ?? guardado.rol}, ${guardado.email}).`,
    });
    return guardado;
  }

  async actualizar(
    id: string,
    dto: ActualizarUsuarioDto,
    solicitanteId: string,
  ): Promise<Usuario> {
    const usuario = await this.usuarioRepo.findOneBy({ id });
    if (!usuario) throw new NotFoundException('Usuario no encontrado.');
    asegurarNoProtegido(usuario);
    const antes = instantaneaUsuario(usuario);

    if (dto.email && dto.email !== usuario.email) {
      const conEseCorreo = await this.usuarioRepo.findOneBy({
        email: dto.email,
      });
      if (conEseCorreo) {
        throw new ConflictException('Ya existe un usuario con ese correo.');
      }
    }

    // Si esto deja de ser administrador (por rol o por desactivarse),
    // no puede ser el último — si no, nadie más podría volver a gestionar
    // usuarios ni recuperar el acceso.
    const dejaDeSerAdminActivo =
      usuario.rol === Rol.ADMINISTRADOR &&
      ((dto.rol && dto.rol !== Rol.ADMINISTRADOR) || dto.activo === false);
    if (dejaDeSerAdminActivo) {
      const otrosAdmins = await this.contarAdministradoresActivos(id);
      if (otrosAdmins === 0) {
        throw new BadRequestException(
          'No podés dejar sin administradores activos al sistema.',
        );
      }
    }

    if (id === solicitanteId && (dto.rol || dto.activo === false)) {
      throw new BadRequestException(
        'No podés cambiar tu propio rol ni desactivar tu propia cuenta.',
      );
    }

    // OJO: no usar Object.assign(usuario, dto) acá. class-transformer deja
    // en el DTO, como propiedad propia con valor `undefined`, cada campo
    // que la clase declara pero que no vino en el body — Object.assign
    // copiaría esos `undefined` y borraría datos reales del usuario que
    // no se estaban tocando. Por eso se asigna campo por campo, solo si
    // vino definido.
    if (dto.nombre !== undefined) usuario.nombre = dto.nombre;
    if (dto.email !== undefined) usuario.email = dto.email;
    if (dto.rol !== undefined) usuario.rol = dto.rol;
    if (dto.activo !== undefined) usuario.activo = dto.activo;

    const guardado = await this.usuarioRepo.save(usuario);
    const cambios = diferencias(antes, instantaneaUsuario(guardado), {
      nombre: 'Nombre',
      email: 'Correo',
      rol: 'Rol',
      activo: 'Estado',
    });
    if (cambios.length > 0) {
      await this.actividad.registrar({
        usuarioId: solicitanteId,
        area: 'usuarios',
        accion: 'usuario_editar',
        entidadTipo: 'usuario',
        entidadId: guardado.id,
        entidadNombre: guardado.nombre,
        descripcion: `Editó la cuenta de «${guardado.nombre}»: ${cambios.map((c) => c.campo.toLowerCase()).join(', ')}.`,
        cambios,
      });
    }
    return guardado;
  }

  /**
   * Cualquier usuario, sin importar el rol, puede cambiar su PROPIA
   * contraseña — es lo único que un bodeguero o vendedor puede tocar de
   * sí mismo sin pasar por un administrador.
   */
  async cambiarPassword(
    usuarioId: string,
    dto: CambiarPasswordDto,
  ): Promise<void> {
    const usuario = await this.usuarioRepo.findOneBy({ id: usuarioId });
    if (!usuario) throw new NotFoundException('Usuario no encontrado.');

    const passwordValida = await bcrypt.compare(
      dto.passwordActual,
      usuario.passwordHash,
    );
    if (!passwordValida) {
      throw new UnauthorizedException('Tu contraseña actual no es correcta.');
    }

    usuario.passwordHash = await bcrypt.hash(dto.passwordNueva, SALT_ROUNDS);
    await this.usuarioRepo.save(usuario);
    await this.actividad.registrar({
      usuarioId,
      area: 'usuarios',
      accion: 'usuario_password_propia',
      entidadTipo: 'usuario',
      entidadId: usuario.id,
      entidadNombre: usuario.nombre,
      descripcion: `${usuario.nombre} cambió su propia contraseña.`,
    });
  }

  /**
   * A diferencia de cambiarPassword(), esto lo hace un administrador
   * sobre la cuenta de OTRO usuario (ej. se le olvidó, o como pasó con
   * la cuenta admin de producción: nadie tenía anotada la contraseña) —
   * no se le pide la contraseña actual. Un administrador común solo resetea
   * a roles menores; la de otro administrador solo la resetea el
   * administrador del sistema (cuenta protegida).
   */
  async resetearPassword(
    id: string,
    passwordNueva: string,
    solicitanteId: string,
  ): Promise<void> {
    const usuario = await this.usuarioRepo.findOneBy({ id });
    if (!usuario) throw new NotFoundException('Usuario no encontrado.');
    asegurarNoProtegido(usuario);

    // La contraseña de un administrador solo la cambia él mismo, con la
    // actual (cambiarPassword) — salvo el administrador del sistema (cuenta
    // protegida), que puede resetear a cualquiera. Un administrador común
    // solo resetea a roles menores.
    if (usuario.rol === Rol.ADMINISTRADOR) {
      const solicitante = await this.usuarioRepo.findOneBy({ id: solicitanteId });
      if (!solicitante?.protegido) {
        throw new ForbiddenException(
          'La contraseña de un administrador solo la puede cambiar él mismo desde su perfil, o el administrador del sistema.',
        );
      }
    }

    usuario.passwordHash = await bcrypt.hash(passwordNueva, SALT_ROUNDS);
    // Práctica estándar: al restablecer la clave, las sesiones abiertas con la anterior dejan de valer.
    usuario.tokenVersion += 1;
    await this.usuarioRepo.save(usuario);
    await this.actividad.registrar({
      usuarioId: solicitanteId,
      area: 'usuarios',
      accion: 'usuario_password',
      entidadTipo: 'usuario',
      entidadId: usuario.id,
      entidadNombre: usuario.nombre,
      descripcion: `Restableció la contraseña de «${usuario.nombre}».`,
    });
  }

  async eliminar(id: string, solicitanteId: string): Promise<void> {
    if (id === solicitanteId) {
      throw new BadRequestException('No podés eliminar tu propia cuenta.');
    }

    const usuario = await this.usuarioRepo.findOneBy({ id });
    if (!usuario) throw new NotFoundException('Usuario no encontrado.');
    asegurarNoProtegido(usuario);

    if (usuario.rol === Rol.ADMINISTRADOR) {
      const otrosAdmins = await this.contarAdministradoresActivos(id);
      if (otrosAdmins === 0) {
        throw new BadRequestException(
          'No podés eliminar al último administrador del sistema.',
        );
      }
    }

    const { nombre, email, rol } = usuario;
    await this.usuarioRepo.remove(usuario);
    await this.actividad.registrar({
      usuarioId: solicitanteId,
      area: 'usuarios',
      accion: 'usuario_eliminar',
      entidadTipo: 'usuario',
      entidadId: id,
      entidadNombre: nombre,
      descripcion: `Eliminó la cuenta de «${nombre}» (${ROL_TEXTO[rol] ?? rol}, ${email}).`,
    });
  }

  private contarAdministradoresActivos(excluyendoId: string): Promise<number> {
    return this.usuarioRepo.count({
      where: { rol: Rol.ADMINISTRADOR, activo: true, id: Not(excluyendoId) },
    });
  }

  // La cuenta protegida (administrador del sistema) no aparece: los demás administradores no la ven.
  async listar(): Promise<Usuario[]> {
    return this.usuarioRepo.find({
      where: { protegido: false },
      relations: { permisos: true },
      order: { creadoEn: 'DESC' },
    });
  }

  buscarPorEmailConPermisos(email: string): Promise<Usuario | null> {
    return this.usuarioRepo.findOne({
      where: { email },
      relations: { permisos: { otorgadoPor: true } },
    });
  }

  buscarPorIdConPermisos(id: string): Promise<Usuario | null> {
    return this.usuarioRepo.findOne({
      where: { id },
      relations: { permisos: { otorgadoPor: true } },
    });
  }

  async permisosDe(usuarioId: string) {
    const usuario = await this.buscarPorIdConPermisos(usuarioId);
    if (!usuario) throw new NotFoundException('Usuario no encontrado.');

    const overrides = usuario.permisos.map((p) => ({
      permiso: p.permiso,
      concedido: p.concedido,
    }));
    return {
      rol: usuario.rol,
      efectivos: [
        ...permisosEfectivos(usuario.rol, overrides, await this.permisosBaseDeRol(usuario.rol)),
      ],
      delRol: await this.permisosBaseDeRol(usuario.rol),
      overrides: usuario.permisos.map((p) => ({
        permiso: p.permiso,
        concedido: p.concedido,
        otorgadoPorId: p.otorgadoPor?.id ?? null,
        otorgadoEn: p.otorgadoEn,
      })),
    };
  }

  /**
   * Otorga o revoca un permiso puntual a un usuario. Quien llama a este
   * método ya pasó el RequireRole(ADMINISTRADOR) del controller, así que
   * solo un administrador llega hasta acá.
   */
  async actualizarPermiso(
    usuarioId: string,
    dto: ActualizarPermisoDto,
    otorgadoPorId: string,
  ) {
    const usuario = await this.usuarioRepo.findOneBy({ id: usuarioId });
    if (!usuario) throw new NotFoundException('Usuario no encontrado.');
    asegurarNoProtegido(usuario);

    if (usuario.rol === Rol.ADMINISTRADOR) {
      throw new BadRequestException(
        'Los administradores siempre tienen todos los permisos: no se pueden restringir.',
      );
    }

    let override = await this.permisoRepo.findOne({
      where: { usuario: { id: usuarioId }, permiso: dto.permiso },
    });

    // Si lo pedido coincide con lo que ya da su perfil, no hace falta un ajuste
    // aparte: se quita el que hubiera y la persona vuelve a seguir al perfil.
    const delPerfil = (await this.permisosBaseDeRol(usuario.rol)).includes(dto.permiso);
    if (dto.concedido === delPerfil) {
      if (override) await this.permisoRepo.remove(override);
    } else {
      if (!override) {
        override = this.permisoRepo.create({ usuario, permiso: dto.permiso });
      }
      override.concedido = dto.concedido;
      override.otorgadoPor = { id: otorgadoPorId } as Usuario;
      await this.permisoRepo.save(override);
    }
    await this.actividad.registrar({
      usuarioId: otorgadoPorId,
      area: 'usuarios',
      accion: 'usuario_permiso',
      entidadTipo: 'usuario',
      entidadId: usuario.id,
      entidadNombre: usuario.nombre,
      descripcion: `${dto.concedido ? 'Otorgó' : 'Revocó'} a «${usuario.nombre}» el permiso de ${PERMISO_TEXTO[dto.permiso] ?? dto.permiso}.`,
    });
    return this.permisosDe(usuarioId);
  }

  /** Quita todos los ajustes puntuales de una persona: vuelve a tener lo que da su perfil. */
  async restablecerPermisos(usuarioId: string, adminId: string) {
    const usuario = await this.usuarioRepo.findOneBy({ id: usuarioId });
    if (!usuario) throw new NotFoundException('Usuario no encontrado.');
    asegurarNoProtegido(usuario);
    const { affected } = await this.permisoRepo.delete({ usuario: { id: usuarioId } });
    if (affected) {
      await this.actividad.registrar({
        usuarioId: adminId,
        area: 'usuarios',
        accion: 'usuario_permiso',
        entidadTipo: 'usuario',
        entidadId: usuario.id,
        entidadNombre: usuario.nombre,
        descripcion: `Restableció los permisos de «${usuario.nombre}» a los de su perfil (quitó ${affected} ajuste${affected === 1 ? '' : 's'}).`,
      });
    }
    return this.permisosDe(usuarioId);
  }
}
