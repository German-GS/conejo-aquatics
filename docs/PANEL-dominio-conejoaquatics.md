# Para el proyecto del Panel: publicar Aquatics en conejoaquatics.com

Fecha: 5 dic 2026. Escrito desde el proyecto Aquatics, que no puede tocar `publicar.sh`, `activar-*.sh` ni el portal.

## Estado
- Dominio `conejoaquatics.com` comprado en Squarespace. DNS ya apunta a Firebase (A `199.36.158.100` + TXT `hosting-site=conejo-aquatics`). HTTPS responde.
- Sitio de Firebase Hosting creado: `conejo-aquatics` (proyecto `conejo-motors`), con el dominio conectado. Hoy está VACÍO (404).
- Los registros MX/SPF/DKIM del dominio son de Google Workspace: no tocar.

## Lo que hay que resolver en el Panel / publicar.sh
1. **Hosting propio de Aquatics.** Hoy `publicar.sh` mete `admin/dist` en `dist/ac/admin` del sitio `conejo-motors` (carril `aquatics`, vía `frontend/deploy.sh --solo-copiar`). Con el dominio propio hace falta un carril que publique en el sitio `conejo-aquatics`:
   - admin compilado con `VITE_BASE=/admin/` → servido en `https://conejoaquatics.com/admin/` (rewrite `/admin/**` → `/admin/index.html`, mismos headers/CSP que hoy en `/ac/admin`).
   - sitio público (Next.js) compilado con `NEXT_PUBLIC_BASE_PATH=` (vacío) → en la raíz `https://conejoaquatics.com/`.
2. **Sitio público (Next.js, Cloud Run `conejo-aquatics-web`, proyecto `conejo-aquatics-app`).** Un rewrite de Firebase Hosting a Cloud Run exige que el servicio esté en el MISMO proyecto que el sitio de hosting (`conejo-motors`), y aquí no lo está. Hay que decidir una:
   - a) desplegar `conejo-aquatics-web` también en el proyecto `conejo-motors` y hacer el rewrite `**` → ese servicio;
   - b) crear el sitio de hosting en el proyecto `conejo-aquatics-app` y mover allí el dominio (el admin y el público irían ahí; la cuenta de servicio del portal necesita permisos en ese proyecto);
   - c) mapear el dominio directo a Cloud Run (domain mapping) y servir el admin desde otra ruta/servicio.
   Nota: al probarlo, `https://conejo-motors.web.app/ac/` hoy devuelve la página de Motors (fallback `**` → `/index.html`), o sea que el público NO se ve por esa ruta; verificar cómo se está sirviendo hoy.
3. **El carril `aquatics-web`** debe compilar con las variables nuevas (ver abajo) y el portal debe mezclar la carpeta correcta del sitio nuevo al activar (hoy mezcla `/ac/admin/`).
4. **Redirección del dominio viejo:** `conejo-motors.web.app/ac/admin/**` → `https://conejoaquatics.com/admin/**` (y `/ac/**` → raíz), porque ya hay enlaces enviados a acuarios y clientes (`/entrega/<token>`, `/envio/<token>`, `/liquidacion/...`, portal del acuario). Mantenerla mientras haya enlaces vivos.
5. **Orden:** publicar todo junto (hosting nuevo + variables nuevas + backend con el dominio permitido) y solo entonces activar la redirección. No activar el cambio de base del admin antes de que el sitio nuevo sirva.

## Variables que ya soporta el código de Aquatics (por defecto no cambia nada)
| Dónde | Variable | Valor hoy (por defecto) | Valor con dominio propio |
|---|---|---|---|
| web (build) | `NEXT_PUBLIC_BASE_PATH` | `/ac` | vacío |
| web (build) | `NEXT_PUBLIC_ADMIN_URL` | `https://conejo-motors.web.app/ac/admin` | `https://conejoaquatics.com/admin` |
| admin (build) | `VITE_BASE` | `/ac/admin/` | `/admin/` |
| backend (Cloud Run env) | `PUBLIC_WEB_URL` | (la actual, termina en `/ac`) | `https://conejoaquatics.com` |
| backend (Cloud Run env) | `CATALOGO_SITIO_URL` | `https://conejo-motors.web.app/ac` | `https://conejoaquatics.com` |
| backend (Cloud Run env) | `CORS_ORIGINS` | la actual | agregar `https://conejoaquatics.com` (y `https://www.conejoaquatics.com` si se usa) |

`NEXT_PUBLIC_*` y `VITE_*` se leen al compilar: hay que pasarlas en el comando de build del carril, no solo en Cloud Run.

## Pendiente también
- `www.conejoaquatics.com`: agregar en Firebase con redirección a `conejoaquatics.com`.
- El CSP de `firebase.json` (`connect-src`) ya permite el backend de Aquatics; replicarlo en el sitio nuevo.
- Revisar con prueba real: login del admin, entrega/envío con firma, PDFs, catálogo en PDF (usa `CATALOGO_SITIO_URL`).

---
## Especificación exacta (5 dic 2026, ya desplegado a mano; falta que el Panel lo publique solo)

Objetivo: que Panel → Actualizaciones siga programando/aplicando Aquatics como siempre, pero hacia el sitio propio, sin tocar el hosting compartido `conejo-motors` (así aplicar Aquatics ya no publica una versión nueva del sitio de Motors/Blanco/Panel).

Lo que existe hoy, hecho a mano:
- Hosting: sitio `conejo-aquatics` del proyecto `conejo-motors` (dominio `conejoaquatics.com`). Contenido: `public/admin/**` (admin compilado con `VITE_BASE=/admin/`) y rewrite `**` → Cloud Run `conejo-aquatics-web` (región `us-central1`). Reglas: `/admin/**` → `/admin/index.html`; cache `no-cache` en `/admin/**` e `immutable` en `/admin/assets/**`.
- Cloud Run `conejo-aquatics-web` en el proyecto **`conejo-motors`** (imagen `us-central1-docker.pkg.dev/conejo-motors/cloud-run-source-deploy/conejo-aquatics-web`), puerto 3000, sin autenticación. Se construye con `NEXT_PUBLIC_API_URL=https://conejo-aquatics-backend-10350174022.us-central1.run.app`, `NEXT_PUBLIC_ADMIN_URL=https://conejoaquatics.com/admin`, `NEXT_PUBLIC_BASE_PATH=` (vacío).
- Backend sigue siendo `conejo-aquatics-backend` en `conejo-aquatics-app` (sin cambios de carril). Su Cloud Run ya tiene `CORS_ORIGINS` con el dominio nuevo y `PUBLIC_WEB_URL`/`CATALOGO_SITIO_URL=https://conejoaquatics.com`; activar una imagen nueva conserva esas variables.

Qué debe cambiar en el Panel / publicar.sh:
1. `actualizaciones.service.ts`: carril `aquatics` → hosting en el sitio `conejo-aquatics` (hoy `'/ac/admin/'` del sitio `conejo-motors`) y compilar el admin con `VITE_BASE=/admin/` a una carpeta aparte (NO sobre `admin/dist`, que `frontend/deploy.sh` copia para Motors/Blanco/Panel).
2. Carril `aquatics-web` → proyecto `conejo-motors`, servicio `conejo-aquatics-web`, compilando con las tres variables de arriba (el Dockerfile las toma de `.env.production`; no hay ARG).
3. La cuenta de servicio del portal necesita en `conejo-motors`: actualizar Cloud Run `conejo-aquatics-web`, leer Artifact Registry y publicar en el sitio de hosting `conejo-aquatics` (hoy solo tiene lo del sitio `conejo-motors`).
4. Entrada desde el Panel: `app/src/config.ts` (`VITE_URL_AQUATICS`, hoy `/ac/admin/ingreso`) debe apuntar a `https://conejoaquatics.com/admin/ingreso`; ojo que `inactividad.ts` compara orígenes, hoy solo reconoce el mismo origen del Panel.
5. Al terminar, dejar de publicar `/ac/admin` en el hosting compartido y poner la redirección `/ac/**` → `https://conejoaquatics.com/...` (ya hay enlaces enviados).
