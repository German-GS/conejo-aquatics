import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { LogOut, Loader2, Lock } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { ROL_LABELS, type RolUsuario } from "@/lib/permisos";
import { haceCuanto, type UsuarioSistema } from "@/lib/sistema";
import { ConfirmDialog } from "@/components/ConfirmDialog";

export function UsuariosSistema() {
  const { session } = useAuth();
  const [usuarios, setUsuarios] = useState<UsuarioSistema[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [objetivo, setObjetivo] = useState<UsuarioSistema | null>(null);
  const [cerrando, setCerrando] = useState(false);
  const [errorCerrar, setErrorCerrar] = useState<string | null>(null);

  async function cargar() {
    try {
      setUsuarios(await api.get<UsuarioSistema[]>("/sistema/usuarios"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cargar los usuarios.");
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  async function confirmar() {
    if (!objetivo) return;
    setCerrando(true);
    setErrorCerrar(null);
    try {
      await api.post(`/sistema/usuarios/${objetivo.id}/cerrar-sesiones`, {});
      setObjetivo(null);
      cargar();
    } catch (err) {
      setErrorCerrar(err instanceof ApiError ? err.message : "No se pudieron cerrar las sesiones.");
    } finally {
      setCerrando(false);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-abyss-900/55">
        Quién entra y cuándo. <strong>Cerrar sesiones</strong> saca a la persona de inmediato de
        todos sus dispositivos (tendrá que iniciar sesión de nuevo). Para restablecer una contraseña
        o cambiar un rol, usá{" "}
        <Link to="/personal" className="font-semibold text-ocean-700 hover:underline">
          Personal
        </Link>
        ; restablecer una contraseña también cierra sus sesiones.
      </p>
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>}
      <div className="overflow-hidden rounded-2xl border border-abyss-900/5 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-abyss-900/5 bg-mist-50/60 text-xs font-semibold uppercase tracking-wide text-abyss-900/45">
              <tr>
                <th className="px-5 py-3">Persona</th>
                <th className="px-5 py-3">Rol</th>
                <th className="px-5 py-3">Estado</th>
                <th className="px-5 py-3">Último acceso</th>
                <th className="px-5 py-3">Fallos 24 h</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-abyss-900/5">
              {usuarios?.map((u) => (
                <tr key={u.id} className="hover:bg-mist-50/60">
                  <td className="px-5 py-3.5">
                    <p className="flex items-center gap-1.5 font-medium text-abyss-900">
                      {u.nombre}
                      {u.protegido && <Lock className="h-3.5 w-3.5 text-ocean-700" aria-label="Cuenta del sistema" />}
                    </p>
                    <p className="text-xs text-abyss-900/45">{u.email}</p>
                  </td>
                  <td className="px-5 py-3.5 text-abyss-900/65">{ROL_LABELS[u.rol as RolUsuario] ?? u.rol}</td>
                  <td className="px-5 py-3.5">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        u.activo ? "bg-seafoam-50 text-seafoam-600" : "bg-mist-100 text-abyss-900/40"
                      }`}
                    >
                      {u.activo ? "Activo" : "Inactivo"}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-abyss-900/65" title={u.ultimoAcceso ?? ""}>
                    {haceCuanto(u.ultimoAcceso)}
                  </td>
                  <td className="px-5 py-3.5">
                    {u.fallidos24h > 0 ? (
                      <span className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-600">
                        {u.fallidos24h}
                      </span>
                    ) : (
                      <span className="text-abyss-900/35">0</span>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      onClick={() => setObjetivo(u)}
                      disabled={u.protegido || u.id === session?.id}
                      title={
                        u.protegido || u.id === session?.id
                          ? "No aplica a la cuenta del sistema"
                          : "Cerrar todas sus sesiones"
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-abyss-900/10 px-3 py-1.5 text-xs font-semibold text-abyss-900/65 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-abyss-900/65"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Cerrar sesiones
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!usuarios && (
          <p className="flex items-center justify-center gap-2 py-10 text-sm text-abyss-900/40">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
          </p>
        )}
      </div>

      {objetivo && (
        <ConfirmDialog
          title={`¿Cerrar las sesiones de ${objetivo.nombre}?`}
          message="Dejará de poder usar el sistema en todos sus dispositivos hasta que vuelva a iniciar sesión. No pierde datos ni permisos."
          confirmLabel="Cerrar sesiones"
          loading={cerrando}
          error={errorCerrar}
          onConfirm={confirmar}
          onCancel={() => {
            setObjetivo(null);
            setErrorCerrar(null);
          }}
        />
      )}
    </div>
  );
}
