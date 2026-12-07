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

// Categorías hermanas de una (las que comparten su padre); si es de primer nivel, las de primer nivel.
export function hermanasDe(arbol: NodoCategoria[], id: string): NodoCategoria[] {
  if (arbol.some((n) => n.id === id)) return arbol;
  for (const nodo of arbol) {
    if (nodo.hijos.some((h) => h.id === id)) return nodo.hijos;
    const r = hermanasDe(nodo.hijos, id);
    if (r.length) return r;
  }
  return [];
}

// ¿El producto pertenece a alguna de estas categorías? Cuenta su sección principal y las otras donde aparece.
export function perteneceA(p: { categoria: { id: string } | null; categoriasExtra?: { id: string }[] }, ids: Set<string>): boolean {
  return (p.categoria !== null && ids.has(p.categoria.id)) || (p.categoriasExtra ?? []).some((c) => ids.has(c.id));
}
