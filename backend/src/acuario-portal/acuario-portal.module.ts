import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PassportModule } from '@nestjs/passport';
import { EnlaceAcuario } from './enlace-acuario.entity.js';
import { SolicitudAcuario, SolicitudAcuarioLinea } from './solicitud-acuario.entity.js';
import { AcuarioPortalService } from './acuario-portal.service.js';
import { AcuarioPortalAdminController } from './acuario-portal.controller.js';
import { AcuarioPortalPublicoController } from './acuario-portal-publico.controller.js';
import { ConsignacionModule } from '../consignacion/consignacion.module.js';
import { InventarioModule } from '../inventario/inventario.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([EnlaceAcuario, SolicitudAcuario, SolicitudAcuarioLinea]),
    ConsignacionModule,
    InventarioModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
  ],
  providers: [AcuarioPortalService],
  controllers: [AcuarioPortalAdminController, AcuarioPortalPublicoController],
  exports: [AcuarioPortalService],
})
export class AcuarioPortalModule {}
