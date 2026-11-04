import type { NextConfig } from "next";
import { readFileSync } from "node:fs";

// Versión y fecha del build, para mostrarlas en el pie (la versión se sube sola con publicar.sh).
const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };
const compilado = new Date().toLocaleDateString("en-CA", { timeZone: "America/Costa_Rica" });

// Vive en conejo-motors.web.app/ac (temporal, mientras se paga hosting
// propio) — necesita basePath para que sus rutas/assets calcen con lo
// que Firebase Hosting reenvía. Cloud Run necesita output standalone.
const nextConfig: NextConfig = {
  basePath: "/ac",
  output: "standalone",
  env: { NEXT_PUBLIC_APP_VERSION: version, NEXT_PUBLIC_APP_COMPILADO: compilado },
};

export default nextConfig;
