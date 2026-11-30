import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PassportModule } from '@nestjs/passport';
import { Factura } from './factura.entity.js';
import { FacturaLinea } from './factura-linea.entity.js';
import { Cliente } from '../clientes/cliente.entity.js';
import { InventarioItem } from '../inventario/inventario-item.entity.js';
import { MovimientoInventario } from '../inventario/movimiento-inventario.entity.js';
import { Lote } from '../inventario/lote.entity.js';
import { ContabilidadModule } from '../contabilidad/contabilidad.module.js';
import { InventarioModule } from '../inventario/inventario.module.js';
import { FacturasService } from './facturas.service.js';
import { FacturasController } from './facturas.controller.js';
import { Pago } from './pago.entity.js';
import { PoliticaFacturacionService } from './politica-facturacion.service.js';
import { PagosService } from './pagos.service.js';
import { PagosController } from './pagos.controller.js';
import { NotaCredito } from './nota-credito.entity.js';
import { NotaCreditoLinea } from './nota-credito-linea.entity.js';
import { NotasCreditoService } from './notas-credito.service.js';
import { NotasCreditoController } from './notas-credito.controller.js';
import { ComprobantesService } from './comprobantes.service.js';
import { ComprobantesController } from './comprobantes.controller.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Factura, FacturaLinea, Cliente, InventarioItem, MovimientoInventario, Lote, Pago, NotaCredito, NotaCreditoLinea]),
    ContabilidadModule,
    InventarioModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
  ],
  providers: [FacturasService, PagosService, PoliticaFacturacionService, NotasCreditoService, ComprobantesService],
  controllers: [FacturasController, PagosController, NotasCreditoController, ComprobantesController],
  exports: [FacturasService],
})
export class FacturacionModule {}
