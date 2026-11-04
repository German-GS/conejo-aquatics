export type Alerta = {
  clave: string;
  nivel: "error" | "aviso" | "info";
  titulo: string;
  detalle: string;
  to: string;
};
