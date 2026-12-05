"use client";

import { useRef, type PointerEvent } from "react";

// Área para firmar con mouse, dedo o lápiz. Devuelve la firma como PNG (data URL), o null si está vacía.
export function FirmaCanvas({ onChange }: { onChange: (firma: string | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const dibujando = useRef(false);
  const hayTrazo = useRef(false);

  function contexto() {
    const c = ref.current;
    if (!c) return null;
    const ctx = c.getContext("2d");
    if (ctx) {
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#0c2f3a";
    }
    return ctx;
  }

  function posicion(e: PointerEvent<HTMLCanvasElement>) {
    const c = ref.current!;
    const r = c.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (c.width / r.width), y: (e.clientY - r.top) * (c.height / r.height) };
  }

  function inicio(e: PointerEvent<HTMLCanvasElement>) {
    const ctx = contexto();
    if (!ctx) return;
    e.preventDefault();
    const p = posicion(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    dibujando.current = true;
    ref.current?.setPointerCapture(e.pointerId);
  }

  function mover(e: PointerEvent<HTMLCanvasElement>) {
    if (!dibujando.current) return;
    const ctx = contexto();
    if (!ctx) return;
    const p = posicion(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    hayTrazo.current = true;
  }

  function fin() {
    if (!dibujando.current) return;
    dibujando.current = false;
    onChange(hayTrazo.current && ref.current ? ref.current.toDataURL("image/png") : null);
  }

  function limpiar() {
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (c && ctx) ctx.clearRect(0, 0, c.width, c.height);
    hayTrazo.current = false;
    onChange(null);
  }

  return (
    <div>
      <div className="relative rounded-xl border-2 border-dashed border-abyss-900/20 bg-white">
        <canvas
          ref={ref}
          width={600}
          height={180}
          onPointerDown={inicio}
          onPointerMove={mover}
          onPointerUp={fin}
          onPointerLeave={fin}
          onPointerCancel={fin}
          style={{ touchAction: "none" }}
          className="block h-auto w-full cursor-crosshair"
          aria-label="Área para firmar"
        />
        <span className="pointer-events-none absolute bottom-2 left-3 text-xs text-abyss-900/35">Firmá aquí</span>
      </div>
      <button type="button" onClick={limpiar} className="mt-2 text-xs font-semibold text-ocean-700 hover:underline">
        Borrar firma
      </button>
    </div>
  );
}
