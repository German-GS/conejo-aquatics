import { useEffect, useState } from "react";
import { Loader2, RotateCcw, ShieldCheck, X } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import {
  PERMISO_FUNCIONES,
  PERMISO_GRUPOS,
  PERMISO_LABELS,
  ROL_LABELS,
  type Permiso,
  type RolUsuario,
} from "@/lib/permisos";
import { Interruptor } from "@/components/Interruptor";

type PermisosResponse = {
  rol: RolUsuario;
  efectivos: Permiso[];
  delRol: Permiso[];
  overrides: { permiso: Permiso; concedido: boolean }[];
};

export function PermisosPanel({
  usuarioId,
  nombre,
  onClose,
}: {
  usuarioId: string;
  nombre: string;
  onClose: () => void;
}) {
  const [data, setData] = useState<PermisosResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, setPendiente] = useState<Permiso | null>(null);

  useEffect(() => {
    let vigente = true;
    api
      .get<PermisosResponse>(`/usuarios/${usuarioId}/permisos`)
      .then((res) => vigente && setData(res))
      .catch((err) => {
        if (vigente) setError(err instanceof ApiError ? err.message : "No se pudieron cargar los permisos.");
      });
    return () => {
      vigente = false;
    };
  }, [usuarioId]);

  async function toggle(permiso: Permiso, concedidoActual: boolean) {
    if (!data) return;
    setPendiente(permiso);
    setError(null);
    try {
      const res = await api.patch<PermisosResponse>(
        `/usuarios/${usuarioId}/permisos`,
        { permiso, concedido: !concedidoActual },
      );
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo actualizar el permiso.");
    } finally {
      setPendiente(null);
    }
  }

  const defaultsDelRol = data?.delRol ?? [];
  const [restableciendo, setRestableciendo] = useState(false);

  async function restablecer() {
    setRestableciendo(true);
    setError(null);
    try {
      setData(await api.delete<PermisosResponse>(`/usuarios/${usuarioId}/permisos`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo restablecer.");
    } finally {
      setRestableciendo(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-abyss-950/40">
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-abyss-900/5 px-6 py-5">
          <div>
            <h2 className="font-display text-lg font-bold text-abyss-900">
              Permisos
            </h2>
            <p className="text-sm text-abyss-900/55">
              {nombre}
              {data && (
                <span className="ml-1.5 rounded-full bg-mist-100 px-2 py-0.5 text-xs font-semibold text-abyss-900/60">
                  {ROL_LABELS[data.rol]}
                </span>
              )}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-abyss-900/40 hover:bg-mist-100"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {data?.rol === "administrador" ? (
            <div className="flex flex-col items-center gap-3 py-16 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-ocean-700 to-turquoise-500 text-white">
                <ShieldCheck className="h-6 w-6" />
              </span>
              <p className="max-w-[220px] text-sm text-abyss-900/60">
                Los administradores siempre tienen todos los permisos — no
                se pueden restringir.
              </p>
            </div>
          ) : !data ? (
            <p className="text-sm text-abyss-900/50">Cargando…</p>
          ) : (
            <div className="space-y-6">
              {error && (
                <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">
                  {error}
                </p>
              )}
              {data.efectivos.length !== defaultsDelRol.length ||
              data.efectivos.some((p) => !defaultsDelRol.includes(p)) ? (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
                  <span>Esta persona tiene ajustes que la separan de su perfil.</span>
                  <button
                    type="button"
                    onClick={restablecer}
                    disabled={restableciendo || pendiente !== null}
                    className="flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100 disabled:opacity-50"
                  >
                    {restableciendo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
                    Volver al perfil
                  </button>
                </div>
              ) : (
                <p className="rounded-xl bg-mist-50 px-4 py-3 text-sm text-abyss-900/55">
                  Esta persona tiene exactamente los permisos de su perfil. Activá o quitá lo que necesite distinto.
                </p>
              )}
              {PERMISO_GRUPOS.map((grupo) => (
                <div key={grupo.titulo}>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-abyss-900/40">
                    {grupo.titulo}
                  </h3>
                  <div className="space-y-1">
                    {grupo.permisos.map((permiso) => {
                      const concedido = data.efectivos.includes(permiso);
                      const esDelRol = defaultsDelRol.includes(permiso);
                      return (
                        <label
                          key={permiso}
                          className="flex cursor-pointer items-start justify-between gap-3 rounded-xl px-3 py-2.5 hover:bg-mist-50"
                        >
                          <div>
                            <p className="text-sm font-medium text-abyss-900">
                              {PERMISO_LABELS[permiso]}
                            </p>
                            <ul className="mt-0.5 space-y-0.5 text-xs text-abyss-900/45">
                              {PERMISO_FUNCIONES[permiso].map((f) => (
                                <li key={f}>· {f}</li>
                              ))}
                            </ul>
                            {concedido === esDelRol ? (
                              <p className="mt-1 text-[11px] text-abyss-900/40">
                                {esDelRol ? "Lo tiene por su perfil" : "No lo tiene su perfil"}
                              </p>
                            ) : (
                              <p className="mt-1 text-[11px] font-semibold text-amber-700">
                                {concedido
                                  ? "Agregado solo a esta persona (su perfil no lo trae)"
                                  : "Quitado solo a esta persona (su perfil sí lo trae)"}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 pt-0.5">
                            {pendiente === permiso && (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-abyss-900/30" />
                            )}
                            <Interruptor activo={concedido} disabled={pendiente !== null} onClick={() => toggle(permiso, concedido)} />
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
