import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Repository } from 'typeorm';
import { EnlaceAcuario, TipoEnlaceAcuario } from './enlace-acuario.entity.js';
import { SolicitudAcuario } from './solicitud-acuario.entity.js';
import {
  codigoVerificacion,
  DIAS_VIGENCIA_LIQUIDACION,
  estadoLiquidacion,
  firmaDesdeDataUrl,
  generarToken,
  hashDocumento,
  hashToken,
  tokenValido,
} from './seguridad.js';
import { generarRemitoPdf } from './remito-pdf.js';
import { ConsignacionService } from '../consignacion/consignacion.service.js';
import { generarLiquidacionPdf, type DatosLiquidacion } from '../consignacion/liquidacion-pdf.js';
import { InventarioService } from '../inventario/inventario.service.js';
import { InventarioItem } from '../inventario/inventario-item.entity.js';
import { UbicacionesService } from '../inventario/ubicaciones.service.js';
import { Ubicacion } from '../inventario/ubicacion.entity.js';
import { ActividadService } from '../actividad/actividad.service.js';
import { TipoUbicacion } from '../common/enums/tipo-ubicacion.enum.js';
import { TipoItem } from '../common/enums/tipo-item.enum.js';
import { registrarEvento } from '../seguimiento/registrar-evento.js';
import { ETAPA_TEXTO, validarAvance, type Etapa } from '../seguimiento/etapas.js';
import type {
  CrearSolicitudAcuarioDto,
  EnviarSolicitudAcuarioDto,
  FirmarAcuarioDto,
  RecibirSolicitudAcuarioDto,
} from './dto/acuario-portal.dto.js';

const LIMITE_PENDIENTES = 3;
// Etapas en las que el pedido todavía no salió: el acuario puede tener hasta LIMITE_PENDIENTES.
const ETAPAS_SIN_SALIR: Etapa[] = ['recibido', 'preparacion', 'listo_envio'];
const ETAPAS_CANCELABLES: Etapa[] = ['recibido', 'preparacion', 'listo_envio'];

// Enlaces del acuario: firma de liquidación (5 días) y portal de reposición (permanente).
// Los endpoints públicos se identifican solo por el token; no hay sesión.
@Injectable()
export class AcuarioPortalService {
  constructor(
    @InjectRepository(EnlaceAcuario)
    private readonly enlaceRepo: Repository<EnlaceAcuario>,
    @InjectRepository(SolicitudAcuario)
    private readonly solicitudRepo: Repository<SolicitudAcuario>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly ubicaciones: UbicacionesService,
    private readonly consignacion: ConsignacionService,
    private readonly inventario: InventarioService,
    private readonly actividad: ActividadService,
  ) {}

  // ---- Admin: enlaces ----

  async crearEnlaceLiquidacion(ubicacionId: string, desde: string | undefined, hasta: string | undefined, usuarioId: string) {
    await this.consignataria(ubicacionId);
    const datos = await this.consignacion.datosLiquidacion(ubicacionId, desde, hasta);
    const { token, hash } = generarToken();
    const expiraEn = new Date(Date.now() + DIAS_VIGENCIA_LIQUIDACION * 86_400_000);
    await this.enlaceRepo.save(
      this.enlaceRepo.create({
        ubicacionId,
        tipo: 'liquidacion',
        tokenHash: hash,
        desde: datos.desde,
        hasta: datos.hasta,
        snapshot: datos,
        documentoHash: hashDocumento(datos),
        expiraEn,
        creadoPorId: usuarioId,
      }),
    );
    await this.registrarActividad(usuarioId, ubicacionId, datos.ubicacion.nombre, `Generó el enlace para firma de la liquidación hasta ${datos.hasta} (vence en ${DIAS_VIGENCIA_LIQUIDACION} días).`);
    return { url: this.urlPublica(`/firma/${token}`), expiraEn };
  }

  // Un solo portal vigente por acuario: al generar uno nuevo, el anterior deja de funcionar.
  async crearEnlacePortal(ubicacionId: string, usuarioId: string) {
    const acuario = await this.consignataria(ubicacionId);
    const { token, hash } = generarToken();
    await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(EnlaceAcuario);
      await repo.update({ ubicacionId, tipo: 'portal', revocadoEn: IsNull() }, { revocadoEn: new Date() });
      await repo.save(repo.create({ ubicacionId, tipo: 'portal', tokenHash: hash, creadoPorId: usuarioId }));
    });
    await this.registrarActividad(usuarioId, ubicacionId, acuario.nombre, 'Generó un nuevo enlace de portal para el acuario (el anterior dejó de funcionar).');
    return { url: this.urlPublica(`/acuario/${token}`) };
  }

  // ---- Admin: pedidos de reposición ----

  async listarSolicitudes(ubicacionId?: string) {
    const solicitudes = await this.solicitudRepo.find({
      where: ubicacionId ? { ubicacionId } : {},
      relations: { lineas: true },
      order: { creadoEn: 'DESC' },
      take: 200,
    });
    return solicitudes.map((s) => this.vistaSolicitud(s, true));
  }

  async solicitudAdmin(id: string) {
    return this.vistaSolicitud(await this.solicitudPorId(id), true);
  }

  // Avanza un pedido de reposición un paso. «Listo para enviar» fija cuánto sale de cada producto;
  // «En camino» traslada esa mercancía del local principal al acuario.
  async avanzarEtapa(id: string, nueva: Etapa, nota: string | null, enviados: EnviarSolicitudAcuarioDto | undefined, usuarioId: string, usuarioNombre: string) {
    const s = await this.solicitudPorId(id);
    validarAvance(s.etapa, nueva);
    const acuario = await this.consignataria(s.ubicacionId);
    const principal = await this.ubicaciones.resolver(null);

    if (nueva === 'listo_envio') {
      if (!enviados) throw new BadRequestException('Indicá cuánto se envía de cada producto.');
      const porItem = this.cantidadesPorItem(enviados);
      const disponibles = await this.disponiblesEnPrincipal(principal.id);
      for (const l of s.lineas) {
        const cantidad = porItem.get(l.itemId);
        if (cantidad === undefined) throw new BadRequestException(`Falta indicar cuánto enviar de «${l.nombreItem}».`);
        if (cantidad > l.pedida) throw new BadRequestException(`«${l.nombreItem}»: no se puede enviar más de lo pedido (${l.pedida}).`);
        const disponible = disponibles.get(l.itemId) ?? 0;
        if (cantidad > disponible) {
          throw new BadRequestException(`«${l.nombreItem}»: solo hay ${disponible} disponibles en ${principal.nombre} (sin contar lo apartado para la web).`);
        }
      }
      if (s.lineas.every((l) => porItem.get(l.itemId) === 0)) {
        throw new BadRequestException('Enviá al menos un producto, o cancelá el pedido.');
      }
      for (const l of s.lineas) l.enviada = porItem.get(l.itemId) ?? 0;
    }

    if (nueva === 'en_camino') {
      if (s.lineas.some((l) => l.enviada === null)) {
        throw new BadRequestException('Falta fijar cuánto se envía (paso «Listo para enviar»).');
      }
      for (const l of s.lineas) {
        if ((l.enviada ?? 0) > 0) {
          // Cada traslado valida el stock; si alguno falla, los anteriores ya salieron (queda en el kardex).
          await this.inventario.trasladar(l.itemId, { desdeId: principal.id, haciaId: acuario.id, cantidad: l.enviada ?? 0 }, usuarioId, true);
        }
      }
      s.enviadaEn = new Date();
    }

    const desde = s.etapa;
    s.etapa = nueva;
    s.etapaEn = new Date();
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(SolicitudAcuario).save(s);
      await registrarEvento(manager, { tipo: 'acuario', pedidoId: s.id, desde, hasta: nueva, nota, usuarioNombre });
    });
    const resumen = s.lineas.filter((l) => (l.enviada ?? 0) > 0).map((l) => `${l.enviada} × ${l.nombreItem}`).join(', ');
    await this.registrarActividad(
      usuarioId,
      s.ubicacionId,
      acuario.nombre,
      `Reposición #${s.numero}: ${ETAPA_TEXTO[nueva].toLowerCase()}${nueva === 'en_camino' && resumen ? ` (${resumen})` : ''}.`,
    );
    return this.vistaSolicitud(s, true);
  }

  async cancelarSolicitud(id: string, usuarioId: string, usuarioNombre: string) {
    const s = await this.solicitudPorId(id);
    if (!ETAPAS_CANCELABLES.includes(s.etapa)) {
      throw new BadRequestException('Solo se cancelan pedidos que todavía no salieron.');
    }
    const desde = s.etapa;
    s.etapa = 'cancelado';
    s.etapaEn = new Date();
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(SolicitudAcuario).save(s);
      await registrarEvento(manager, { tipo: 'acuario', pedidoId: s.id, desde, hasta: 'cancelado', usuarioNombre });
    });
    const acuario = await this.ubicaciones.buscar(s.ubicacionId);
    await this.registrarActividad(usuarioId, s.ubicacionId, acuario.nombre, `Canceló la reposición #${s.numero}.`);
    return this.vistaSolicitud(s, true);
  }

  // Documento de entrega de una reposición (remito), con la firma de quien recibió si ya la hay.
  async remitoPdf(id: string) {
    const s = await this.solicitudPorId(id);
    const acuario = await this.ubicaciones.buscar(s.ubicacionId);
    const datos = {
      numero: s.numero,
      acuario: { nombre: acuario.nombre, direccion: acuario.direccion },
      creadoEn: s.creadoEn,
      enviadaEn: s.enviadaEn,
      recibidaEn: s.recibidaEn,
      lineas: [...s.lineas]
        .sort((a, b) => a.nombreItem.localeCompare(b.nombreItem))
        .map((l) => ({ nombre: l.nombreItem, enviada: l.enviada ?? 0, recibida: l.recibida })),
      firma: s.etapa === 'confirmado' && s.firmanteNombre && s.firmaImagen
        ? { nombre: s.firmanteNombre, cedula: s.firmanteCedula ?? '', fecha: s.recibidaEn ?? new Date(), imagen: firmaDesdeDataUrl(s.firmaImagen), observacion: s.observacionRecepcion }
        : null,
    };
    return generarRemitoPdf({ ...datos, codigo: codigoVerificacion(hashDocumento({ id: s.id, numero: s.numero, lineas: datos.lineas, firma: s.firmanteNombre, recibidaEn: s.recibidaEn })) });
  }

  // ---- Público: firma de liquidación ----

  async liquidacionPublica(token: string) {
    const e = await this.enlacePorToken(token, 'liquidacion');
    const datos = this.snapshotDe(e);
    return {
      estado: estadoLiquidacion(e),
      expiraEn: e.expiraEn,
      firmadoEn: e.firmadoEn,
      firmante: e.firmadoEn ? { nombre: e.firmanteNombre, cedula: e.firmanteCedula } : null,
      codigo: e.documentoHash ? codigoVerificacion(e.documentoHash) : null,
      ubicacion: datos.ubicacion,
      desde: datos.desde,
      hasta: datos.hasta,
      saldoCierre: datos.saldoCierre,
      movimientos: datos.movimientos,
    };
  }

  async pdfLiquidacionPublica(token: string) {
    const e = await this.enlacePorToken(token, 'liquidacion');
    const datos = this.snapshotDe(e);
    const firma = e.firmadoEn && e.firmaImagen
      ? {
          nombre: e.firmanteNombre ?? '',
          cedula: e.firmanteCedula ?? '',
          fecha: e.firmadoEn,
          imagen: firmaDesdeDataUrl(e.firmaImagen),
        }
      : null;
    return generarLiquidacionPdf({ ...datos, codigo: codigoVerificacion(e.documentoHash ?? ''), firma });
  }

  async firmarLiquidacion(token: string, dto: FirmarAcuarioDto, ip: string | null) {
    const e = await this.enlacePorToken(token, 'liquidacion');
    const estado = estadoLiquidacion(e);
    if (estado === 'firmada') throw new BadRequestException('Este documento ya está firmado.');
    if (estado === 'vencida') throw new BadRequestException('Este enlace venció. Pedí uno nuevo a Conejo Aquatics.');
    firmaDesdeDataUrl(dto.firma);

    // La condición va en el UPDATE para que dos envíos a la vez no firmen dos veces.
    const ahora = new Date();
    const res = await this.enlaceRepo
      .createQueryBuilder()
      .update()
      .set({
        firmadoEn: ahora,
        firmanteNombre: dto.nombre.trim(),
        firmanteCedula: dto.cedula.trim(),
        firmaImagen: dto.firma,
        firmadoIp: ip,
        observacion: dto.observacion?.trim() || null,
      })
      .where('id = :id AND firmado_en IS NULL AND revocado_en IS NULL AND expira_en > :ahora', { id: e.id, ahora })
      .execute();
    if (res.affected !== 1) throw new BadRequestException('Este documento ya no se puede firmar.');
    return { firmadoEn: ahora, codigo: codigoVerificacion(e.documentoHash ?? '') };
  }

  // ---- Público: portal de reposición ----

  async portalPublico(token: string) {
    const e = await this.enlacePorToken(token, 'portal');
    const acuario = await this.ubicaciones.buscar(e.ubicacionId);
    const [productos, solicitudes] = await Promise.all([
      this.productosParaPedir(acuario.id),
      this.solicitudRepo.find({ where: { ubicacionId: acuario.id }, relations: { lineas: true }, order: { creadoEn: 'DESC' }, take: 20 }),
    ]);
    return {
      acuario: { nombre: acuario.nombre, direccion: acuario.direccion },
      productos,
      solicitudes: solicitudes.map((s) => this.vistaSolicitud(s, false)),
    };
  }

  async crearSolicitudPublica(token: string, dto: CrearSolicitudAcuarioDto) {
    const e = await this.enlacePorToken(token, 'portal');
    const pendientes = await this.solicitudRepo.count({ where: { ubicacionId: e.ubicacionId, etapa: In(ETAPAS_SIN_SALIR) } });
    if (pendientes >= LIMITE_PENDIENTES) {
      throw new BadRequestException('Ya tenés pedidos pendientes de envío. Esperá a que Conejo los envíe antes de pedir más.');
    }
    const solicitud = await this.guardarSolicitud(e.ubicacionId, dto, 'Pedido hecho por el acuario desde su portal');
    return { id: solicitud.id, numero: solicitud.numero, etapa: solicitud.etapa };
  }

  // ---- Admin: pedido armado a mano + enlace de entrega ----

  // Lo que Conejo puede enviar hoy: productos con existencia libre en el local principal.
  async productosParaPedirAdmin(ubicacionId: string) {
    await this.consignataria(ubicacionId);
    return this.productosParaPedir(ubicacionId);
  }

  // Conejo arma el pedido de reposición de un acuario (sin el límite de pendientes del portal) y obtiene
  // el enlace para mandarle cuando le avisa que va para allá.
  async crearSolicitudAdmin(ubicacionId: string, dto: CrearSolicitudAcuarioDto, usuarioId: string, usuarioNombre: string) {
    const acuario = await this.consignataria(ubicacionId);
    const solicitud = await this.guardarSolicitud(ubicacionId, dto, 'Pedido armado por Conejo', usuarioNombre);
    const enlace = await this.nuevoEnlaceEntrega(solicitud, usuarioId);
    await this.registrarActividad(usuarioId, ubicacionId, acuario.nombre, `Armó el pedido de reposición #${solicitud.numero} y generó su enlace de entrega.`);
    return { id: solicitud.id, numero: solicitud.numero, url: enlace.url };
  }

  // Enlace de entrega de un pedido ya existente (el anterior deja de funcionar).
  async crearEnlaceEntrega(solicitudId: string, usuarioId: string) {
    const s = await this.solicitudPorId(solicitudId);
    if (s.etapa === 'cancelado') throw new BadRequestException('Este pedido está cancelado.');
    const acuario = await this.consignataria(s.ubicacionId);
    const enlace = await this.nuevoEnlaceEntrega(s, usuarioId);
    await this.registrarActividad(usuarioId, s.ubicacionId, acuario.nombre, `Generó un nuevo enlace de entrega del pedido #${s.numero} (el anterior dejó de funcionar).`);
    return enlace;
  }

  // ---- Público: enlace de entrega (un pedido) ----

  async entregaPublica(token: string) {
    const { e, s } = await this.entregaPorToken(token);
    const acuario = await this.ubicaciones.buscar(e.ubicacionId);
    return { acuario: { nombre: acuario.nombre, direccion: acuario.direccion }, solicitud: this.vistaSolicitud(s, false) };
  }

  async recibirEntregaPublica(token: string, dto: RecibirSolicitudAcuarioDto, ip: string | null) {
    const { s } = await this.entregaPorToken(token);
    return this.confirmarRecepcion(s, dto, ip);
  }

  // El acuario confirma lo que le llegó, línea por línea, y firma. Solo cuando el pedido está enviado.
  async recibirSolicitudPublica(token: string, id: string, dto: RecibirSolicitudAcuarioDto, ip: string | null) {
    const e = await this.enlacePorToken(token, 'portal');
    const s = await this.solicitudRepo.findOne({ where: { id, ubicacionId: e.ubicacionId }, relations: { lineas: true } });
    if (!s) throw new NotFoundException('Pedido no encontrado.');
    return this.confirmarRecepcion(s, dto, ip);
  }

  // Recepción firmada de un pedido enviado (la usan el portal y el enlace de entrega).
  private async confirmarRecepcion(s: SolicitudAcuario, dto: RecibirSolicitudAcuarioDto, ip: string | null) {
    if (s.etapa !== 'enviado') throw new BadRequestException('Este pedido no está esperando confirmación de recepción.');
    const porItem = new Map(dto.lineas.map((l) => [l.itemId, l.recibida]));
    if (porItem.size !== dto.lineas.length || porItem.size !== s.lineas.length) {
      throw new BadRequestException('Indicá lo que recibiste de cada producto del pedido.');
    }
    for (const l of s.lineas) {
      const recibida = porItem.get(l.itemId);
      if (recibida === undefined) throw new BadRequestException(`Falta indicar lo que recibiste de «${l.nombreItem}».`);
      if (recibida > (l.enviada ?? 0)) {
        throw new BadRequestException(`«${l.nombreItem}»: no puede recibir más de lo enviado (${l.enviada ?? 0}).`);
      }
    }
    firmaDesdeDataUrl(dto.firma);

    const observacion = dto.observacion?.trim() || null;
    for (const l of s.lineas) l.recibida = porItem.get(l.itemId) ?? 0;
    const nombre = dto.nombre.trim();
    s.etapa = 'confirmado';
    s.etapaEn = new Date();
    s.recibidaEn = new Date();
    s.firmanteNombre = nombre;
    s.firmanteCedula = dto.cedula.trim();
    s.firmaImagen = dto.firma;
    s.firmadoIp = ip;
    s.observacionRecepcion = observacion;
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(SolicitudAcuario).save(s);
      await registrarEvento(manager, {
        tipo: 'acuario',
        pedidoId: s.id,
        desde: 'enviado',
        hasta: 'confirmado',
        nota: `Recibido y firmado por ${nombre}${observacion ? `. Observación: ${observacion}` : ''}`,
      });
    });
    return this.vistaSolicitud(s, false);
  }

  // ---- Auxiliares ----

  private async productosParaPedir(acuarioId: string) {
    const principal = await this.ubicaciones.resolver(null);
    const [items, disponibles, enAcuario] = await Promise.all([
      this.dataSource.getRepository(InventarioItem).find({ where: { tipo: TipoItem.PRODUCTO_GENERAL }, order: { nombre: 'ASC' } }),
      this.disponiblesEnPrincipal(principal.id),
      this.dataSource.query(`SELECT item_id AS "itemId", cantidad::int AS cantidad FROM stock_ubicacion WHERE ubicacion_id = $1`, [acuarioId]) as Promise<{ itemId: string; cantidad: number }[]>,
    ]);
    const acuarioPorItem = new Map(enAcuario.map((f) => [f.itemId, f.cantidad]));
    return items
      .filter((i) => (disponibles.get(i.id) ?? 0) > 0)
      .map((i) => ({
        itemId: i.id,
        nombre: i.nombre,
        codigo: i.codigo,
        disponible: disponibles.get(i.id) ?? 0,
        enAcuario: acuarioPorItem.get(i.id) ?? 0,
      }));
  }

  // Valida las líneas contra lo disponible y guarda el pedido en etapa «recibido».
  private async guardarSolicitud(ubicacionId: string, dto: CrearSolicitudAcuarioDto, origen: string, usuarioNombre?: string) {
    const ids = dto.lineas.map((l) => l.itemId);
    if (new Set(ids).size !== ids.length) throw new BadRequestException('Un producto aparece repetido en el pedido.');
    const items = await this.dataSource.getRepository(InventarioItem).find({ where: { id: In(ids), tipo: TipoItem.PRODUCTO_GENERAL } });
    const porId = new Map(items.map((i) => [i.id, i]));
    const principal = await this.ubicaciones.resolver(null);
    const disponibles = await this.disponiblesEnPrincipal(principal.id);
    for (const l of dto.lineas) {
      const item = porId.get(l.itemId);
      if (!item) throw new BadRequestException('Uno de los productos ya no está disponible. Actualizá la página.');
      const disponible = disponibles.get(l.itemId) ?? 0;
      if (l.cantidad > disponible) throw new BadRequestException(`«${item.nombre}»: solo hay ${disponible} disponibles para pedir.`);
    }
    return this.dataSource.transaction(async (manager) => {
      const guardada = await manager.getRepository(SolicitudAcuario).save(
        manager.getRepository(SolicitudAcuario).create({
          ubicacionId,
          etapa: 'recibido',
          etapaEn: new Date(),
          nota: dto.nota?.trim() || null,
          lineas: dto.lineas.map((l) => ({
            itemId: l.itemId,
            nombreItem: porId.get(l.itemId)!.nombre,
            pedida: l.cantidad,
            enviada: null,
            recibida: null,
          })),
        }),
      );
      await registrarEvento(manager, {
        tipo: 'acuario',
        pedidoId: guardada.id,
        desde: null,
        hasta: 'recibido',
        nota: [origen, guardada.nota].filter(Boolean).join('. '),
        usuarioNombre,
      });
      return guardada;
    });
  }

  // Un solo enlace de entrega vigente por pedido.
  private async nuevoEnlaceEntrega(s: SolicitudAcuario, usuarioId: string) {
    const { token, hash } = generarToken();
    await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(EnlaceAcuario);
      await repo.update({ solicitudId: s.id, tipo: 'entrega', revocadoEn: IsNull() }, { revocadoEn: new Date() });
      await repo.save(repo.create({ ubicacionId: s.ubicacionId, solicitudId: s.id, tipo: 'entrega', tokenHash: hash, creadoPorId: usuarioId }));
    });
    return { url: this.urlPublica(`/entrega/${token}`) };
  }

  private async entregaPorToken(token: string) {
    const e = await this.enlacePorToken(token, 'entrega');
    if (!e.solicitudId) throw new NotFoundException('Este enlace no es válido.');
    const s = await this.solicitudRepo.findOne({ where: { id: e.solicitudId }, relations: { lineas: true } });
    if (!s) throw new NotFoundException('Pedido no encontrado.');
    return { e, s };
  }

  private cantidadesPorItem(dto: EnviarSolicitudAcuarioDto): Map<string, number> {
    const porItem = new Map(dto.lineas.map((l) => [l.itemId, l.cantidad]));
    if (porItem.size !== dto.lineas.length) throw new BadRequestException('Un producto aparece repetido.');
    return porItem;
  }

  private async consignataria(ubicacionId: string): Promise<Ubicacion> {
    const u = await this.ubicaciones.buscar(ubicacionId);
    if (u.tipo !== TipoUbicacion.CONSIGNATARIA) throw new BadRequestException(`«${u.nombre}» no es un acuario en consignación.`);
    if (!u.activa) throw new BadRequestException(`«${u.nombre}» está inactiva.`);
    return u;
  }

  private async solicitudPorId(id: string): Promise<SolicitudAcuario> {
    const s = await this.solicitudRepo.findOne({ where: { id }, relations: { lineas: true } });
    if (!s) throw new NotFoundException('Pedido no encontrado.');
    return s;
  }

  private async enlacePorToken(token: string, tipo: TipoEnlaceAcuario): Promise<EnlaceAcuario> {
    if (!tokenValido(token)) throw new NotFoundException('Este enlace no es válido.');
    const e = await this.enlaceRepo.findOne({ where: { tokenHash: hashToken(token), tipo } });
    if (!e || e.revocadoEn) throw new NotFoundException('Este enlace no es válido. Pedí uno nuevo a Conejo Aquatics.');
    return e;
  }

  private snapshotDe(e: EnlaceAcuario): Omit<DatosLiquidacion, 'codigo' | 'firma'> {
    if (!e.snapshot) throw new NotFoundException('Este enlace no tiene documento.');
    return e.snapshot;
  }

  // Lo que se puede pedir del local principal: stock menos lo apartado para pedidos web.
  private async disponiblesEnPrincipal(principalId: string): Promise<Map<string, number>> {
    const filas = (await this.dataSource.query(
      `SELECT s.item_id AS "itemId", (s.cantidad - COALESCE(r.reservado, 0))::int AS disponible
       FROM stock_ubicacion s
       JOIN inventario_items i ON i.id = s.item_id AND i.tipo = 'producto_general'
       LEFT JOIN (
         SELECT l.item_id, SUM(l.cantidad)::int AS reservado
         FROM pedido_web_lineas l JOIN pedidos_web p ON p.id = l.pedido_id
         WHERE p.ubicacion_id = $1 AND p.estado IN ('pendiente', 'listo')
         GROUP BY l.item_id
       ) r ON r.item_id = s.item_id
       WHERE s.ubicacion_id = $1`,
      [principalId],
    )) as { itemId: string; disponible: number }[];
    return new Map(filas.map((f) => [f.itemId, f.disponible]));
  }

  private vistaSolicitud(s: SolicitudAcuario, admin: boolean) {
    const lineas = [...s.lineas]
      .sort((a, b) => a.nombreItem.localeCompare(b.nombreItem))
      .map((l) => ({ itemId: l.itemId, nombre: l.nombreItem, pedida: l.pedida, enviada: l.enviada, recibida: l.recibida }));
    const base = {
      id: s.id,
      numero: s.numero,
      etapa: s.etapa,
      etapaEn: s.etapaEn,
      creadoEn: s.creadoEn,
      enviadaEn: s.enviadaEn,
      recibidaEn: s.recibidaEn,
      lineas,
      nota: s.nota,
      firmante: s.firmanteNombre ? { nombre: s.firmanteNombre, cedula: s.firmanteCedula } : null,
      observacionRecepcion: s.observacionRecepcion,
    };
    return admin ? { ...base, ubicacionId: s.ubicacionId } : base;
  }

  private urlPublica(ruta: string): string {
    const base = this.config.get<string>('PUBLIC_WEB_URL', 'http://localhost:3000/ac').replace(/\/$/, '');
    return `${base}${ruta}`;
  }

  private async registrarActividad(usuarioId: string, ubicacionId: string, nombre: string, descripcion: string) {
    await this.actividad.registrar({
      usuarioId,
      area: 'inventario',
      accion: 'acuario_portal',
      entidadTipo: 'ubicacion',
      entidadId: ubicacionId,
      entidadNombre: nombre,
      descripcion: `${nombre}: ${descripcion}`,
    });
  }
}

