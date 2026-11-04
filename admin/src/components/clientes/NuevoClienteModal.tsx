import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { TIPO_CLIENTE_LABELS, type Cliente, type TipoCliente } from "@/lib/clientes";
import { Modal } from "@/components/Modal";
import { inputClase } from "@/lib/estilos";

const TIPOS: TipoCliente[] = ["detalle", "mayorista"];
export function NuevoClienteModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (cliente: Cliente) => void;
}) {
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [ubicacion, setUbicacion] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [tipoCliente, setTipoCliente] = useState<TipoCliente>("detalle");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!nombre.trim()) {
      setError("Escribí el nombre del cliente.");
      return;
    }
    if (password && !email.trim()) {
      setError("Para dar una contraseña hace falta el correo del cliente.");
      return;
    }
    setLoading(true);
    try {
      const creado = await api.post<Cliente>("/clientes", {
        nombre: nombre.trim(),
        tipoCliente,
        ...(telefono.trim() && { telefono: telefono.trim() }),
        ...(ubicacion.trim() && { ubicacion: ubicacion.trim() }),
        ...(email.trim() && { email: email.trim() }),
        ...(password && { password }),
      });
      onCreated(creado);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo crear el cliente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal titulo="Nuevo cliente" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
            Nombre
          </label>
          <input
            autoFocus
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            className={inputClase}
            placeholder="Nombre de la persona o del negocio"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Teléfono</label>
            <input
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              maxLength={30}
              className={inputClase}
              placeholder="8888-0000"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Ubicación</label>
            <input
              value={ubicacion}
              onChange={(e) => setUbicacion(e.target.value)}
              maxLength={200}
              className={inputClase}
              placeholder="Cantón, provincia…"
            />
          </div>
        </div>

        <div className="rounded-xl border border-abyss-900/5 bg-mist-50/60 p-4">
          <p className="mb-3 text-xs text-abyss-900/50">
            <strong>Cuenta en la tienda en línea (opcional).</strong> Para facturar no hace falta:
            dejá el correo y la contraseña vacíos y queda como un cliente solo de facturación.
          </p>
          <div className="space-y-3">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={`${inputClase} bg-white`}
              placeholder="Correo (cliente@correo.com)"
            />
            <div>
              <input
                type="password"
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`${inputClase} bg-white`}
                placeholder="Contraseña temporal (mínimo 8 caracteres)"
              />
              {password && (
                <p className="mt-1.5 text-xs text-abyss-900/40">
                  Compartísela vos — el cliente puede cambiarla después iniciando sesión en la tienda.
                </p>
              )}
            </div>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">
            Tipo de cliente
          </label>
          <div className="grid grid-cols-2 gap-2">
            {TIPOS.map((t) => (
              <button
                type="button"
                key={t}
                onClick={() => setTipoCliente(t)}
                className={`rounded-xl border px-2 py-2.5 text-xs font-semibold transition-colors ${
                  tipoCliente === t
                    ? "border-turquoise-500 bg-turquoise-50 text-ocean-700"
                    : "border-abyss-900/10 bg-mist-50 text-abyss-900/60 hover:bg-mist-100"
                }`}
              >
                {TIPO_CLIENTE_LABELS[t]}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">
            {error}
          </p>
        )}

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-abyss-900/10 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={loading}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 py-2.5 text-sm font-semibold text-white disabled:opacity-70"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Crear cliente
          </button>
        </div>
      </form>
    </Modal>
  );
}
