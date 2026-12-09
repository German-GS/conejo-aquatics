import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PassportModule } from '@nestjs/passport';
import { Categoria } from './categoria.entity.js';
import { Marca } from './marca.entity.js';
import { MarcasService } from './marcas.service.js';
import { MarcasController } from './marcas.controller.js';
import { InventarioItem } from '../inventario/inventario-item.entity.js';
import { CategoriasService } from './categorias.service.js';
import { CategoriasController } from './categorias.controller.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Categoria, Marca, InventarioItem]),
    PassportModule.register({ defaultStrategy: 'jwt' }),
  ],
  providers: [CategoriasService, MarcasService],
  controllers: [CategoriasController, MarcasController],
  exports: [CategoriasService, MarcasService],
})
export class CatalogoModule {}
