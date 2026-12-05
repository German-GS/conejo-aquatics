import { useState } from "react";
import { ChevronDown, Info } from "lucide-react";

// Novedades de la versión actual. Se mantienen igual que la entrada más reciente de CHANGELOG.md.
const NOVEDADES: string[] = [
  "Logos de Conejo Aquatics en el sistema, el sitio público y los PDF.",
  "Consignación: «Nueva consignación» arma el pedido de un acuario y genera el enlace de entrega para que confirme lo recibido y firme.",
  "Clientes: interruptor de consignación para mayoristas; un acuario en consignación se asigna a su cliente.",
  "Facturación: comprobante de envío de productos (con monto y plazo) para que el cliente confirme y firme.",
  "Los envíos a acuarios solo salen con comprobante de recepción firmado.",
];

// Detalles de la versión, al pie del menú. La versión y la fecha salen del build (vite.config.ts).
export function DetallesVersion() {
  const [abierto, setAbierto] = useState(false);
  const compilado = __APP_COMPILADO__.split("-").reverse().join("/");

  return (
    <div className="border-t border-abyss-900/5 px-3 py-2.5 text-xs text-abyss-900/55">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-mist-100 hover:text-abyss-900"
      >
        <span className="flex items-center gap-2">
          <Info className="h-3.5 w-3.5" />
          Versión {__APP_VERSION__}
        </span>
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${abierto ? "rotate-180" : ""}`} />
      </button>
      {abierto && (
        <div className="mt-1 space-y-2 px-2 pb-1">
          <p>Compilado el {compilado}</p>
          <p className="font-semibold text-abyss-900/70">Novedades</p>
          <ul className="list-disc space-y-1 pl-4">
            {NOVEDADES.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
