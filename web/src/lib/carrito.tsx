"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type LineaCarrito = {
  itemId: string;
  nombre: string;
  precioDetalle: number;
  imagenUrl: string | null;
  cantidad: number;
  // Dónde se retira (sin dato = el local). Solo los productos «retirables en consignación» pueden cambiarlo.
  ubicacionId?: string;
  retiroConsignacion?: boolean;
};

type Producto = Omit<LineaCarrito, "cantidad">;

type CarritoValor = {
  // false hasta leer lo guardado en el navegador: evita mostrar "vacío" por un instante.
  listo: boolean;
  lineas: LineaCarrito[];
  cantidadTotal: number;
  subtotal: number;
  agregar: (producto: Producto, cantidad?: number) => void;
  cambiarCantidad: (itemId: string, cantidad: number) => void;
  quitar: (itemId: string) => void;
  cambiarPunto: (itemId: string, ubicacionId: string) => void;
  vaciar: () => void;
};

const CLAVE = "conejo-aquatics-carrito";
const CarritoContext = createContext<CarritoValor | null>(null);

// El carrito vive en el navegador de quien compra: no hace falta cuenta para comprar.
// Se guarda en localStorage; si el navegador lo bloquea, el carrito sigue en memoria.
export function CarritoProvider({ children }: { children: ReactNode }) {
  const [lineas, setLineas] = useState<LineaCarrito[]>([]);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    try {
      const guardado = window.localStorage.getItem(CLAVE);
      if (guardado) setLineas(JSON.parse(guardado) as LineaCarrito[]);
    } catch {
      // Dato dañado o storage bloqueado: arranca vacío.
    }
    setListo(true);
  }, []);

  useEffect(() => {
    if (!listo) return;
    try {
      window.localStorage.setItem(CLAVE, JSON.stringify(lineas));
    } catch {
      // Sin storage, el carrito dura lo que dure la página.
    }
  }, [lineas, listo]);

  const agregar = useCallback((producto: Producto, cantidad = 1) => {
    setLineas((prev) => {
      const existe = prev.find((l) => l.itemId === producto.itemId);
      if (existe) {
        // Si lo vuelve a agregar desde otro punto, la línea pasa a ese punto.
        return prev.map((l) =>
          l.itemId === producto.itemId
            ? { ...l, cantidad: l.cantidad + cantidad, ubicacionId: producto.ubicacionId ?? l.ubicacionId }
            : l,
        );
      }
      return [...prev, { ...producto, cantidad }];
    });
  }, []);

  const cambiarCantidad = useCallback((itemId: string, cantidad: number) => {
    setLineas((prev) =>
      cantidad <= 0
        ? prev.filter((l) => l.itemId !== itemId)
        : prev.map((l) => (l.itemId === itemId ? { ...l, cantidad } : l)),
    );
  }, []);

  const quitar = useCallback((itemId: string) => {
    setLineas((prev) => prev.filter((l) => l.itemId !== itemId));
  }, []);

  const cambiarPunto = useCallback((itemId: string, ubicacionId: string) => {
    setLineas((prev) => prev.map((l) => (l.itemId === itemId ? { ...l, ubicacionId } : l)));
  }, []);

  const vaciar = useCallback(() => setLineas([]), []);

  const valor = useMemo<CarritoValor>(
    () => ({
      listo,
      lineas,
      cantidadTotal: lineas.reduce((s, l) => s + l.cantidad, 0),
      subtotal: lineas.reduce((s, l) => s + l.cantidad * l.precioDetalle, 0),
      agregar,
      cambiarCantidad,
      quitar,
      cambiarPunto,
      vaciar,
    }),
    [listo, lineas, agregar, cambiarCantidad, quitar, cambiarPunto, vaciar],
  );

  return <CarritoContext.Provider value={valor}>{children}</CarritoContext.Provider>;
}

export function useCarrito(): CarritoValor {
  const ctx = useContext(CarritoContext);
  if (!ctx) throw new Error("useCarrito debe usarse dentro de CarritoProvider");
  return ctx;
}
