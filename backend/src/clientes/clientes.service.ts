import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { ActividadService, diferencias } from '../actividad/actividad.service.js';
import * as bcrypt from 'bcrypt';
import { Cliente } from './cliente.entity.js';
import { TipoCliente } from '../common/enums/tipo-cliente.enum.js';
import type { RegistroClienteDto } from './dto/registro-cliente.dto.js';
import type { ActualizarClienteDto } from './dto/actualizar-cliente.dto.js';
import type { CrearClienteDto } from './dto/crear-cliente.dto.js';
import type { ClienteJwtPayload } from './cliente-jwt-payload.interface.js';

const SALT_ROUNDS = 12;

@Injectable()
export class ClientesService implements OnModuleInit {
  private readonly logger = new Logger(ClientesService.name);

  constructor(
    @InjectRepository(Cliente)
    private readonly clienteRepo: Repository<Cliente>,
    private readonly jwtService: JwtService,
    private readonly actividad: ActividadService,
  ) {}

  // Garantiza que exista el cliente de mostrador (el anónimo): uno solo, sin
  // correo ni contraseña, para las ventas al paso.
  async onModuleInit() {
    try {
      const existe = await this.clienteRepo.exists({ where: { tipoCliente: TipoCliente.ANONIMO } });
      if (existe) return;
      await this.clienteRepo.save(
        this.clienteRepo.create({
          nombre: 'Cliente de mostrador',
          email: null,
          passwordHash: null,
          tipoCliente: TipoCliente.ANONIMO,
          activo: true,
        }),
      );
      this.logger.log('Cliente de mostrador (anónimo) creado.');
    } catch (err) {
      this.logger.error(`No se pudo crear el cliente de mostrador: ${(err as Error).message}`);
    }
  }

  async registrar(dto: RegistroClienteDto) {
    const existente = await this.clienteRepo.findOneBy({ email: dto.email });
    if (existente) {
      throw new ConflictException('Ya existe una cuenta con ese correo.');
    }

    const passwordHash = await bcrypt.hash(dto.password, SALT_ROUNDS);
    const cliente = this.clienteRepo.create({
      nombre: dto.nombre,
      email: dto.email,
      passwordHash,
      // Todo el mundo arranca como Detalle — pasar a Mayorista no es
      // autoservicio todavía (ver nota en tipo-cliente.enum.ts).
    });
    const guardado = await this.clienteRepo.save(cliente);
    await this.actividad.registrar({
      usuarioId: null,
      actorNombre: `${guardado.nombre} (cliente en la tienda)`,
      area: 'clientes',
      accion: 'cliente_crear',
      entidadTipo: 'cliente',
      entidadId: guardado.id,
      entidadNombre: guardado.nombre,
      descripcion: `Se registró desde la tienda en línea: «${guardado.nombre}» (${guardado.email}).`,
    });
    return this.emitirSesion(guardado);
  }

  private async registrarFallo(
    email: string,
    razon: string,
    ip: string | null,
    cliente?: { id: string; nombre: string } | null,
  ) {
    await this.actividad.registrarSeguridad({
      usuarioId: null,
      actorNombre: 'Sin sesión',
      area: 'seguridad',
      accion: 'login_fallido',
      entidadTipo: 'cliente',
      entidadId: cliente?.id ?? null,
      entidadNombre: cliente?.nombre ?? null,
      descripcion: `Inicio de sesión fallido en la tienda con «${email.slice(0, 160)}»: ${razon}.`,
      ip,
    });
  }

  async login(email: string, password: string, ip: string | null = null) {
    const cliente = await this.clienteRepo.findOneBy({ email });
    if (!cliente) {
      await this.registrarFallo(email, 'no existe una cuenta con ese correo', ip);
      throw new UnauthorizedException('Correo o contraseña incorrectos.');
    }
    if (!cliente.activo) {
      await this.registrarFallo(email, 'la cuenta está inactiva', ip, cliente);
      throw new UnauthorizedException('Correo o contraseña incorrectos.');
    }

    // Clientes importados de ventas históricas no tienen contraseña ni correo.
    const passwordValida =
      !!cliente.passwordHash && (await bcrypt.compare(password, cliente.passwordHash));
    if (!passwordValida) {
      await this.registrarFallo(email, 'contraseña incorrecta', ip, cliente);
      throw new UnauthorizedException('Correo o contraseña incorrectos.');
    }

    return this.emitirSesion(cliente);
  }

  buscarPorId(id: string): Promise<Cliente | null> {
    return this.clienteRepo.findOneBy({ id });
  }

  // --- Panel administrativo (personal con clientes.gestionar) ---

  async crearDesdeAdmin(
    dto: CrearClienteDto,
    usuarioId: string,
  ): Promise<Omit<Cliente, 'passwordHash'>> {
    const email = dto.email?.trim().toLowerCase() || null;
    if (email) {
      const existente = await this.clienteRepo.findOneBy({ email });
      if (existente) throw new ConflictException('Ya existe un cliente con ese correo.');
    }
    if (dto.password && !email) {
      throw new BadRequestException('Para darle contraseña al cliente hace falta su correo.');
    }

    const cliente = this.clienteRepo.create({
      nombre: dto.nombre.trim(),
      email,
      // Sin contraseña = sin cuenta en la tienda en línea (solo se le factura).
      passwordHash: dto.password ? await bcrypt.hash(dto.password, SALT_ROUNDS) : null,
      telefono: dto.telefono?.trim() || null,
      ubicacion: dto.ubicacion?.trim() || null,
      tipoCliente: dto.tipoCliente ?? TipoCliente.DETALLE,
    });
    const { passwordHash: _passwordHash, ...guardado } = await this.clienteRepo.save(cliente);
    await this.actividad.registrar({
      usuarioId,
      area: 'clientes',
      accion: 'cliente_crear',
      entidadTipo: 'cliente',
      entidadId: guardado.id,
      entidadNombre: guardado.nombre,
      descripcion: `Creó al cliente «${guardado.nombre}» (${guardado.tipoCliente === 'mayorista' ? 'mayorista' : 'detalle'}${guardado.email ? `, ${guardado.email}` : ', sin cuenta en la tienda'}).`,
    });
    return guardado;
  }

  // Nunca incluir passwordHash en lo que ve el panel.
  listar(): Promise<Cliente[]> {
    return this.clienteRepo.find({
      select: {
        id: true,
        nombre: true,
        email: true,
        telefono: true,
        ubicacion: true,
        tipoCliente: true,
        activo: true,
        consignacionHabilitada: true,
        creadoEn: true,
      },
      order: { creadoEn: 'DESC' },
    });
  }

  async actualizar(
    id: string,
    dto: ActualizarClienteDto,
    usuarioId: string,
  ): Promise<Omit<Cliente, 'passwordHash'>> {
    const cliente = await this.clienteRepo.findOneBy({ id });
    if (!cliente) throw new NotFoundException('Cliente no encontrado.');
    if (cliente.tipoCliente === TipoCliente.ANONIMO) {
      throw new BadRequestException('El cliente de mostrador lo administra el sistema y no se modifica.');
    }
    const texto = (c: Cliente) => ({
      nombre: c.nombre,
      telefono: c.telefono,
      ubicacion: c.ubicacion,
      tipoCliente: c.tipoCliente === 'mayorista' ? 'Mayorista' : 'Detalle',
      activo: c.activo ? 'Activo' : 'Inactivo',
      consignacion: c.consignacionHabilitada ? 'Habilitada' : 'No habilitada',
    });
    const antes = texto(cliente);

    if (dto.activo !== undefined) cliente.activo = dto.activo;
    if (dto.tipoCliente !== undefined) cliente.tipoCliente = dto.tipoCliente;
    // La consignación solo existe para mayoristas: al pasar a detalle se quita sola.
    let consignacion = dto.consignacionHabilitada ?? cliente.consignacionHabilitada;
    if (cliente.tipoCliente !== TipoCliente.MAYORISTA) {
      if (dto.consignacionHabilitada === true) {
        throw new BadRequestException('Solo los clientes mayoristas pueden tener consignación.');
      }
      consignacion = false;
    }
    if (cliente.consignacionHabilitada && !consignacion) {
      // No se quita la autorización mientras tenga un acuario activo con mercancía a su nombre.
      const activas = (await this.clienteRepo.manager.query(
        `SELECT nombre FROM ubicaciones WHERE cliente_id = $1 AND tipo = 'consignataria' AND activa = true`,
        [cliente.id],
      )) as { nombre: string }[];
      if (activas.length > 0) {
        throw new BadRequestException(
          `No se puede quitar la consignación: tiene ${activas.length === 1 ? 'el acuario' : 'los acuarios'} «${activas.map((a) => a.nombre).join('», «')}» activo. Desactivalo primero en Inventario → Ubicaciones.`,
        );
      }
    }
    cliente.consignacionHabilitada = consignacion;
    if (dto.nombre !== undefined) cliente.nombre = dto.nombre.trim();
    if (dto.telefono !== undefined) cliente.telefono = dto.telefono.trim() || null;
    if (dto.ubicacion !== undefined) cliente.ubicacion = dto.ubicacion.trim() || null;

    const { passwordHash: _passwordHash, ...guardado } = await this.clienteRepo.save(cliente);
    const cambios = diferencias(antes, texto(cliente), {
      nombre: 'Nombre',
      telefono: 'Teléfono',
      ubicacion: 'Ubicación',
      tipoCliente: 'Tipo de cliente',
      activo: 'Estado',
      consignacion: 'Consignación',
    });
    if (cambios.length > 0) {
      await this.actividad.registrar({
        usuarioId,
        area: 'clientes',
        accion: 'cliente_editar',
        entidadTipo: 'cliente',
        entidadId: guardado.id,
        entidadNombre: guardado.nombre,
        descripcion: `Editó al cliente «${guardado.nombre}»: ${cambios.map((c) => c.campo.toLowerCase()).join(', ')}.`,
        cambios,
      });
    }
    return guardado;
  }

  private async emitirSesion(cliente: Cliente) {
    const payload: ClienteJwtPayload = {
      sub: cliente.id,
      email: cliente.email ?? '',
      tipo: 'cliente',
    };
    return {
      accessToken: await this.jwtService.signAsync(payload),
      cliente: {
        id: cliente.id,
        nombre: cliente.nombre,
        email: cliente.email ?? '',
        tipoCliente: cliente.tipoCliente,
      },
    };
  }
}
