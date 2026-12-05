"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import logo from "../../../public/logo.png";
import { confirmarEntrega, entregaAcuario, ErrorAcuario, type EntregaAcuario as Entrega } from "@/lib/acuario";
import { Contenedor, Solicitud } from "./PortalAcuario";

// Enlace de entrega: un pedido de reposición que armó Conejo. El acuario ve lo que va a recibir
// y, cuando se lo entregan, confirma lo que le llegó y firma. Sin sesión: el token es la llave.
export function EntregaAcuario({ token }: { token: string }) {
  const [entrega, setEntrega] = useState<Entrega | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function cargar() {
    try {
      setEntrega(await entregaAcuario(token));
      setError(null);
    } catch (e) {
      setError(e instanceof ErrorAcuario ? e.message : "No pudimos cargar tu pedido. Intentá de nuevo.");
    }
  }

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  if (error) {
    return <Contenedor><p className="rounded-2xl bg-white p-6 text-sm text-red-600 ring-1 ring-abyss-900/5">{error}</p></Contenedor>;
  }
  if (!entrega) return <Contenedor><p className="text-sm text-abyss-900/60">Cargando…</p></Contenedor>;

  const { acuario, solicitud } = entrega;
  return (
    <Contenedor>
      <header>
        <Image src={logo} alt="Conejo Aquatics" className="h-14 w-auto" />
        <h1 className="mt-1 text-2xl font-bold text-abyss-900" style={{ fontFamily: "var(--font-display)" }}>
          Mercancía para {acuario.nombre}
        </h1>
        {acuario.direccion && <p className="text-sm text-abyss-900/60">{acuario.direccion}</p>}
        <p className="mt-2 text-sm text-abyss-900/65">
          Esto es lo que Conejo Aquatics te lleva en consignación. Cuando te lo entreguen, confirmá aquí cuánto te llegó y firmá.
        </p>
      </header>
      <Solicitud confirmar={(d) => confirmarEntrega(token, d)} solicitud={solicitud} onCambio={cargar} />
    </Contenedor>
  );
}
