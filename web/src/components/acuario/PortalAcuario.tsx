"use client";

import Image from "next/image";
import logo from "../../../public/logo.png";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  confirmarRecepcion,
  ErrorAcuario,
  fechaTexto,
  pedirReposicion,
  portalAcuario,
  type EtapaSolicitudPublica,
  type PortalAcuario as Portal,
  type SolicitudPublica,
} from "@/lib/acuario";
import { FirmaCanvas } from "./FirmaCanvas";

const campo =
  "w-full rounded-xl border border-abyss-900/10 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-turquoise-500 focus:ring-2 focus:ring-turquoise-500/20";

const ETAPA_TEXTO: Record<EtapaSolicitudPublica, { texto: string; clase: string }> = {
  recibido: { texto: "Recibido por Conejo: lo estamos preparando", clase: "bg-amber-50 text-amber-800" },
  preparacion: { texto: "En preparación", clase: "bg-amber-50 text-amber-800" },
  listo_envio: { texto: "Listo para enviar", clase: "bg-turquoise-500/15 text-ocean-800" },
  en_camino: { texto: "En camino", clase: "bg-turquoise-500/15 text-ocean-800" },
  enviado: { texto: "Enviado: confirmá lo que te llegó", clase: "bg-turquoise-500/15 text-ocean-800" },
  confirmado: { texto: "Recibido y firmado", clase: "bg-emerald-50 text-emerald-800" },
  cancelado: { texto: "Cancelado", clase: "bg-abyss-900/5 text-abyss-900/60" },
};

export function PortalAcuario({ token }: { token: string }) {
  const [portal, setPortal] = useState<Portal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cantidades, setCantidades] = useState<Record<string, number>>({});
  const [nota, setNota] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [errorPedido, setErrorPedido] = useState<string | null>(null);
  const [pedidoEnviado, setPedidoEnviado] = useState(false);

  async function cargar() {
    try {
      setPortal(await portalAcuario(token));
      setError(null);
    } catch (e) {
      setError(e instanceof ErrorAcuario ? e.message : "No pudimos cargar tu portal. Intentá de nuevo.");
    }
  }

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const lineas = Object.entries(cantidades).filter(([, c]) => c > 0).map(([itemId, cantidad]) => ({ itemId, cantidad }));

  async function pedir(e: FormEvent) {
    e.preventDefault();
    setErrorPedido(null);
    setPedidoEnviado(false);
    setEnviando(true);
    try {
      await pedirReposicion(token, { lineas, nota: nota.trim() || undefined });
      setCantidades({});
      setNota("");
      setPedidoEnviado(true);
      await cargar();
    } catch (err) {
      setErrorPedido(err instanceof ErrorAcuario ? err.message : "No se pudo enviar el pedido. Intentá de nuevo.");
    } finally {
      setEnviando(false);
    }
  }

  if (error) {
    return <Contenedor><p className="rounded-2xl bg-white p-6 text-sm text-red-600 ring-1 ring-abyss-900/5">{error}</p></Contenedor>;
  }
  if (!portal) return <Contenedor><p className="text-sm text-abyss-900/60">Cargando…</p></Contenedor>;

  return (
    <Contenedor>
      <header>
        <Image src={logo} alt="Conejo Aquatics" className="h-14 w-auto" />
        <h1 className="mt-1 text-2xl font-bold text-abyss-900" style={{ fontFamily: "var(--font-display)" }}>
          {portal.acuario.nombre}
        </h1>
        {portal.acuario.direccion && <p className="text-sm text-abyss-900/60">{portal.acuario.direccion}</p>}
      </header>

      <section className="space-y-4 rounded-2xl bg-white p-6 ring-1 ring-abyss-900/5">
        <div>
          <p className="text-base font-semibold text-abyss-900">Pedir reposición</p>
          <p className="mt-1 text-sm text-abyss-900/65">
            Indicá cuántas unidades querés de cada producto. Conejo las envía y después confirmás lo que te llegó. No se cobra
            al pedir: las ventas se liquidan con Conejo Aquatics.
          </p>
        </div>

        {portal.productos.length === 0 ? (
          <p className="text-sm text-abyss-900/60">Por ahora no hay productos disponibles para pedir.</p>
        ) : (
          <ul className="divide-y divide-abyss-900/5">
            {portal.productos.map((p) => (
              <li key={p.itemId} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-abyss-900">{p.nombre}</p>
                  <p className="text-xs text-abyss-900/55">
                    Disponibles: {p.disponible} · En tu local: {p.enAcuario}
                  </p>
                </div>
                <input
                  type="number"
                  min={0}
                  max={p.disponible}
                  value={cantidades[p.itemId] ?? ""}
                  onChange={(e) => {
                    const valor = Math.min(p.disponible, Math.max(0, Math.floor(Number(e.target.value) || 0)));
                    setCantidades((prev) => ({ ...prev, [p.itemId]: valor }));
                  }}
                  placeholder="0"
                  aria-label={`Cantidad de ${p.nombre}`}
                  className={`${campo} w-24 text-right`}
                />
              </li>
            ))}
          </ul>
        )}

        {portal.productos.length > 0 && (
          <form onSubmit={pedir} className="space-y-3" noValidate>
            <textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={2} placeholder="Nota para Conejo (opcional)" className={campo} />
            {errorPedido && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{errorPedido}</p>}
            {pedidoEnviado && <p className="rounded-lg bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">Pedido enviado. Te avisamos cuando salga.</p>}
            <button
              type="submit"
              disabled={lineas.length === 0 || enviando}
              className="w-full rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {enviando ? "Enviando…" : `Enviar pedido${lineas.length ? ` (${lineas.length} ${lineas.length === 1 ? "producto" : "productos"})` : ""}`}
            </button>
          </form>
        )}
      </section>

      <section className="space-y-4">
        <p className="text-base font-semibold text-abyss-900">Mis pedidos</p>
        {portal.solicitudes.length === 0 && <p className="text-sm text-abyss-900/60">Todavía no has hecho pedidos.</p>}
        {portal.solicitudes.map((s) => (
          <Solicitud key={s.id} confirmar={(d) => confirmarRecepcion(token, s.id, d)} solicitud={s} onCambio={cargar} />
        ))}
      </section>
    </Contenedor>
  );
}

type Confirmar = (datos: { lineas: { itemId: string; recibida: number }[]; nombre: string; cedula: string; firma: string; observacion?: string }) => Promise<unknown>;

export function Solicitud({ confirmar, solicitud: s, onCambio }: { confirmar: Confirmar; solicitud: SolicitudPublica; onCambio: () => void }) {
  const estado = ETAPA_TEXTO[s.etapa];
  return (
    <article className="space-y-4 rounded-2xl bg-white p-6 ring-1 ring-abyss-900/5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-abyss-900/60">Pedido del {fechaTexto(s.creadoEn)}</p>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${estado.clase}`}>{estado.texto}</span>
      </div>

      <table className="w-full text-sm">
        <thead className="text-left text-xs text-abyss-900/55">
          <tr>
            <th className="py-1 font-medium">Producto</th>
            <th className="py-1 text-right font-medium">Pedido</th>
            <th className="py-1 text-right font-medium">Enviado</th>
            <th className="py-1 text-right font-medium">Recibido</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-abyss-900/5">
          {s.lineas.map((l) => (
            <tr key={l.itemId}>
              <td className="py-2 text-abyss-900">{l.nombre}</td>
              <td className="py-2 text-right">{l.pedida}</td>
              <td className="py-2 text-right">{l.enviada ?? "—"}</td>
              <td className="py-2 text-right">{l.recibida ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {s.etapa === "confirmado" && s.firmante && (
        <p className="text-sm text-emerald-800">
          Recibido por {s.firmante.nombre} el {fechaTexto(s.recibidaEn)}.
          {s.observacionRecepcion && <> Observación: {s.observacionRecepcion}</>}
        </p>
      )}

      {s.etapa === "enviado" && <Recepcion confirmar={confirmar} solicitud={s} onEnviado={onCambio} />}
    </article>
  );
}

function Recepcion({ confirmar: enviarRecepcion, solicitud: s, onEnviado }: { confirmar: Confirmar; solicitud: SolicitudPublica; onEnviado: () => void }) {
  const [recibidas, setRecibidas] = useState<Record<string, number>>(() =>
    Object.fromEntries(s.lineas.map((l) => [l.itemId, l.enviada ?? 0])),
  );
  const [nombre, setNombre] = useState("");
  const [cedula, setCedula] = useState("");
  const [observacion, setObservacion] = useState("");
  const [firma, setFirma] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const listo = nombre.trim().length >= 3 && cedula.trim().length >= 6 && firma !== null;

  async function confirmar(e: FormEvent) {
    e.preventDefault();
    if (!firma) return;
    setError(null);
    setEnviando(true);
    try {
      await enviarRecepcion({
        lineas: s.lineas.map((l) => ({ itemId: l.itemId, recibida: recibidas[l.itemId] ?? 0 })),
        nombre,
        cedula,
        firma,
        observacion: observacion.trim() || undefined,
      });
      onEnviado();
    } catch (err) {
      setError(err instanceof ErrorAcuario ? err.message : "No se pudo confirmar. Intentá de nuevo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={confirmar} className="space-y-4 rounded-xl bg-mist-50 p-4" noValidate>
      <p className="text-sm font-semibold text-abyss-900">Confirmá cuánto te llegó</p>
      <div className="space-y-2">
        {s.lineas.map((l) => (
          <div key={l.itemId} className="flex items-center justify-between gap-3 text-sm">
            <span className="text-abyss-900">
              {l.nombre} <span className="text-abyss-900/50">(enviado: {l.enviada ?? 0})</span>
            </span>
            <input
              type="number"
              min={0}
              max={l.enviada ?? 0}
              value={recibidas[l.itemId] ?? 0}
              onChange={(e) => {
                const valor = Math.min(l.enviada ?? 0, Math.max(0, Math.floor(Number(e.target.value) || 0)));
                setRecibidas((prev) => ({ ...prev, [l.itemId]: valor }));
              }}
              aria-label={`Recibido de ${l.nombre}`}
              className={`${campo} w-24 text-right`}
            />
          </div>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Nombre de quien recibe</label>
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} className={campo} />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Cédula</label>
          <input value={cedula} onChange={(e) => setCedula(e.target.value)} className={campo} inputMode="numeric" />
        </div>
      </div>
      <FirmaCanvas onChange={setFirma} />
      <textarea value={observacion} onChange={(e) => setObservacion(e.target.value)} rows={2} placeholder="Observación si algo no llegó completo (opcional)" className={campo} />
      {error && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</p>}
      <button
        type="submit"
        disabled={!listo || enviando}
        className="w-full rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 py-3 text-sm font-semibold text-white disabled:opacity-50"
      >
        {enviando ? "Confirmando…" : "Confirmar recepción"}
      </button>
    </form>
  );
}

export function Contenedor({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-screen bg-mist-50/60 py-10">
      <div className="mx-auto max-w-3xl space-y-6 px-5">{children}</div>
    </main>
  );
}
