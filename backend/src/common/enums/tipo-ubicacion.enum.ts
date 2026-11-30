// Dónde está físicamente el stock. Por ahora es solo ubicación física: la
// propiedad (propio o de consignación) y la liquidación se definen aparte.
export enum TipoUbicacion {
  PROPIA = 'propia', // el local de Conejo Aquatics
  CONSIGNATARIA = 'consignataria', // un acuario que tiene mercancía en consignación
}
