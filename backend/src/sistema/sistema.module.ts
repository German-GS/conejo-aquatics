import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { MantenimientoInterceptor } from './mantenimiento.interceptor.js';
import { MantenimientoService } from './mantenimiento.service.js';
import { AuditoriaService } from './auditoria.service.js';
import { IntegracionesService } from './integraciones.service.js';
import { PassportModule } from '@nestjs/passport';
import { ContabilidadModule } from '../contabilidad/contabilidad.module.js';
import { InventarioModule } from '../inventario/inventario.module.js';
import { UsuariosModule } from '../usuarios/usuarios.module.js';
import { SistemaService } from './sistema.service.js';
import { SistemaController } from './sistema.controller.js';
import { MetricasService } from './metricas.service.js';
import { ConexionesService } from './conexiones.service.js';
import { SaludService } from './salud.service.js';
import { MonitorService } from './monitor.service.js';
import { AccesosService } from './accesos.service.js';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    ContabilidadModule,
    InventarioModule,
    UsuariosModule,
  ],
  providers: [SistemaService, MetricasService, ConexionesService, SaludService, MonitorService, AccesosService, MantenimientoService, AuditoriaService, IntegracionesService, { provide: APP_INTERCEPTOR, useClass: MantenimientoInterceptor }],
  controllers: [SistemaController],
  exports: [SistemaService, MonitorService],
})
export class SistemaModule {}
