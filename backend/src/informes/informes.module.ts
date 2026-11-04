import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { FacturacionModule } from '../facturacion/facturacion.module.js';
import { ContabilidadModule } from '../contabilidad/contabilidad.module.js';
import { InformesService } from './informes.service.js';
import { DatosService } from './datos.service.js';
import { InformesController } from './informes.controller.js';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    FacturacionModule,
    ContabilidadModule,
  ],
  providers: [InformesService, DatosService],
  controllers: [InformesController],
})
export class InformesModule {}
