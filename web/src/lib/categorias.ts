import type { NodoCategoria } from "@/lib/api";

// Busca una categoría por id en el árbol del catálogo, a cualquier profundidad.
export function buscarNodo(arbol: NodoCategoria[], id: string): NodoCategoria | undefined {
  for (const nodo of arbol) {
    if (nodo.id === id) return nodo;
    const hijo = buscarNodo(nodo.hijos, id);
    if (hijo) return hijo;
  }
  return undefined;
}

// Ids de una categoría y de todas las que cuelgan de ella: los productos suelen estar en las hijas.
export function idsConDescendientes(nodo: NodoCategoria): Set<string> {
  const ids = new Set<string>([nodo.id]);
  for (const hijo of nodo.hijos) for (const id of idsConDescendientes(hijo)) ids.add(id);
  return ids;
}
