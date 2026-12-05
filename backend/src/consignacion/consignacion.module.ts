import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PassportModule } from '@nestjs/passport';
import { VentaConsignacion } from './venta-consignacion.entity.js';
import { InventarioModule } from '../inventario/inventario.module.js';
import { ContabilidadModule } from '../contabilidad/contabilidad.module.js';
import { ConsignacionService } from './consignacion.service.js';
import { ConsignacionController } from './consignacion.controller.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([VentaConsignacion]),
    InventarioModule,
    ContabilidadModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
  ],
  providers: [ConsignacionService],
  controllers: [ConsignacionController],
  exports: [ConsignacionService],
})
export class ConsignacionModule {}
