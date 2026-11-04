export type ControlSistema = {
  clave: string;
  titulo: string;
  nivel: "ok" | "aviso" | "error";
  valor: string;
  detalle: string;
};

export type EstadoSistema = {
  servicio: {
    revision: string;
    servicio: string;
    entorno: string;
    node: string;
    uptimeSegundos: number;
    memoriaMB: number;
    hora: string;
  };
  base: { ok: boolean; latenciaMs: number; version: string };
  almacenamiento: { tipo: string; ok: boolean; archivos: number | null; latenciaMs: number | null };
  conteos: Record<string, number>;
  seguridad24h: {
    loginsFallidos: number;
    intentosBloqueados: number;
    accesosDenegados: number;
    ipsTop: { ip: string; intentos: number }[];
  };
  controles: ControlSistema[];
};

export type UsuarioSistema = {
  id: string;
  nombre: string;
  email: string;
  rol: string;
  activo: boolean;
  protegido: boolean;
  creadoEn: string;
  ultimoAcceso: string | null;
  fallidos24h: number;
};

export type Conciliacion = {
  concepto: string;
  auxiliar: string;
  valorAuxiliar: number;
  valorMayor: number;
  diferencia: number;
  cuadra: boolean;
  informativo: boolean;
  nota: string;
};

export type AsientoSistema = {
  id: string;
  fecha: string;
  descripcion: string;
  origenTipo: string | null;
  lineas: { id: string; cuenta: { codigo: string; nombre: string }; debe: string; haber: string }[];
  reversado: boolean;
  reversible: boolean;
  razonNoReversible: string | null;
};

// Cuentas de control: su saldo sale de facturas, pagos e inventario; no admiten asientos manuales.
export const CUENTAS_DE_CONTROL = ["1200", "1300", "1310", "1320"];

export function descargarBlob(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function duracion(segundos: number): string {
  const d = Math.floor(segundos / 86400);
  const h = Math.floor((segundos % 86400) / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  if (d > 0) return `${d} d ${h} h`;
  if (h > 0) return `${h} h ${m} min`;
  return `${m} min`;
}

export function haceCuanto(iso: string | null): string {
  if (!iso) return "Nunca";
  const seg = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (seg < 60) return "hace un momento";
  if (seg < 3600) return `hace ${Math.floor(seg / 60)} min`;
  if (seg < 86400) return `hace ${Math.floor(seg / 3600)} h`;
  return `hace ${Math.floor(seg / 86400)} d`;
}
