export type TipoColumna = "texto" | "entero" | "numero" | "fecha" | "booleano";

export type ColumnaDatos = { clave: string; titulo: string; tipo: TipoColumna };

export type ConjuntoDatos = {
  id: string;
  titulo: string;
  descripcion: string;
  usaRango: boolean;
  columnas: ColumnaDatos[];
};

export type VistaDatos = {
  id: string;
  titulo: string;
  usaRango: boolean;
  desde: string | null;
  hasta: string | null;
  columnas: ColumnaDatos[];
  total: number;
  filas: Record<string, string | number | boolean | null>[];
  truncado: boolean;
};
