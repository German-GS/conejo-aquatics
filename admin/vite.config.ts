import path from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
// Fecha de la compilación (hora de Costa Rica) para mostrarla junto a la versión.
const compilado = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Costa_Rica' })
const definiciones = { __APP_VERSION__: JSON.stringify(version), __APP_COMPILADO__: JSON.stringify(compilado) }

// Producción vive en conejo-motors.web.app/ac/admin (subcarpeta dentro
// del hosting de Conejo Motors — /ac quedó para el sitio público de
// Aquatics) — en dev sigue sirviendo desde la raíz, así que solo se
// activa con `vite build` (no con `vite dev`).
// Con el dominio propio el admin va en conejoaquatics.com/admin/: se compila con VITE_BASE=/admin/.
// Sin la variable se mantiene /ac/admin/.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? (process.env.VITE_BASE ?? '/ac/admin/') : '/',
  define: definiciones,
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
}))
