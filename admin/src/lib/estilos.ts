// Campo de formulario estándar. `inputBase` no fija el ancho: dentro de una fila flex,
// w-full le gana a flex-1 / w-20 sin importar el orden de las clases, así que cada uso
// agrega el suyo. `inputClase` es el campo a todo el ancho.
export const inputBase =
  "rounded-xl border border-abyss-900/10 bg-mist-50 px-3.5 py-2.5 text-sm outline-none focus:border-turquoise-500 focus:bg-white focus:ring-2 focus:ring-turquoise-500/20";
export const inputClase = `w-full ${inputBase}`;
