import { useEffect, useState } from "react";
import { Loader2, Lock, ShieldCheck } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import {
  FUNCIONES_SOLO_ADMIN,
  PERMISO_FUNCIONES,
  PERMISO_GRUPOS,
  PERMISO_LABELS,
  ROL_LABELS,
  type Permiso,
  type RolUsuario,
} from "@/lib/permisos";
import { Interruptor } from "@/components/Interruptor";

type Matriz = {
  administrador: Permiso[];
  bodeguero: Permiso[];
  vendedor: Permiso[];
  deFabrica: { bodeguero: Permiso[]; vendedor: Permiso[] };
};

const PERFILES_EDITABLES = ["bodeguero", "vendedor"] as const;

// Matriz perfil × función: el administrador decide qué puede hacer cada tipo de
// cuenta. Los cambios aplican a todas las cuentas de ese perfil (los ajustes
// puntuales por persona siguen en Personal → Permisos).
export function PerfilesPermisos() {
  const [matriz, setMatriz] = useState<Matriz | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, setPendiente] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<Matriz>("/usuarios/perfiles/permisos")
      .then(setMatriz)
      .catch((err) => setError(err instanceof ApiError ? err.message : "No se pudieron cargar los perfiles."));
  }, []);

  async function cambiar(rol: (typeof PERFILES_EDITABLES)[number], permiso: Permiso, concedido: boolean) {
    setPendiente(`${rol}:${permiso}`);
    setError(null);
    try {
      setMatriz(await api.patch<Matriz>("/usuarios/perfiles/permisos", { rol, permiso, concedido }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo actualizar el permiso.");
    } finally {
      setPendiente(null);
    }
  }

  const rolesOrden: RolUsuario[] = ["administrador", "bodeguero", "vendedor"];

  return (
    <div className="space-y-5">
      <p className="text-sm text-abyss-900/60">
        Qué puede hacer cada tipo de cuenta. Activá o quitá una función y el cambio aplica a{" "}
        <strong>todas las cuentas de ese perfil</strong> (el sistema lo aplica en segundos; el menú de quien ya tiene la sesión abierta se actualiza al volver a entrar). Si una
        persona necesita algo distinto, ajustala aparte desde su botón de permisos en la lista del equipo.
      </p>

      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>}

      <div className="overflow-hidden rounded-2xl border border-abyss-900/5 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-abyss-900/5 bg-mist-50/60 text-xs font-semibold uppercase tracking-wide text-abyss-900/45">
              <tr>
                <th className="px-5 py-3">Función</th>
                {rolesOrden.map((r) => (
                  <th key={r} className="w-28 px-3 py-3 text-center">
                    {ROL_LABELS[r]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PERMISO_GRUPOS.map((grupo) => (
                <FilasGrupo key={grupo.titulo} titulo={grupo.titulo}>
                  {grupo.permisos.map((permiso) => (
                    <tr key={permiso} className="border-t border-abyss-900/5 align-top">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-abyss-900">{PERMISO_LABELS[permiso]}</p>
                        <ul className="mt-1 space-y-0.5 text-xs text-abyss-900/50">
                          {PERMISO_FUNCIONES[permiso].map((f) => (
                            <li key={f}>· {f}</li>
                          ))}
                        </ul>
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="flex justify-center">
                          <Interruptor activo bloqueado etiqueta={`Administrador: ${PERMISO_LABELS[permiso]}`} />
                        </div>
                      </td>
                      {PERFILES_EDITABLES.map((rol) => {
                        const activo = matriz?.[rol].includes(permiso) ?? false;
                        const deFabrica = matriz?.deFabrica[rol].includes(permiso) ?? false;
                        return (
                          <td key={rol} className="px-3 py-3.5">
                            <div className="flex items-center justify-center gap-1.5">
                              {pendiente === `${rol}:${permiso}` && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-abyss-900/30" />
                              )}
                              <Interruptor
                                activo={activo}
                                disabled={!matriz || pendiente !== null}
                                etiqueta={`${ROL_LABELS[rol]}: ${PERMISO_LABELS[permiso]}`}
                                onClick={() => cambiar(rol, permiso, !activo)}
                              />
                            </div>
                            {matriz && activo !== deFabrica && (
                              <p className="mt-1 text-center text-[10px] font-medium text-amber-700">
                                {activo ? "agregado" : "quitado"}
                              </p>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </FilasGrupo>
              ))}
            </tbody>
          </table>
        </div>
        {!matriz && !error && <p className="px-5 py-8 text-center text-sm text-abyss-900/40">Cargando…</p>}
      </div>

      <div className="rounded-2xl border border-abyss-900/5 bg-white p-5 shadow-sm">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-abyss-900">
          <Lock className="h-4 w-4 text-abyss-900/40" />
          Solo para el Administrador (no se delega)
        </h3>
        <ul className="mt-2 grid gap-x-6 gap-y-1 text-sm text-abyss-900/60 sm:grid-cols-2">
          {FUNCIONES_SOLO_ADMIN.map((f) => (
            <li key={f} className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ocean-700" />
              {f}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function FilasGrupo({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <>
      <tr className="bg-mist-50/60">
        <td colSpan={4} className="px-5 py-2 text-xs font-bold uppercase tracking-wide text-abyss-900/40">
          {titulo}
        </td>
      </tr>
      {children}
    </>
  );
}
