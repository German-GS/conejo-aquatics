// Unidades que realmente se pueden vender de un producto (alias `i` = inventario_items): en un
// animal vivo solo cuentan los lotes ya disponibles (no los que siguen en cuarentena).
export const DISPONIBLE_SQL = `CASE WHEN i.tipo = 'animal_vivo'
  THEN COALESCE((SELECT SUM(l.cantidad_disponible) FROM lotes l
                  WHERE l.item_id = i.id AND l.estado = 'disponible'), 0)
  ELSE i.stock END`;
