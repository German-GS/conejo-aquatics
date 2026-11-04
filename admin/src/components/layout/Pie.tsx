// Pie del sistema: la versión y la fecha salen del build (vite.config.ts), igual que en Conejo Blanco.
export function Pie() {
  const compilado = __APP_COMPILADO__.split('-').reverse().join('/');
  return (
    <footer className="border-t border-slate-200 px-4 py-3 text-center text-xs text-slate-500 print:hidden">
      © {new Date().getFullYear()} Desarrollado por <span className="font-semibold text-slate-700">German Garcia Siles</span> · Todos los derechos reservados · Versión {__APP_VERSION__} · {compilado}
    </footer>
  );
}
