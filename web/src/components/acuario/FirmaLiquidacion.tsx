"use client";

import Image from "next/image";
import logo from "../../../public/logo.png";
import { useEffect, useState, type FormEvent } from "react";
import { formatColones } from "@/lib/format";
import {
  ErrorAcuario,
  fechaTexto,
  firmarLiquidacion,
  liquidacionAcuario,
  urlPdfLiquidacion,
  type LiquidacionPublica,
} from "@/lib/acuario";
import { FirmaCanvas } from "./FirmaCanvas";

const campo =
  "w-full rounded-xl border border-abyss-900/10 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-turquoise-500 focus:ring-2 focus:ring-turquoise-500/20";

export function FirmaLiquidacion({ token }: { token: string }) {
  const [datos, setDatos] = useState<LiquidacionPublica | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nombre, setNombre] = useState("");
  const [cedula, setCedula] = useState("");
  const [observacion, setObservacion] = useState("");
  const [firma, setFirma] = useState<string | null>(null);
  const [confirma, setConfirma] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);

  async function cargar() {
    try {
      setDatos(await liquidacionAcuario(token));
      setError(null);
    } catch (e) {
      setError(e instanceof ErrorAcuario ? e.message : "No pudimos cargar el documento. Intentá de nuevo.");
    }
  }

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function firmar(e: FormEvent) {
    e.preventDefault();
    if (!firma) return;
    setErrorEnvio(null);
    setEnviando(true);
    try {
      await firmarLiquidacion(token, { nombre, cedula, firma, observacion: observacion || undefined });
      await cargar();
    } catch (err) {
      setErrorEnvio(err instanceof ErrorAcuario ? err.message : "No se pudo firmar. Intentá de nuevo.");
    } finally {
      setEnviando(false);
    }
  }

  const listo = nombre.trim().length >= 3 && cedula.trim().length >= 6 && firma !== null && confirma;

  return (
    <main className="min-h-screen bg-mist-50/60 py-10">
      <div className="mx-auto max-w-3xl space-y-6 px-5">
        <header>
          <Image src={logo} alt="Conejo Aquatics" className="h-14 w-auto" />
          <h1 className="mt-1 text-2xl font-bold text-abyss-900" style={{ fontFamily: "var(--font-display)" }}>
            Liquidación de consignación
          </h1>
        </header>

        {error && <p className="rounded-2xl bg-white p-6 text-sm text-red-600 ring-1 ring-abyss-900/5">{error}</p>}

        {datos && (
          <>
            <section className="rounded-2xl bg-white p-6 ring-1 ring-abyss-900/5">
              <p className="text-lg font-semibold text-abyss-900">{datos.ubicacion.nombre}</p>
              <p className="text-sm text-abyss-900/60">
                {datos.desde ? `Del ${fechaTexto(datos.desde)} al ${fechaTexto(datos.hasta)}` : `Hasta el ${fechaTexto(datos.hasta)}`}
              </p>
              <p className="mt-4 text-base font-semibold text-abyss-900">
                {datos.saldoCierre.neto > 0
                  ? `El acuario nos debe ${formatColones(datos.saldoCierre.neto)}`
                  : datos.saldoCierre.neto < 0
                    ? `Le debemos ${formatColones(-datos.saldoCierre.neto)}`
                    : "Estamos al día"}
              </p>
              <Estado datos={datos} />
            </section>

            <section className="rounded-2xl bg-white p-4 ring-1 ring-abyss-900/5">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-semibold text-abyss-900">Documento</p>
                <a href={urlPdfLiquidacion(token)} target="_blank" rel="noreferrer" className="text-xs font-semibold text-ocean-700 hover:underline">
                  Abrir PDF en otra pestaña
                </a>
              </div>
              <iframe src={urlPdfLiquidacion(token)} title="Liquidación en PDF" className="h-[70vh] w-full rounded-xl border border-abyss-900/10" />
            </section>

            {datos.estado === "pendiente" && (
              <form onSubmit={firmar} className="space-y-5 rounded-2xl bg-white p-6 ring-1 ring-abyss-900/5" noValidate>
                <div>
                  <p className="text-base font-semibold text-abyss-900">Firma de recibido</p>
                  <p className="mt-1 text-sm text-abyss-900/65">
                    Revisá que las unidades recibidas, las ventas y los montos coincidan con tus registros. Si algo no cuadra,
                    escribilo en observaciones antes de firmar.
                  </p>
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
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Firma</label>
                  <FirmaCanvas onChange={setFirma} />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-abyss-900/80">Observaciones (opcional)</label>
                  <textarea value={observacion} onChange={(e) => setObservacion(e.target.value)} rows={3} className={campo} />
                </div>
                <label className="flex items-start gap-2.5 text-sm text-abyss-900/80">
                  <input type="checkbox" checked={confirma} onChange={(e) => setConfirma(e.target.checked)} className="mt-1" />
                  Confirmo que recibí las unidades indicadas y que los montos de esta liquidación son correctos.
                </label>
                {errorEnvio && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{errorEnvio}</p>}
                <button
                  type="submit"
                  disabled={!listo || enviando}
                  className="w-full rounded-xl bg-gradient-to-r from-ocean-700 to-turquoise-500 py-3 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {enviando ? "Firmando…" : "Firmar liquidación"}
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </main>
  );
}

function Estado({ datos }: { datos: LiquidacionPublica }) {
  if (datos.estado === "firmada") {
    return (
      <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
        Firmado por {datos.firmante?.nombre} el {fechaTexto(datos.firmadoEn)}.
        {datos.codigo && <> Código de verificación: <span className="font-mono font-semibold">{datos.codigo}</span>.</>}
      </p>
    );
  }
  if (datos.estado === "vencida") {
    return (
      <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
        Este enlace venció el {fechaTexto(datos.expiraEn)}. Pedí uno nuevo a Conejo Aquatics.
      </p>
    );
  }
  return (
    <p className="mt-4 rounded-xl bg-turquoise-500/10 px-4 py-3 text-sm text-abyss-900/80">
      Revisá el documento y firmá antes del {fechaTexto(datos.expiraEn)}.
    </p>
  );
}
