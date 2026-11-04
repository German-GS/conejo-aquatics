import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { ContabilidadModule } from '../contabilidad/contabilidad.module.js';
import { ActividadModule } from '../actividad/actividad.module.js';
import { VentasHistoricasService } from './ventas-historicas.service.js';
import { VentasHistoricasController } from './ventas-historicas.controller.js';

@Module({
  imports: [PassportModule.register({ defaultStrategy: 'jwt' }), ActividadModule, ContabilidadModule],
  providers: [VentasHistoricasService],
  controllers: [VentasHistoricasController],
  exports: [VentasHistoricasService],
})
export class VentasHistoricasModule {}
