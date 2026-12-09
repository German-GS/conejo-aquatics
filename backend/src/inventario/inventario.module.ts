import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PassportModule } from '@nestjs/passport';
import { InventarioItem } from './inventario-item.entity.js';
import { Lote } from './lote.entity.js';
import { MovimientoInventario } from './movimiento-inventario.entity.js';
import { Ubicacion } from './ubicacion.entity.js';
import { StockUbicacion } from './stock-ubicacion.entity.js';
import { UbicacionesService } from './ubicaciones.service.js';
import { Categoria } from '../catalogo/categoria.entity.js';
import { Marca } from '../catalogo/marca.entity.js';
import { ContabilidadModule } from '../contabilidad/contabilidad.module.js';
import { InventarioService } from './inventario.service.js';
import { ImportacionInventarioService } from './importacion-inventario.service.js';
import { ExportacionInventarioService } from './exportacion-inventario.service.js';
import { CatalogoPdfService } from './catalogo-pdf.service.js';
import { InventarioController } from './inventario.controller.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([InventarioItem, Lote, MovimientoInventario, Categoria, Marca, Ubicacion, StockUbicacion]),
    PassportModule.register({ defaultStrategy: 'jwt' }),
    ContabilidadModule,
  ],
  providers: [InventarioService, ImportacionInventarioService, ExportacionInventarioService, CatalogoPdfService, UbicacionesService],
  controllers: [InventarioController],
  exports: [InventarioService, UbicacionesService],
})
export class InventarioModule {}
