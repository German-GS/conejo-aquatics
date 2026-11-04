import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { BusquedaService } from './busqueda.service.js';
import { BusquedaController } from './busqueda.controller.js';

@Module({
  imports: [PassportModule.register({ defaultStrategy: 'jwt' })],
  providers: [BusquedaService],
  controllers: [BusquedaController],
})
export class BusquedaModule {}
