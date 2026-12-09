# Registro de cambios — Sistema Conejo Aquatics

Versionado `MAYOR.MENOR.PARCHE`:
- **PARCHE** (1.0.1): se corrige un error o se hace un ajuste pequeño.
- **MENOR** (1.1.0): se agrega una función nueva y todo lo anterior sigue igual.
- **MAYOR** (2.0.0): un cambio grande que modifica cómo se trabaja.

Los tres paquetes (`admin/package.json`, `backend/package.json` y `web/package.json`) llevan el mismo número cuando se publican juntos con `publicar.sh`. El pie de página y el detalle de versión del menú la leen solos.

## 1.22.0 — 10 dic 2026 / sitio público 1.24.0 — Venta al por mayor por producto y SEO: páginas de producto
- **Se vende al por mayor:** interruptor por producto (formulario de crear/editar y detalle). Apagado, el campo de precio de mayoreo se deshabilita y el mayoreo queda igual al detalle, así un mayorista paga el precio de detalle; el catálogo e inventario muestran «No aplica». Los productos existentes siguen vendiéndose al por mayor. Backend: columna `venta_mayoreo` (se crea sola).
- **Página propia por producto** (`/producto/nombre-<id>`) con foto, marca, precio, descripción y disponibilidad («Fuera de stock» en rojo), datos estructurados de producto y ruta de navegación para Google; todas entran al sitemap y las tarjetas de la portada y la tienda enlazan a ellas. Backend: `GET /publico/productos/:id`.
- **Ficha del negocio** (tienda de mascotas) en la portada para búsquedas locales; no se envían a Google los datos de contacto de fábrica.
- Orden al publicar: primero el paquete del Panel, después el admin y la web.

## 1.21.0 — 10 dic 2026 / sitio público 1.23.0 — Catálogo de marcas y filtro por marca en la tienda
- **Marcas:** nuevo catálogo (Configuración → Página → Marcas) para crear, renombrar y eliminar marcas, con «Sugerir desde los nombres» que propone marcas a partir de la primera palabra del nombre de los productos y las asigna de una vez. Cada producto tiene su marca (detalle, formulario y, en bloque, Catálogo → Reclasificar). Backend: tabla `marcas`, columna `marca_id` en el inventario y `GET /publico/marcas` (se crean solas).
- **Tienda:** desplegable «Marca» en `/comprar` (combinable con la categoría), marca visible en cada tarjeta, título y descripción propios por marca y entrada en el sitemap.
- **Sitio público:** Next.js 16.5.1 (corrige una vulnerabilidad conocida de la 16.4.4).
- Orden al publicar: primero el paquete del Panel, después el admin y la web.

## Sitio público 1.22.0 — 9 dic 2026 — Más rápido y SEO técnico
- **Velocidad:** los datos públicos (catálogo, categorías, configuración) se guardan 60 s en el servidor del sitio en vez de pedirse al backend en cada visita; la portada, `/ayuda` y `/carrito` se sirven ya armadas y se renuevan solas cada minuto (un cambio del admin tarda hasta 1 min en verse). Existencias, disponibilidad y pedidos siguen en vivo. `/comprar` envía menos datos por producto y muestra de 48 en 48 con «Ver más productos».
- **SEO:** `robots.txt` y `sitemap.xml` nuevos (portada, tienda, ayuda y categorías), título y descripción propios por categoría, búsquedas libres sin indexar, enlace canónico, Open Graph y plantilla de título.
- Pendiente: datos estructurados del negocio y de producto, páginas propias por producto.

## Sitio público 1.21.3 — 9 dic 2026 — Menú de categorías ordenado
- El menú desplegable del encabezado reparte las categorías en columnas que se llenan solas (sin huecos entre filas), con el mismo estilo para todos los títulos, sus subcategorías debajo con una línea turquesa y un enlace «Ver todo» arriba. Solo cambia el sitio público.

## 1.20.3 — 8 dic 2026 — Reclasificar con miniaturas
- En Catálogo → Reclasificar cada producto muestra su foto en miniatura junto al nombre (icono si no tiene foto), para reconocerlo sin depender del código. Solo cambia el admin.

## 1.20.2 — 8 dic 2026 / sitio público 1.21.2 — Nombre comercial, código interno y descripción en la tienda
- **Detalle del producto:** el lápiz abre dos campos, «Nombre comercial» (se muestra en la página) y «Código» (interno y facturación, no se publica). Si el producto no tiene código, se rellena con el nombre actual para no perderlo al renombrar; los productos sin código muestran un aviso.
- **Tienda (`/comprar`):** la descripción del producto se muestra bajo el nombre (2 líneas). El código sigue sin publicarse. Backend: `descripcion` entra en los campos públicos.
- Orden al publicar: primero el paquete del Panel, después el admin y la web.

## Sitio público 1.21.1 — 8 dic 2026 — Tarjetas de destacados del mismo tamaño
- En «Destacados de esta semana» todas las tarjetas de una fila miden lo mismo: la línea de categoría siempre reserva su espacio, el nombre ocupa dos líneas y el precio con el «+» queda siempre abajo. Solo cambia el sitio público.

## 1.20.1 — 8 dic 2026 — Cambiar nombre y descripción desde el detalle del producto; lista de secciones completa
- **Detalle del producto:** lápiz junto al nombre para corregirlo (útil cuando el Excel trajo el código en vez del nombre) y cuadro de descripción editable con «Guardar descripción». La descripción por ahora se usa en el catálogo de WhatsApp.
- **Secciones con tarjetas:** la lista de sugerencias ya no se corta en 8 secciones; muestra todas con scroll.
- Orden al publicar: primero el paquete del Panel, después el admin. Solo cambia el admin.

## 1.20.0 — 7 dic 2026 / sitio público 1.21.0 — Ocultar productos agotados y «Fuera de stock» en rojo
- **Configuración → Página:** casilla «Ocultar los productos agotados de la tienda». Encendida, los productos sin existencias no aparecen en la portada ni en `/comprar` (y vuelven solos al reponerlos); apagada (por defecto), aparecen con la etiqueta roja «Fuera de stock» y sin botón de compra. Los animales vivos no se ocultan en `/comprar`. Backend: columna `ocultar_agotados` en `sitio_config` (se crea sola).
- Orden al publicar: primero el paquete del Panel, después el admin y el sitio público.

## 1.19.3 — 7 dic 2026 — Reclasificar: desplegables con mejor estilo
- En Catálogo → Reclasificar los desplegables tienen el mismo alto y bordes que el buscador, con flecha propia. Solo cambia el admin.

## 1.19.2 — 7 dic 2026 — Secciones con tarjetas, borrar secciones sin trabas y Reclasificar con botón claro
- **Secciones del producto como tarjetas:** en el detalle del producto (se guarda solo, con aviso «Guardado») y en su formulario, un campo donde se escribe o elige y con Enter o coma se agrega la sección; la primera es la principal y las demás son «también aparece en». Reemplaza el selector y la lista de extras.
- **Borrar una sección ya no pide reclasificar antes:** sus productos pasan a otra sección que tengan o a «Sin clasificar». Si la sección tiene subsecciones, estas se mueven o borran primero.
- **Catálogo → Reclasificar:** un solo botón «Guardar cambios en N productos» que aplica todo lo elegido a la vez y confirma con un aviso; avisa cuando hay productos marcados que la búsqueda no deja ver y permite desmarcarlos.

## 1.19.1 — 7 dic 2026 — Catálogo: la foto recién subida se ve sin recargar
- En el Catálogo, una tarjeta ya no sigue diciendo «Falta la foto» después de subirle una foto nueva: la lista de fotos perdidas se vuelve a pedir en cada recarga y la tarjeta reintenta con la foto nueva. Solo cambia el admin.

## 1.19.0 — 7 dic 2026 — Reclasificar el catálogo y productos en varias secciones
- **Un producto puede estar en varias secciones:** además de su sección principal tiene «También aparece en» (otras secciones). Cuenta en el catálogo del panel, en la tienda en línea (`/comprar?categoria=`) y en las secciones Agua Dulce / Agua Salada de la portada.
- **Catálogo → Reclasificar:** pantalla para reclasificar en bloque: buscar o filtrar (incluye «solo sin clasificar»), marcar productos y cambiar la sección principal, agregar o quitar otras secciones a todos a la vez. También se edita por producto en su formulario. Backend: tabla `inventario_item_categorias` (se crea sola), campo `categoriasExtraIds` y `PATCH /inventario/clasificar`.
- **Sitio público 1.20.0:** destacados centrados (cualquier cantidad, mismo espacio) y los agotados al final; si una foto ya no existe se muestra el icono en lugar de la imagen rota; el «+» de las tarjetas de la portada lleva al producto en la tienda.
- Orden al publicar: primero el paquete del Panel, después el sitio público.

## Sitio público 1.19.1 — 7 dic 2026 — Lupa, botón de catálogo y enlaces que no funcionaban
- La lupa del menú ahora abre un buscador (también en el menú del celular) que lleva a `/comprar?q=…`; la búsqueda ignora mayúsculas y tildes.
- «Ver catálogo» de la portada lleva a la tienda (antes apuntaba a una sección que no siempre existe).
- Pie de página y banner de mayoreo: los enlaces de Tienda buscan en el catálogo, «Solicitar cuenta mayorista» abre un correo a Conejo, y los de Ayuda llevan a la nueva página `/ayuda` (cómo comprar, envíos y retiro, cuenta mayorista, preguntas frecuentes). Solo cambia el sitio público; no hay paquete para el Panel.

## 1.18.1 — 7 dic 2026 — Inventario con búsqueda, filtro por categoría y orden
- **Inventario:** buscador (nombre, código o categoría; sin importar mayúsculas ni tildes), filtro por categoría y orden A–Z por defecto. Al pulsar el título de una columna (Nombre, Categoría, Precios, Stock) ordena por ella; otro clic invierte. Contador de resultados y lista de 50 en 50 («Mostrar más / todos»). «Stock bajo» sigue mostrando primero lo de menos stock.

## 1.18.0 — 7 dic 2026 — Tienda con catálogo primero y retiro en consignación por producto
- **Tienda en línea:** `/comprar` y las categorías abren directo en los productos (ya no hay que elegir tienda primero). El menú superior y las tarjetas de categoría llevan al catálogo filtrado, con atajos de subcategoría; una categoría sin productos lo dice y ofrece ver todo.
- **Retiro en consignación por producto:** nuevo interruptor en Inventario («Se puede retirar en acuarios de consignación», apagado por defecto; por ahora solo la sal). Esos productos permiten elegir dónde retirar (local, Heredia, Cartago…) según las existencias de cada punto; el resto solo se retira en el local. Si el carrito mezcla puntos se crea un pedido por punto, cada uno con su número. Backend: `GET /publico/existencias`, `ubicacionId` opcional por línea en `POST /publico/pedidos` (respuesta con `pedidos`), validación de que solo los productos marcados vayan a un acuario.
- **Banner:** casilla «Mostrar el título y los botones encima de las fotos» (para banners con su propio diseño: se ven completos, con el menú debajo).
- **Menú superior:** los submenús largos (ej. Mercancías generales) se reparten en columnas y ya no se salen de la pantalla.
- **Sitio público 1.19.0.** Orden al publicar: primero el paquete del Panel, después el sitio público. Después de aplicar, marcar la sal en Inventario.

## 1.17.2 — 7 dic 2026 — Banner con carrusel de fotos
- **Configuración → Página:** el banner ahora admite hasta 8 fotos (se pueden subir varias a la vez, quitar una por una y ven el orden). Con 2 o más, la portada las rota sola cada 6 segundos con fundido y puntos para navegar; con una queda fija; sin fotos propias se ve la de arrecife de siempre.
- Backend: `POST /configuracion/sitio/hero` y `DELETE /configuracion/sitio/hero/:archivo`; se quita el campo `heroImagenUrl` (estaba vacío) y se agrega `heroImagenes`.
- **Sitio público 1.18.1:** lee el carrusel; no rota si el visitante prefiere menos movimiento.
- Orden al publicar: primero el paquete del Panel, después el sitio público.

## 1.17.1 — 7 dic 2026 — Personalizar la página pública desde el panel (y categorías rediseñadas)
- **Configuración → Página** ahora permite cambiar: la foto del banner (con vista previa y «volver a la de por defecto»), los avisos de la barra superior, el título de destacados, y foto, título y texto de las secciones Agua dulce y Agua salada. También se puede mostrar u ocultar cada sección de la portada.
- Backend: nuevos campos en la configuración del sitio y `POST/DELETE /configuracion/sitio/imagen/:clave` (hero, dulce, salada; JPG/PNG/WEBP hasta 8 MB). Sin cambios en nada más: si no se toca, la portada se ve igual.
- **Sitio público 1.18.0:** categorías rediseñadas (una tarjeta por sección con sus subcategorías, carrusel en celular) y `/comprar?categoria=` filtra la tienda; la portada lee los campos nuevos con valores por defecto si la API no los trae.
- Orden al publicar: primero el paquete del Panel (backend + admin), después el sitio público.

## 1.16.2 — 5 dic 2026 — Sin autorregistro de clientes
- La ruta pública `POST /clientes/registro` queda bloqueada: ya nadie puede crear una cuenta desde la tienda. Las cuentas las crea Conejo desde el panel (Clientes → crear), que sigue funcionando igual. Ingreso con cuenta ya existente, sin cambios.

## 1.17.1 — 5 dic 2026 — Menú del sitio público sin saltos de línea
- Los enlaces del menú superior ya no se parten en dos líneas cuando hay muchas categorías.

## 1.17.0 — 5 dic 2026 — Rediseño del sitio público (Oceanic Premium)
- **Sitio público (conejoaquatics.com):** portada nueva con fotografía de arrecife a todo el ancho, barra de beneficios arriba y encabezado transparente sobre la foto (en celular, texto en panel de vidrio).
- **Paleta azul y violeta marina** (antes verde azulado) y tipografía Manrope + Inter. Colores de apoyo: coral para promociones y verde solo para «disponible».
- **Secciones Agua dulce y Agua salada** en la portada: cada una con su foto, hasta 4 productos de su categoría y su propio color (dulce conserva la paleta verde azulada; salada va en azul noche). Los enlaces del menú «Agua dulce / Agua salada» llevan a su sección.
- Tarjeta de producto compartida entre «Destacados» y las secciones nuevas.
- Pendientes del blueprint: Novedades (falta la fecha de ingreso en el catálogo público), Contenido especializado (faltan artículos), ficha de especie, comparador y favoritos.

## Sin publicar — preparación del dominio conejoaquatics.com
- El `basePath` del sitio público (`NEXT_PUBLIC_BASE_PATH`) y la base del admin (`VITE_BASE`) ahora se pueden cambiar al compilar; sin las variables todo queda igual que hoy (`/ac` y `/ac/admin/`). Instrucciones para el Panel en `docs/PANEL-dominio-conejoaquatics.md`.

## 1.16.1 — 4 dic 2026 — Botón «Nueva consignación» siempre visible
- **Sitio público:** se quitó «Crear cuenta» del acceso de clientes; las cuentas las crea Conejo desde el panel. (El sitio público pasa a 1.16.1.)
- En Consignación el botón «Nueva consignación» se ve siempre. Si todavía no hay acuarios en consignación, avisa qué falta y enlaza a Clientes e Inventario → Ubicaciones. «Registrar venta» sigue apareciendo solo cuando hay un acuario.

## 1.16.0 — 4 dic 2026 — Logos, consignación a mano, interruptor de consignación y comprobante de envío de productos
- **Logos de Conejo Aquatics** en el menú y el login del admin, en el sitio público (barra, pie y páginas del acuario), como favicon y en los PDF (factura, nota de crédito, liquidación, remito y catálogo).
- **Nueva consignación a mano** (Consignación → «Nueva consignación»): se elige el acuario, se arman los productos y cantidades y el sistema crea el pedido de reposición y genera un enlace de entrega. Ese enlace se manda por WhatsApp cuando se le avisa al acuario que se va para allá: ve lo que recibe y, al entregárselo, confirma lo que le llegó y firma. En el detalle de cada pedido de acuario se puede generar un enlace nuevo (el anterior deja de funcionar).
- **Comprobante de envío de productos (facturas):** para los envíos a clientes que no son consignación (acuarios con compra normal, mayoristas…). En Facturación, el botón del camión genera un enlace; el cliente ve la factura con sus montos y la condición de pago (contado, o a crédito con el plazo en días y la fecha de vencimiento), confirma lo que recibió línea por línea y firma. Hay PDF «Comprobante de envío de productos» con el mismo formato del remito, el logo y el código de verificación. Una vez firmado ya no se puede regenerar; mientras no, el enlace nuevo invalida el anterior. Tabla nueva `envios_producto`; páginas nuevas `/envio/[token]` y rutas `facturas/:id/envio` y `publico/envio/:token`.
- **Todo lo que sale hacia un acuario lleva comprobante firmado:** ya no se puede trasladar mercancía directo a un acuario en consignación desde Inventario; se envía con un pedido de reposición (Consignación → Nueva consignación), que al entregarse se confirma y firma con el mismo formulario de recepción. Los traslados de regreso (del acuario al local) siguen igual.
- **Interruptor de consignación en Clientes:** solo los mayoristas lo tienen, y es una autorización manual (apagado por defecto). Un acuario en consignación nuevo ahora se crea a nombre de un mayorista con la consignación habilitada (Inventario → Ubicaciones). No se puede quitar la consignación ni pasar el cliente a detalle mientras tenga un acuario activo, ni reactivar un acuario cuyo cliente ya no la tiene. Los acuarios que ya existían quedan «sin cliente asignado» hasta que se les asigne uno.
- **Nota técnica:** columnas nuevas `clientes.consignacion_habilitada`, `ubicaciones.cliente_id` y `enlaces_acuario.solicitud_id` (se crean solas). Ruta nueva `GET /inventario/ubicaciones/clientes-consignacion`. Rutas de pedidos: `POST /consignacion/ubicaciones/:id/solicitudes`, `GET /consignacion/ubicaciones/:id/productos-pedido`, `POST /consignacion/solicitudes/:id/enlace` y, públicas, `/publico/acuario/entrega/:token`. Página nueva en el sitio: `/entrega/[token]`.

## 1.15.0 — 4 dic 2026 — Pedidos por etapas, alertas y firma de consignación
- **Pedidos (antes «Tienda en línea»):** un tablero por etapas con los pedidos de la tienda y las reposiciones de los acuarios: recibido → preparación → listo para enviar → en camino → enviado → recibido y firmado (más cancelado). Del más antiguo al más reciente. Cada pedido tiene su historial de movimientos. La ruta `/tienda-web` redirige a `/seguimiento`.
- **Reposiciones de acuarios:** al pasar a «en camino» se traslada el producto de la bodega principal al acuario. Al estar «enviado», el acuario confirma lo que recibió y firma. Se imprime el remito con la firma.
- **Alertas en el inicio:** pedidos de la tienda sin atender por más de 4 horas, reposiciones sin salir por más de 24 horas, enviados sin firma, liquidaciones por vencer y enlaces vencidos sin firmar. También aviso si el saldo de un acuario supera el límite.
- **Liquidación de consignación en PDF** por acuario y período, con código de verificación.
- **Enlace para firma del acuario:** la liquidación se firma en línea con un enlace que vence a los 5 días. Al firmar se congela el documento; si se cambia después, el enlace anterior ya no sirve.
- **Portal del acuario:** enlace permanente por acuario para pedir reposición. Generar uno nuevo invalida el anterior. Respeta el inventario reservado para la tienda.
- **Sitio público:** el pedido del cliente y la firma de recibido muestran la etapa en la que va el pedido.
- **Nota técnica:** tablas nuevas `enlaces_acuario`, `solicitudes_acuario`, `solicitudes_acuario_lineas` y `seguimiento_eventos`; la columna `pedidos_web.etapa` se llena sola para los pedidos anteriores. Hace falta definir `PUBLIC_WEB_URL` en el backend para que los enlaces enviados a los acuarios apunten al sitio público y no a localhost.
