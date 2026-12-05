"use client";

import Image from "next/image";
import { useEffect, useState, type FormEvent } from "react";
import logo from "../../../public/logo.png";
import { confirmarEnvio, envioPublico, ErrorAcuario, fechaTexto, urlPdfEnvio, type EnvioPublico } from "@/lib/acuario";
import { formatColones } from "@/lib/format";
import { FirmaCanvas } from "./FirmaCanvas";
import { Contenedor } from "./PortalAcuario";

const campo =
  "w-full rounded-xl border border-abyss-900/10 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-turquoise-500 focus:ring-2 focus:ring-turquoise-500/20";

// Comprobante de envío de productos: el cliente revisa lo que le enviamos (con los montos y la condición de
// pago), confirma lo que recibió y firma. Sin sesión: el token es la llave.
export function EnvioProducto({ token }: { token: string }) {
  const [envio, setEnvio] = useState<EnvioPublico | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recibidas, setRecibidas] = useState<Record<string, number>>({});
  const [nombre, setNombre] = useState("");
  const [cedula, setCedula] = useState("");
  const [observacion, setObservacion] = useState("");
  const [firma, setFirma] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);

  async function cargar() {
    try {
      const e = await envioPublico(token);
      setEnvio(e);
      setRecibidas(Object.fromEntries(e.documento.lineas.filter((l) => !l.esAjuste).map((l) => [l.lineaId, l.cantidad])));
      setError(null);
    } catch (err) {
      setError(err instanceof ErrorAcuario ? err.message : "No pudimos cargar el comprobante. Intentá de nuevo.");
    }
  }

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  if (error) {
    return <Contenedor><p className="rounded-2xl bg-white p-6 text-sm text-red-600 ring-1 ring-abyss-900/5">{error}</p></Contenedor>;
  }
  if (!envio) return <Contenedor><p className="text-sm text-abyss-900/60">Cargando…</p></Contenedor>;

  const d = envio.documento;
  const lineas = d.lineas.filter((l) => !l.esAjuste);
  const listo = nombre.trim().length >= 3 && cedula.trim().length >= 6 && firma !== null;
  const recibidasFinal = new Map((envio.recibidas ?? []).map((r) => [r.lineaId, r.recibida]));
  const credito = d.condicionPago === "credito";

  async function confirmar(e: FormEvent) {
    e.preventDefault();
    if (!firma) return;
    setErrorEnvio(null);
    setEnviando(true);
    try {
      await confirmarEnvio(token, {
        lineas: lineas.map((l) => ({ lineaId: l.lineaId, recibida: recibidas[l.lineaId] ?? 0 })),
        nombre,
        cedula,
        firma,
        observacion: observacion.trim() || undefined,
      });
      await cargar();
    } catch (err) {
      setErrorEnvio(err instanceof ErrorAcuario ? err.message : "No se pudo confirmar. Intentá de nuevo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Contenedor>
      <header>
        <Image src={logo} alt="Conejo Aquatics" className="h-14 w-auto" />
        <h1 className="mt-1 text-2xl font-bold text-abyss-900" style={{ fontFamily: "var(--font-display)" }}>
          Comprobante de envío de productos
        </h1>
        <p className="text-sm text-abyss-900/60">
          Factura N.° {d.numeroFactura} · {fechaTexto(d.fechaEmision)} · {d.cliente.nombre}
        </p>
      </header>

      <section className="space-y-4 rounded-2xl bg-white p-6 ring-1 ring-abyss-900/5">
        <p className={`rounded-xl px-4 py-3 text-sm font-medium ${credito ? "bg-amber-50 text-amber-800" : "bg-turquoise-500/10 text-ocean-800"}`}>
          {credito
            ? `Venta a crédito${d.diasCredito ? `, plazo de ${d.diasCredito} días` : ""}${d.fechaVencimiento ? ` · vence el ${fechaTexto(d.fechaVencimiento)}` : ""}`
            : "Venta de contado"}
        </p>

        <table className="w-full text-sm">
          <thead className="text-left text-xs text-abyss-900/55">
            <tr>
              <th className="py-1 font-medium">Producto</th>
              <th className="py-1 text-right font-medium">Cant.</th>
              <th className="py-1 text-right font-medium">Precio</th>
              <th className="py-1 text-right font-medium">Subtotal</th>
              {envio.estado === "recibido" && <th className="py-1 text-right font-medium">Recibido</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-abyss-900/5">
            {d.lineas.map((l) => (
              <tr key={l.lineaId}>
                <td className="py-2 text-abyss-900">
                  {l.descripcion}
                  {Number(l.descuento) > 0 && <span className="block text-xs text-amber-700">Descuento: -{formatColones(Number(l.descuento))}</span>}
                </td>
                <td className="py-2 text-right">{l.esAjuste ? "" : l.cantidad}</td>
                <td className="py-2 text-right">{l.esBonificacion ? "Gratis" : formatColones(Number(l.precioUnitario))}</td>
                <td className="py-2 text-right">{formatColones(Number(l.subtotal))}</td>
                {envio.estado === "recibido" && <td className="py-2 text-right">{l.esAjuste ? "" : (recibidasFinal.get(l.lineaId) ?? 0)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="text-right">
          {Number(d.descuento) > 0 && <p className="text-sm text-amber-700">Descuento: -{formatColones(Number(d.descuento))}</p>}
          <p className="text-lg font-bold text-ocean-700">Total: {formatColones(Number(d.total))}</p>
        </div>
        <a href={urlPdfEnvio(token)} target="_blank" rel="noopener noreferrer" className="inline-block text-sm font-semibold text-ocean-700 hover:underline">
          Ver el comprobante en PDF
        </a>
      </section>

      {envio.estado === "recibido" ? (
        <p className="rounded-2xl bg-emerald-50 px-5 py-4 text-sm text-emerald-800">
          Recibido y firmado por {envio.firmante?.nombre} el {fechaTexto(envio.recibidoEn)}. Código de verificación:{" "}
          <span className="font-mono font-semibold">{envio.codigo}</span>.
          {envio.observacion && <> Observación: {envio.observacion}</>}
        </p>
      ) : (
        <form onSubmit={confirmar} className="space-y-4 rounded-2xl bg-white p-6 ring-1 ring-abyss-900/5" noValidate>
          <div>
            <p className="text-base font-semibold text-abyss-900">Confirmá cuánto te llegó</p>
            <p className="mt-1 text-sm text-abyss-900/65">Si algo no llegó completo, cambiá la cantidad y contanos en la observación.</p>
          </div>
          <div className="space-y-2">
            {lineas.map((l) => (
              <div key={l.lineaId} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-abyss-900">
                  {l.descripcion} <span className="text-abyss-900/50">(enviado: {l.cantidad})</span>
                </span>
                <input
                  type="number"
                  min={0}
                  max={l.cantidad}
                  value={recibidas[l.lineaId] ?? 0}
                  onChange={(e) => {
                    const v = Math.min(l.cantidad, Math.max(0, Math.floor(Number(e.target.value) || 0)));
                    setRecibidas((prev) => ({ ...prev, [l.lineaId]: v }));
                  }}
                  aria-label={`Recibido de ${l.descripcion}`}
                  className={`${campo} w-24 text-right`}
                />
              </div>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Nombre de quien recibe</label>
              <input value={nombre} onChange={(e) => setNombre(e.target.value)} className={campo} autoComplete="name" />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Cédula</label>
              <input value={cedula} onChange={(e) => setCedula(e.target.value)} className={campo} inputMode="numeric" />
            </div>
          </div>
          <FirmaCanvas onChange={setFirma} />
          <textarea value={observacion} onChange={(e) => setObservacion(e.target.value)} rows={2} placeholder="Observación si algo no llegó completo (opcional)" className={campo} />
          {errorEnvio && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{errorEnvio}</p>}
          <button
            type="submit"
            disabled={!listo || enviando}
            className="w-full rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 py-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            {enviando ? "Confirmando…" : "Confirmar recepción y firmar"}
          </button>
        </form>
      )}
    </Contenedor>
  );
}
