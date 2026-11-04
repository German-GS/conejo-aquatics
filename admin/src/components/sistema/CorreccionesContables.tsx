import { useCallback, useEffect, useState } from "react";
import { ChevronDown, Loader2, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { formatColones } from "@/lib/format";
import type { CuentaContable } from "@/lib/contabilidad";
import { CUENTAS_DE_CONTROL, type AsientoSistema, type Conciliacion } from "@/lib/sistema";

const inputClase =
  "w-full rounded-xl border border-abyss-900/10 bg-mist-50 px-3 py-2 text-sm outline-none focus:border-turquoise-500 focus:bg-white focus:ring-2 focus:ring-turquoise-500/20";

type LineaForm = { codigo: string; debe: string; haber: string };

function ModalAjuste({ cuentas, onClose, onSaved }: { cuentas: CuentaContable[]; onClose: () => void; onSaved: () => void }) {
  const [motivo, setMotivo] = useState("");
  const [lineas, setLineas] = useState<LineaForm[]>([
    { codigo: "", debe: "", haber: "" },
    { codigo: "", debe: "", haber: "" },
  ]);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const elegibles = cuentas.filter((c) => c.activa && !CUENTAS_DE_CONTROL.includes(c.codigo));
  const totalDebe = lineas.reduce((s, l) => s + (Number(l.debe) || 0), 0);
  const totalHaber = lineas.reduce((s, l) => s + (Number(l.haber) || 0), 0);
  const cuadra = totalDebe > 0 && Math.abs(totalDebe - totalHaber) < 0.005;
  const completas = lineas.every((l) => l.codigo && (Number(l.debe) > 0) !== (Number(l.haber) > 0));
  const puede = motivo.trim().length >= 10 && cuadra && completas;

  const cambiar = (i: number, c: Partial<LineaForm>) =>
    setLineas((prev) => prev.map((l, j) => (j === i ? { ...l, ...c } : l)));

  async function guardar() {
    setError(null);
    setGuardando(true);
    try {
      await api.post("/sistema/asientos/manual", {
        motivo: motivo.trim(),
        lineas: lineas.map((l) => ({
          codigoCuenta: l.codigo,
          ...(Number(l.debe) > 0 ? { debe: Number(l.debe) } : { haber: Number(l.haber) }),
        })),
      });
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo registrar el asiento.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-abyss-950/40 px-4">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-abyss-900/5 px-6 py-5">
          <h2 className="font-display text-lg font-bold text-abyss-900">Asiento de ajuste</h2>
          <button onClick={onClose} className="rounded-full p-1.5 text-abyss-900/40 hover:bg-mist-100">
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <p className="rounded-lg bg-mist-50 px-3.5 py-2.5 text-xs text-abyss-900/60">
            Lo ya asentado no se edita ni se borra: se corrige con un asiento nuevo que lo explica.
            Las cuentas de control (cuentas por cobrar e inventarios) no admiten asientos manuales:
            se corrigen desde las facturas, los pagos y los movimientos de inventario.
          </p>
          {error && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Motivo (obligatorio)</label>
            <input
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              maxLength={180}
              placeholder="Ej. Pago del alquiler de octubre"
              className={inputClase}
            />
          </div>
          <div className="space-y-2">
            <div className="grid grid-cols-[1fr_7rem_7rem_2rem] gap-2 px-1 text-xs font-semibold uppercase tracking-wide text-abyss-900/45">
              <span>Cuenta</span>
              <span className="text-right">Debe</span>
              <span className="text-right">Haber</span>
              <span />
            </div>
            {lineas.map((l, i) => (
              <div key={i} className="grid grid-cols-[1fr_7rem_7rem_2rem] items-center gap-2">
                <div className="relative min-w-0">
                  <select
                    value={l.codigo}
                    onChange={(e) => cambiar(i, { codigo: e.target.value })}
                    className={`${inputClase} appearance-none pr-8`}
                  >
                    <option value="">Elegí una cuenta…</option>
                    {elegibles.map((c) => (
                      <option key={c.id} value={c.codigo}>
                        {c.codigo} — {c.nombre}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-abyss-900/35" />
                </div>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={l.debe}
                  onChange={(e) => cambiar(i, { debe: e.target.value, haber: e.target.value ? "" : l.haber })}
                  className={`${inputClase} text-right`}
                />
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={l.haber}
                  onChange={(e) => cambiar(i, { haber: e.target.value, debe: e.target.value ? "" : l.debe })}
                  className={`${inputClase} text-right`}
                />
                <button
                  type="button"
                  disabled={lineas.length <= 2}
                  onClick={() => setLineas((prev) => prev.filter((_, j) => j !== i))}
                  className="rounded-lg p-1.5 text-abyss-900/30 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
            <button
              type="button"
              disabled={lineas.length >= 10}
              onClick={() => setLineas((prev) => [...prev, { codigo: "", debe: "", haber: "" }])}
              className="flex items-center gap-1.5 text-xs font-semibold text-ocean-700 hover:underline disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" /> Agregar línea
            </button>
          </div>
          <div
            className={`flex items-center justify-between rounded-xl px-4 py-3 text-sm ${
              cuadra ? "bg-seafoam-50 text-seafoam-600" : "bg-amber-50 text-amber-700"
            }`}
          >
            <span className="font-semibold">{cuadra ? "✓ El asiento cuadra" : "El debe y el haber tienen que ser iguales"}</span>
            <span className="font-mono text-xs">
              Debe {formatColones(totalDebe)} · Haber {formatColones(totalHaber)}
            </span>
          </div>
        </div>
        <div className="flex items-center justify-end gap-3 border-t border-abyss-900/5 px-6 py-4">
          <button
            onClick={onClose}
            className="rounded-xl border border-abyss-900/10 px-4 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100"
          >
            Cancelar
          </button>
          <button
            onClick={guardar}
            disabled={!puede || guardando}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-turquoise-500/20 disabled:opacity-50"
          >
            {guardando && <Loader2 className="h-4 w-4 animate-spin" />}
            Registrar asiento
          </button>
        </div>
      </div>
    </div>
  );
}

function ModalReversa({ asiento, onClose, onSaved }: { asiento: AsientoSistema; onClose: () => void; onSaved: () => void }) {
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  async function guardar() {
    setError(null);
    setGuardando(true);
    try {
      await api.post(`/sistema/asientos/${asiento.id}/reversar`, { motivo: motivo.trim() });
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo reversar.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-abyss-950/40 px-4">
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
        <h2 className="font-display text-lg font-bold text-abyss-900">Reversar asiento</h2>
        <p className="mt-2 rounded-lg bg-mist-50 px-3.5 py-2.5 text-xs text-abyss-900/65">{asiento.descripcion}</p>
        <p className="mt-2 text-xs text-abyss-900/50">
          Se registra un asiento contrario (debe y haber invertidos). El original queda como está y
          se marca como reversado; ambos quedan en el libro y en la bitácora.
        </p>
        {error && <p className="mt-3 rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>}
        <label className="mb-1.5 mt-4 block text-sm font-medium text-abyss-900/80">Motivo (obligatorio)</label>
        <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={180} className={inputClase} />
        <div className="mt-5 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="rounded-xl border border-abyss-900/10 px-4 py-2.5 text-sm font-semibold text-abyss-900/70 hover:bg-mist-100"
          >
            Cancelar
          </button>
          <button
            onClick={guardar}
            disabled={motivo.trim().length < 10 || guardando}
            className="flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {guardando && <Loader2 className="h-4 w-4 animate-spin" />}
            Reversar
          </button>
        </div>
      </div>
    </div>
  );
}

export function CorreccionesContables() {
  const [concil, setConcil] = useState<Conciliacion[] | null>(null);
  const [asientos, setAsientos] = useState<AsientoSistema[] | null>(null);
  const [cuentas, setCuentas] = useState<CuentaContable[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ajusteAbierto, setAjusteAbierto] = useState(false);
  const [reversando, setReversando] = useState<AsientoSistema | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [c, a, cu] = await Promise.all([
        api.get<Conciliacion[]>("/sistema/conciliaciones"),
        api.get<AsientoSistema[]>("/sistema/asientos"),
        api.get<CuentaContable[]>("/contabilidad/cuentas"),
      ]);
      setConcil(c);
      setAsientos(a);
      setCuentas(cu);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cargar la contabilidad.");
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  return (
    <div className="space-y-6">
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>}

      <div className="overflow-hidden rounded-2xl border border-abyss-900/5 bg-white shadow-sm">
        <div className="border-b border-abyss-900/5 bg-mist-50/60 px-5 py-3">
          <h2 className="font-display text-sm font-bold text-abyss-900">Conciliaciones: auxiliares vs. libro mayor</h2>
          <p className="text-xs text-abyss-900/45">Cada saldo del mayor se contrasta con los documentos que lo originan.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-abyss-900/5 text-xs font-semibold uppercase tracking-wide text-abyss-900/45">
              <tr>
                <th className="px-5 py-3">Concepto</th>
                <th className="px-5 py-3 text-right">Auxiliar</th>
                <th className="px-5 py-3 text-right">Mayor</th>
                <th className="px-5 py-3 text-right">Diferencia</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-abyss-900/5">
              {concil?.map((c) => (
                <tr key={c.concepto}>
                  <td className="px-5 py-3">
                    <p className="font-medium text-abyss-900">{c.concepto}</p>
                    <p className="text-xs text-abyss-900/45">{c.auxiliar}</p>
                    {!c.cuadra && c.nota && <p className="mt-0.5 text-xs text-amber-700">{c.nota}</p>}
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-abyss-900/70">{formatColones(c.valorAuxiliar)}</td>
                  <td className="px-5 py-3 text-right font-mono text-abyss-900/70">{formatColones(c.valorMayor)}</td>
                  <td className="px-5 py-3 text-right font-mono font-semibold text-abyss-900">{formatColones(c.diferencia)}</td>
                  <td className="px-5 py-3 text-right">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        c.cuadra
                          ? "bg-seafoam-50 text-seafoam-600"
                          : c.informativo
                            ? "bg-amber-50 text-amber-600"
                            : "bg-red-50 text-red-600"
                      }`}
                    >
                      {c.cuadra ? "Cuadra" : c.informativo ? "Revisar" : "No cuadra"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!concil && <p className="px-5 py-8 text-center text-sm text-abyss-900/40">Cargando…</p>}
      </div>

      <div className="overflow-hidden rounded-2xl border border-abyss-900/5 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-abyss-900/5 bg-mist-50/60 px-5 py-3">
          <div>
            <h2 className="font-display text-sm font-bold text-abyss-900">Libro diario: correcciones</h2>
            <p className="text-xs text-abyss-900/45">
              Los asientos nunca se editan ni se borran: se corrigen con un ajuste o una reversa.
            </p>
          </div>
          <button
            onClick={() => setAjusteAbierto(true)}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-turquoise-500/20"
          >
            <Plus className="h-4 w-4" />
            Nuevo asiento de ajuste
          </button>
        </div>
        <div className="divide-y divide-abyss-900/5">
          {asientos?.map((a) => (
            <div key={a.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-abyss-900">{a.descripcion}</p>
                <p className="mt-0.5 text-xs text-abyss-900/45">
                  {new Date(a.fecha).toLocaleDateString("es-CR", { day: "numeric", month: "short", year: "numeric" })}
                  {a.origenTipo ? ` · origen: ${a.origenTipo}` : ""}
                </p>
                <div className="mt-1.5 space-y-0.5">
                  {a.lineas.map((l) => (
                    <p key={l.id} className="flex justify-between gap-3 text-xs text-abyss-900/60">
                      <span>
                        {l.cuenta.codigo} — {l.cuenta.nombre}
                      </span>
                      <span className="font-mono">
                        {Number(l.debe) > 0 ? `Debe ${formatColones(Number(l.debe))}` : `Haber ${formatColones(Number(l.haber))}`}
                      </span>
                    </p>
                  ))}
                </div>
              </div>
              <div className="shrink-0 text-right">
                {a.reversado ? (
                  <span className="rounded-full bg-mist-100 px-2.5 py-1 text-xs font-semibold text-abyss-900/45">Reversado</span>
                ) : a.reversible ? (
                  <button
                    onClick={() => setReversando(a)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-abyss-900/10 px-3 py-1.5 text-xs font-semibold text-abyss-900/65 hover:bg-red-50 hover:text-red-600"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reversar
                  </button>
                ) : (
                  <span className="block max-w-[15rem] text-[11px] leading-snug text-abyss-900/35" title={a.razonNoReversible ?? ""}>
                    {a.razonNoReversible}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
        {!asientos && <p className="px-5 py-8 text-center text-sm text-abyss-900/40">Cargando…</p>}
        {asientos?.length === 0 && (
          <p className="px-5 py-10 text-center text-sm text-abyss-900/45">Todavía no hay asientos.</p>
        )}
      </div>

      {ajusteAbierto && (
        <ModalAjuste
          cuentas={cuentas}
          onClose={() => setAjusteAbierto(false)}
          onSaved={() => {
            setAjusteAbierto(false);
            cargar();
          }}
        />
      )}
      {reversando && (
        <ModalReversa
          asiento={reversando}
          onClose={() => setReversando(null)}
          onSaved={() => {
            setReversando(null);
            cargar();
          }}
        />
      )}
    </div>
  );
}
