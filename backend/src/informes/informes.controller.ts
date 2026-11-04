import { Controller, DefaultValuePipe, Get, NotFoundException, Param, ParseIntPipe, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { InformesService } from './informes.service.js';
import { DatosService } from './datos.service.js';
import { aCsv } from './datos.util.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../auth/guards/permissions.guard.js';
import { RequirePermissions } from '../auth/decorators/permissions.decorator.js';
import { Permiso } from '../common/enums/permiso.enum.js';

@Controller('informes')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions(Permiso.INFORMES_VER)
export class InformesController {
  constructor(
    private readonly informesService: InformesService,
    private readonly datos: DatosService,
  ) {}

  // ---- Datos ordenados (una tabla por tema) para ver, descargar y llevar a Power BI ----

  @Get('datos')
  catalogoDatos() {
    return this.datos.catalogo();
  }

  @Get('datos/paquete.xlsx')
  async paquete(@Res() res: Response, @Query('desde') desde?: string, @Query('hasta') hasta?: string) {
    const { buffer, rango } = await this.datos.paqueteExcel(desde, hasta);
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="aquatics-datos-${rango.desde}_a_${rango.hasta}.xlsx"`,
    });
    res.send(buffer);
  }

  @Get('datos/:id')
  async verDatos(@Param('id') id: string, @Query('desde') desde?: string, @Query('hasta') hasta?: string) {
    const vista = await this.datos.vista(id, desde, hasta);
    if (!vista) throw new NotFoundException('Ese informe no existe.');
    return vista;
  }

  @Get('datos/:id/csv')
  async csv(@Param('id') id: string, @Res() res: Response, @Query('desde') desde?: string, @Query('hasta') hasta?: string) {
    const c = this.datos.conjunto(id);
    if (!c) throw new NotFoundException('Ese informe no existe.');
    const { filas, rango } = await this.datos.todasLasFilas(c, desde, hasta);
    const sufijo = c.usaRango ? `-${rango.desde}_a_${rango.hasta}` : '';
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="aquatics-${c.id}${sufijo}.csv"` });
    res.send(aCsv(c.columnas, filas));
  }

  @Get('ventas-mensuales')
  ventasMensuales(@Query('meses', new DefaultValuePipe(12), ParseIntPipe) meses: number) {
    return this.informesService.ventasMensuales(Math.min(Math.max(meses, 1), 36));
  }

  @Get('ventas-semanales')
  ventasSemanales(@Query('semanas', new DefaultValuePipe(12), ParseIntPipe) semanas: number) {
    return this.informesService.ventasSemanales(Math.min(Math.max(semanas, 1), 52));
  }

  // Informe de ventas: mayoreo vs. detalle, con serie, productos, clientes y listado.
  @Get('ventas')
  ventas(
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
    @Query('agrupar') agrupar?: string,
  ) {
    const a = agrupar === 'semana' || agrupar === 'mes' ? agrupar : 'dia';
    return this.informesService.informeVentas(desde, hasta, a);
  }

  @Get('productos-mas-vendidos')
  productos(@Query('desde') desde?: string, @Query('hasta') hasta?: string) {
    return this.informesService.productosMasVendidos(desde, hasta);
  }

  @Get('mejores-clientes')
  clientes(@Query('desde') desde?: string, @Query('hasta') hasta?: string) {
    return this.informesService.mejoresClientes(desde, hasta);
  }

  @Get('cobros-por-metodo')
  cobros(@Query('desde') desde?: string, @Query('hasta') hasta?: string) {
    return this.informesService.cobrosPorMetodo(desde, hasta);
  }

  @Get('cuentas-por-cobrar')
  cuentasPorCobrar() {
    return this.informesService.antiguedadCuentasPorCobrar();
  }
}
