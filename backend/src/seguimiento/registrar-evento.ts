import type { EntityManager } from 'typeorm';
import { SeguimientoEvento, type TipoPedidoSeguimiento } from './seguimiento-evento.entity.js';
import type { Etapa } from './etapas.js';

// Se llama dentro de la misma transacción que cambia el pedido, así el historial nunca queda desfasado.
export async function registrarEvento(
  manager: EntityManager,
  datos: {
    tipo: TipoPedidoSeguimiento;
    pedidoId: string;
    desde: Etapa | null;
    hasta: Etapa;
    nota?: string | null;
    usuarioNombre?: string | null;
  },
): Promise<void> {
  await manager.getRepository(SeguimientoEvento).save(
    manager.getRepository(SeguimientoEvento).create({
      tipo: datos.tipo,
      pedidoId: datos.pedidoId,
      etapaAnterior: datos.desde,
      etapaNueva: datos.hasta,
      nota: datos.nota ?? null,
      usuarioNombre: datos.usuarioNombre ?? null,
    }),
  );
}
