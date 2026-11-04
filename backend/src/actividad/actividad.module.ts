import { Global, Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PassportModule } from '@nestjs/passport';
import { RegistroActividad } from './registro-actividad.entity.js';
import { Usuario } from '../usuarios/usuario.entity.js';
import { ActividadService } from './actividad.service.js';
import { ForbiddenActividadFilter } from './forbidden-actividad.filter.js';
import { ActividadController } from './actividad.controller.js';

// Global para que Inventario y Catálogo (y lo que venga) puedan registrar
// sin importar el módulo en cada lado.
@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([RegistroActividad, Usuario]),
    PassportModule.register({ defaultStrategy: 'jwt' }),
  ],
  providers: [ActividadService, { provide: APP_FILTER, useClass: ForbiddenActividadFilter }],
  controllers: [ActividadController],
  exports: [ActividadService],
})
export class ActividadModule {}
