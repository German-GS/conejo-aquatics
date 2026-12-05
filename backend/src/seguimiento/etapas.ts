import { BadRequestException } from '@nestjs/common';

// Etapas del seguimiento. Son las mismas para los pedidos de la tienda en línea y para
// los pedidos de reposición de los acuarios. Recibido→…→Enviado se avanza desde el tablero;
// el último paso (recibido firmado, o entregado y cobrado en la web) tiene su propia acción.
export const ETAPAS = ['recibido', 'preparacion', 'listo_envio', 'en_camino', 'enviado', 'confirmado', 'cancelado'] as const;
export type Etapa = (typeof ETAPAS)[number];

export const SECUENCIA: Etapa[] = ['recibido', 'preparacion', 'listo_envio', 'en_camino', 'enviado'];

export const ETAPA_TEXTO: Record<Etapa, string> = {
  recibido: 'Recibido',
  preparacion: 'En preparación',
  listo_envio: 'Listo para enviar',
  en_camino: 'En camino',
  enviado: 'Enviado',
  confirmado: 'Recibido y firmado',
  cancelado: 'Cancelado',
};

export function esActiva(etapa: Etapa): boolean {
  return etapa !== 'confirmado' && etapa !== 'cancelado';
}

export function siguienteEtapa(etapa: Etapa): Etapa | null {
  const i = SECUENCIA.indexOf(etapa);
  if (i < 0 || i === SECUENCIA.length - 1) return null;
  return SECUENCIA[i + 1];
}

// Solo se avanza un paso a la vez: así el historial cuenta toda la historia del pedido.
export function validarAvance(actual: Etapa, nueva: Etapa): void {
  if (!esActiva(actual)) {
    throw new BadRequestException(`Este pedido está ${ETAPA_TEXTO[actual].toLowerCase()} y ya no se puede avanzar.`);
  }
  if (siguienteEtapa(actual) !== nueva) {
    const sig = siguienteEtapa(actual);
    throw new BadRequestException(
      sig
        ? `Desde «${ETAPA_TEXTO[actual]}» solo se puede pasar a «${ETAPA_TEXTO[sig]}».`
        : `«${ETAPA_TEXTO[actual]}» no tiene un paso siguiente desde aquí.`,
    );
  }
}

export function esEtapa(valor: string): valor is Etapa {
  return (ETAPAS as readonly string[]).includes(valor);
}
