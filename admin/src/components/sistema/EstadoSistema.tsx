import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, CircleAlert, Loader2, RefreshCw, XCircle } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { duracion, type EstadoSistema as Estado } from "@/lib/sistema";

const NIVEL = {
  ok: { icono: CheckCircle2, clase: "text-seafoam-600", fondo: "bg-seafoam-50" },
  aviso: { icono: CircleAlert, clase: "text-amber-600", fondo: "bg-amber-50" },
  error: { icono: XCircle, clase: "text-red-600", fondo: "bg-red-50" },
} as const;

const ETIQUETAS_CONTEO: Record<string, string> = {
  usuarios: "Usuarios",
  usuarios_activos: "Activos",
  clientes: "Clientes",
  productos: "Productos",
  facturas: "Facturas",
  pagos: "Pagos",
  asientos: "Asientos",
  actividad: "Registros de actividad",
};

function Tarjeta({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-abyss-900/5 bg-white p-5 shadow-sm">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-abyss-900/45">{titulo}</h3>
      <div className="mt-3 space-y-1.5 text-sm">{children}</div>
    </div>
  );
}

const Fila = ({ k, v }: { k: string; v: React.ReactNode }) => (
  <div className="flex items-baseline justify-between gap-3">
    <span className="text-abyss-900/55">{k}</span>
    <span className="text-right font-medium text-abyss-900">{v}</span>
  </div>
);

export function EstadoSistema() {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      setEstado(await api.get<Estado>("/sistema/estado"));
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cargar el estado.");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
    const t = setInterval(cargar, 30_000); // se refresca solo cada 30 s
    return () => clearInterval(t);
  }, [cargar]);

  if (error) return <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>;
  if (!estado) {
    return (
      <p className="flex items-center justify-center gap-2 py-10 text-sm text-abyss-900/40">
        <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
      </p>
    );
  }

  const { servicio, base, almacenamiento, seguridad24h, controles } = estado;
  const errores = controles.filter((c) => c.nivel === "error").length;
  const avisos = controles.filter((c) => c.nivel === "aviso").length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p
          className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${
            errores > 0
              ? "bg-red-50 text-red-600"
              : avisos > 0
                ? "bg-amber-50 text-amber-600"
                : "bg-seafoam-50 text-seafoam-600"
          }`}
        >
          {errores > 0
            ? `${errores} problema${errores === 1 ? "" : "s"} por corregir`
            : avisos > 0
              ? `Sin errores · ${avisos} aviso${avisos === 1 ? "" : "s"}`
              : "Todo en orden"}
        </p>
        <button
          onClick={cargar}
          disabled={cargando}
          className="flex items-center gap-1.5 rounded-xl border border-abyss-900/10 bg-white px-3.5 py-2 text-sm font-semibold text-abyss-900/65 hover:bg-mist-100 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${cargando ? "animate-spin" : ""}`} />
          Actualizar
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Tarjeta titulo="Servicio">
          <Fila k="Entorno" v={servicio.entorno} />
          <Fila k="Revisión" v={<span className="font-mono text-xs">{servicio.revision}</span>} />
          <Fila k="Tiempo encendido" v={duracion(servicio.uptimeSegundos)} />
          <Fila k="Memoria" v={`${servicio.memoriaMB} MB`} />
          <Fila k="Node" v={servicio.node} />
        </Tarjeta>
        <Tarjeta titulo="Base de datos">
          <Fila k="Conexión" v={base.ok ? "✓ responde" : "✗ sin respuesta"} />
          <Fila k="Latencia" v={`${base.latenciaMs} ms`} />
          <Fila k="PostgreSQL" v={base.version.split(" ")[0]} />
        </Tarjeta>
        <Tarjeta titulo="Almacenamiento de fotos">
          <Fila k="Tipo" v={almacenamiento.tipo} />
          <Fila k="Estado" v={almacenamiento.ok ? "✓ responde" : "✗ sin acceso"} />
          <Fila k="Archivos" v={almacenamiento.archivos ?? "—"} />
          <Fila k="Latencia" v={almacenamiento.latenciaMs !== null ? `${almacenamiento.latenciaMs} ms` : "—"} />
        </Tarjeta>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Tarjeta titulo="Seguridad · últimas 24 horas">
          <Fila k="Inicios de sesión fallidos" v={seguridad24h.loginsFallidos} />
          <Fila k="Intentos bloqueados" v={seguridad24h.intentosBloqueados} />
          <Fila k="Accesos sin permiso" v={seguridad24h.accesosDenegados} />
          {seguridad24h.ipsTop.length > 0 && (
            <div className="border-t border-abyss-900/5 pt-2.5">
              <p className="mb-1 text-xs text-abyss-900/45">IP con más intentos fallidos</p>
              {seguridad24h.ipsTop.map((i) => (
                <Fila key={i.ip} k={i.ip} v={`${i.intentos} intento${i.intentos === 1 ? "" : "s"}`} />
              ))}
            </div>
          )}
          <Link to="/actividad" className="inline-block pt-1.5 text-xs font-semibold text-ocean-700 hover:underline">
            Ver la bitácora de seguridad →
          </Link>
        </Tarjeta>
        <Tarjeta titulo="Datos en el sistema">
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5">
            {Object.entries(estado.conteos).map(([k, v]) => (
              <Fila key={k} k={ETIQUETAS_CONTEO[k] ?? k} v={Number(v).toLocaleString("es-CR")} />
            ))}
          </div>
        </Tarjeta>
      </div>

      <div className="overflow-hidden rounded-2xl border border-abyss-900/5 bg-white shadow-sm">
        <div className="border-b border-abyss-900/5 bg-mist-50/60 px-5 py-3">
          <h2 className="font-display text-sm font-bold text-abyss-900">Controles de integridad</h2>
        </div>
        <div className="divide-y divide-abyss-900/5">
          {controles.map((c) => {
            const n = NIVEL[c.nivel];
            const Icono = n.icono;
            return (
              <div key={c.clave} className="flex items-start gap-3 px-5 py-3">
                <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${n.fondo} ${n.clase}`}>
                  <Icono className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-abyss-900">{c.titulo}</p>
                  <p className="text-xs text-abyss-900/55">{c.detalle}</p>
                </div>
                <span className={`shrink-0 text-sm font-bold ${n.clase}`}>{c.valor}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
