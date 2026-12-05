import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PassportModule } from '@nestjs/passport';
import { PedidoWeb } from './pedido-web.entity.js';
import { PedidoWebLinea } from './pedido-web-linea.entity.js';
import { Cliente } from '../clientes/cliente.entity.js';
import { InventarioModule } from '../inventario/inventario.module.js';
import { FacturacionModule } from '../facturacion/facturacion.module.js';
import { PedidosService } from './pedidos.service.js';
import { PedidosController } from './pedidos.controller.js';
import { PedidosPublicoController } from './pedidos-publico.controller.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([PedidoWeb, PedidoWebLinea, Cliente]),
    InventarioModule,
    FacturacionModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
  ],
  providers: [PedidosService],
  controllers: [PedidosController, PedidosPublicoController],
  exports: [PedidosService],
})
export class PedidosModule {}
