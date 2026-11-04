import { BadRequestException, Body, Controller, Get, Param, Post, Put, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.interface.js';
import { ActividadService } from '../actividad/actividad.service.js';
import { ContabilidadService } from '../contabilidad/contabilidad.service.js';
import { SistemaGuard } from './sistema.guard.js';
import { MantenimientoService } from './mantenimiento.service.js';
import { AuditoriaService } from './auditoria.service.js';
import { IntegracionesService } from './integraciones.service.js';
import { SistemaService } from './sistema.service.js';
import { MetricasService } from './metricas.service.js';
import { ConexionesService } from './conexiones.service.js';
import { SaludService } from './salud.service.js';
import { AccesosService } from './accesos.service.js';
import { limiteValido } from './accesos.util.js';
import { AjusteManualDto, ReversarAsientoDto } from './dto/ajuste-manual.dto.js';
import { colonesExacto } from '../common/util/formato.js';

// Consola del administrador del sistema (la cuenta protegida). Todo lo que
// se hace acá queda en la bitácora (área "sistema").
@Controller('sistema')
@UseGuards(JwtAuthGuard, SistemaGuard)
export class SistemaController {
  constructor(
    private readonly sistema: SistemaService,
    private readonly contabilidad: ContabilidadService,
    private readonly actividad: ActividadService,
    private readonly metricas: MetricasService,
    private readonly conexiones: ConexionesService,
    private readonly salud: SaludService,
    private readonly accesos: AccesosService,
    private readonly mantenimiento: MantenimientoService,
    private readonly auditoria: AuditoriaService,
    private readonly integraciones: IntegracionesService,
  ) {}

  // ---- Estado del sistema: el mismo contrato que Conejo Blanco, para la pantalla única del panel ----

  @Get('metricas')
  verMetricas(@Query('minutos') minutos?: string) {
    return this.metricas.instantanea(Number(minutos) || 60);
  }

  @Get('salud')
  verSalud() {
    return this.salud.reporte();
  }

  // Errores del servidor (5xx) para la vista «Errores» del panel.
  @Get('errores')
  verErrores(@Query('limite') limite?: string) {
    return this.metricas.erroresRecientes(limiteValido(limite));
  }

  // Modo mantenimiento de este sistema (lo maneja el Panel Conejo). El administrador del sistema sigue entrando.
  @Get('mantenimiento')
  verMantenimiento() {
    return this.mantenimiento.estado();
  }

  @Put('mantenimiento')
  async cambiarMantenimiento(@Body() body: { activo?: unknown; mensaje?: unknown }) {
    try {
      return await this.mantenimiento.fijar(body ?? {});
    } catch (err) {
      throw new BadRequestException(err instanceof Error ? err.message : 'Cambio no válido.');
    }
  }

  // Salud de los servicios externos que usa este sistema (pestaña «Integraciones» del panel).
  @Get('integraciones')
  verIntegraciones() {
    return this.integraciones.revisar();
  }

  // Auditoría: todo lo que se hizo en este sistema (para la pestaña «Auditoría» del panel).
  @Get('auditoria')
  verAuditoria(@Query() q: Record<string, unknown>) {
    return this.auditoria.listar(q);
  }

  @Get('conexiones')
  verConexiones() {
    return this.conexiones.listar();
  }

  // Registro de ingresos (correctos, fallidos, bloqueos) para la vista «Accesos» del panel.
  @Get('accesos')
  verAccesos(@Query('limite') limite?: string) {
    return this.accesos.listar(limiteValido(limite));
  }

  @Post('integridad/ejecutar')
  async verificarIntegridad() {
    return this.salud.verificarIntegridad('manual');
  }

  @Get('estado')
  estado() {
    return this.sistema.estado();
  }

  @Get('conciliaciones')
  conciliaciones() {
    return this.sistema.conciliaciones();
  }

  @Get('usuarios')
  usuarios() {
    return this.sistema.usuarios();
  }

  @Post('usuarios/:id/cerrar-sesiones')
  cerrarSesiones(@Param('id') id: string, @CurrentUser() admin: UsuarioAutenticado) {
    return this.sistema.cerrarSesiones(id, admin.id);
  }

  // Con la misma forma en los tres sistemas (pestaña «Conectados» del panel).
  @Post('conexiones/cerrar-todas')
  cerrarTodas(@CurrentUser() admin: UsuarioAutenticado) {
    return this.sistema.cerrarTodasLasSesiones(admin.id);
  }

  @Post('conexiones/:id/cerrar-sesion')
  cerrarSesionDe(@Param('id') id: string, @CurrentUser() admin: UsuarioAutenticado) {
    return this.sistema.cerrarSesiones(id, admin.id);
  }

  @Get('asientos')
  asientos() {
    return this.contabilidad.listarAsientosConEstado(200);
  }

  @Post('asientos/manual')
  async ajusteManual(@Body() dto: AjusteManualDto, @CurrentUser() admin: UsuarioAutenticado) {
    const asiento = await this.contabilidad.registrarAjusteManual(dto);
    const total = dto.lineas.reduce((s, l) => s + (l.debe ?? 0), 0);
    await this.actividad.registrar({
      usuarioId: admin.id,
      area: 'sistema',
      accion: 'asiento_manual',
      entidadTipo: 'asiento',
      entidadId: asiento.id,
      descripcion: `Registró un asiento de ajuste por ${colonesExacto(total)}: ${dto.motivo.trim()}`,
    });
    return asiento;
  }

  @Post('asientos/:id/reversar')
  async reversar(
    @Param('id') id: string,
    @Body() dto: ReversarAsientoDto,
    @CurrentUser() admin: UsuarioAutenticado,
  ) {
    const reversa = await this.contabilidad.reversarAsiento(id, dto.motivo);
    await this.actividad.registrar({
      usuarioId: admin.id,
      area: 'sistema',
      accion: 'asiento_reversado',
      entidadTipo: 'asiento',
      entidadId: id,
      descripcion: `Reversó un asiento (${reversa.descripcion.slice(0, 120)})`,
    });
    return reversa;
  }

  @Get('exportar/actividad')
  async exportarActividad(
    @Res() res: Response,
    @CurrentUser() admin: UsuarioAutenticado,
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
  ) {
    const { csv, nombre } = await this.sistema.exportarActividad(admin.id, desde, hasta);
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${nombre}"` });
    res.send(csv);
  }

  @Get('exportar/libro-diario')
  async exportarLibroDiario(
    @Res() res: Response,
    @CurrentUser() admin: UsuarioAutenticado,
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
  ) {
    const { csv, nombre } = await this.sistema.exportarLibroDiario(admin.id, desde, hasta);
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${nombre}"` });
    res.send(csv);
  }
}
