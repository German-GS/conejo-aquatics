import type { NextConfig } from "next";
import { readFileSync } from "node:fs";

// Versión y fecha del build, para mostrarlas en el pie (la versión se sube sola con publicar.sh).
const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };
const compilado = new Date().toLocaleDateString("en-CA", { timeZone: "America/Costa_Rica" });

// Hoy vive en conejo-motors.web.app/ac y necesita basePath para que sus rutas/assets calcen con lo
// que Firebase Hosting reenvía. En el dominio propio (conejoaquatics.com) va en la raíz: se compila con
// NEXT_PUBLIC_BASE_PATH="" y queda sin basePath. Sin la variable se mantiene "/ac".
// Cloud Run necesita output standalone.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "/ac";
const nextConfig: NextConfig = {
  basePath,
  output: "standalone",
  env: { NEXT_PUBLIC_APP_VERSION: version, NEXT_PUBLIC_APP_COMPILADO: compilado },
};

export default nextConfig;
