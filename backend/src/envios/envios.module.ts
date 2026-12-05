import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PassportModule } from '@nestjs/passport';
import { EnvioProducto } from './envio-producto.entity.js';
import { EnviosService } from './envios.service.js';
import { EnviosController } from './envios.controller.js';
import { EnviosPublicoController } from './envios-publico.controller.js';
import { FacturacionModule } from '../facturacion/facturacion.module.js';

@Module({
  imports: [TypeOrmModule.forFeature([EnvioProducto]), FacturacionModule, PassportModule.register({ defaultStrategy: 'jwt' })],
  providers: [EnviosService],
  controllers: [EnviosController, EnviosPublicoController],
})
export class EnviosModule {}
