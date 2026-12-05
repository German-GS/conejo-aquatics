import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { SeguimientoService } from './seguimiento.service.js';
import { SeguimientoController } from './seguimiento.controller.js';
import { ConsignacionModule } from '../consignacion/consignacion.module.js';
import { PedidosModule } from '../pedidos/pedidos.module.js';
import { AcuarioPortalModule } from '../acuario-portal/acuario-portal.module.js';

@Module({
  imports: [ConsignacionModule, PedidosModule, AcuarioPortalModule, PassportModule.register({ defaultStrategy: 'jwt' })],
  providers: [SeguimientoService],
  controllers: [SeguimientoController],
})
export class SeguimientoModule {}
