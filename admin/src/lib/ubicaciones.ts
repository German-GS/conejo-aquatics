import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";

export type TipoUbicacion = "propia" | "consignataria";

export const TIPO_UBICACION_LABELS: Record<TipoUbicacion, string> = {
  propia: "Local propio",
  consignataria: "Acuario en consignación",
};

export type Ubicacion = {
  id: string;
  nombre: string;
  tipo: TipoUbicacion;
  direccion: string | null;
  // Solo acuarios: comisión sobre sus ventas de consignación (null = sin definir).
  porcentajeComision: string | null;
  esPrincipal: boolean;
  activa: boolean;
};

export type ExistenciaUbicacion = {
  ubicacionId: string;
  nombre: string;
  tipo: TipoUbicacion;
  cantidad: number;
};

// Carga las ubicaciones (la principal primero). Se usa en los formularios que
// piden dónde sale o entra la mercancía.
export function useUbicaciones() {
  const [ubicaciones, setUbicaciones] = useState<Ubicacion[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    try {
      setUbicaciones(await api.get<Ubicacion[]>("/inventario/ubicaciones"));
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudieron cargar las ubicaciones.");
    }
  }, []);

  useEffect(() => {
    recargar();
  }, [recargar]);

  return { ubicaciones, error, recargar };
}

export function principalDe(ubicaciones: Ubicacion[] | null): Ubicacion | undefined {
  return ubicaciones?.find((u) => u.esPrincipal);
}
