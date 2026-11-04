import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { FacturacionModule } from '../facturacion/facturacion.module.js';
import { SistemaModule } from '../sistema/sistema.module.js';
import { NotificacionesService } from './notificaciones.service.js';
import { NotificacionesController } from './notificaciones.controller.js';

@Module({
  imports: [PassportModule.register({ defaultStrategy: 'jwt' }), FacturacionModule, SistemaModule],
  providers: [NotificacionesService],
  controllers: [NotificacionesController],
})
export class NotificacionesModule {}
