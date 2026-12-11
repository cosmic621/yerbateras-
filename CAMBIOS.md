# Cambios de esta versión

## Versión 9.1 — conexión con la base de datos (Render)

**Si en los logs de Render ves `getaddrinfo ENOTFOUND dpg-…`**: el servidor no encuentra su base de datos (no es un problema de las migraciones).
Abre `https://TU-BACKEND.onrender.com/health/db`: dice si la base está conectada y, si no, qué revisar.
- Ahora el log explica el problema en español (dirección inexistente, contraseña incorrecta, base que no existe, base apagada…), en vez de repetir
  “Ejecútalo a mano” por cada migración. El servidor sigue encendido aunque no haya base de datos.
- **Base vacía**: si apuntas `DATABASE_URL` a una base de datos nueva (p. ej. porque la anterior venció), al arrancar el servidor **crea solo todas las tablas**
  y aplica las migraciones. Con `ADMIN_EMAIL` y `ADMIN_PASSWORD` también crea al administrador. Solo actúa si no existe la tabla `usuarios`: nunca toca una base con datos.
- Las consultas ya no se quedan esperando para siempre si la base no responde: fallan a los 10 segundos.

## Versión 9 — descuento por compra y eliminar productos / kits

**Para ponerlo en marcha**: `git push` y vuelve a desplegar **backend y frontend**. La migración `backend/sql/mejoras-v8.sql` se aplica sola al arrancar
(a mano: `psql "$DATABASE_URL" -f backend/sql/mejoras-v8.sql`). No hay variables de entorno ni paquetes nuevos.

**Descuento del 5% por compra** (Admin → Cupones → “Descuento por compra”)
- Al sumar productos al carrito, la clienta ve el descuento sobre el **total de los productos** (el envío no entra): en el carrito lateral, en el pago,
  en el correo de confirmación, en el seguimiento del pedido y en el detalle del pedido del admin.
- **Queda activo desde el despliegue**, en todas las compras, con 5%. Desde la tarjeta se puede **apagar**, **cambiar el porcentaje** o poner una
  **compra mínima** (p. ej. desde $100.000: el carrito avisa “Agrega $X más y llévate 5% de descuento”).
- **No se suma con un cupón**: si la clienta escribe un cupón, se aplica el que dé **más** descuento (si empatan, el de la compra y el cupón no se gasta).
- El servidor calcula y cobra el monto; lo que se ve en pantalla es el mismo cálculo. El “envío gratis desde $X” se sigue comparando con el subtotal **antes** del descuento.

**Eliminar productos y kits** (Admin → Productos y kits)
- Nuevo botón del bote de basura en cada producto y kit, con aviso de confirmación. **Se borra de verdad** (antes `DELETE /api/productos/:id` solo lo desactivaba
  y la pantalla ni lo ofrecía). Para ocultarlo sin borrarlo sigue el botón del ojo.
- Los **pedidos que ya lo incluían conservan su historial** (nombre, precio, cantidad) y los reportes de ventas siguen contándolo. Si había un pedido sin pagar
  con ese producto, el pago se confirma igual.

**Ajuste en celular**: los botones de solo ícono (editar, ocultar, eliminar) ya miden 40×40 px. Antes un selector confundía `border-width` con un ancho fijo y los dejaba en 23 px.

## Versión 7 — etiquetas de envío, guía y seguimiento, historial de pedidos

**Para ponerlo en marcha**
1. `git push` y vuelve a desplegar **backend y frontend**. El backend necesita instalar dos paquetes nuevos (`pdfkit` y `qrcode`):
   en Render el *Build Command* `npm install` ya lo hace solo; en tu computador corre `npm install` dentro de `backend/`.
2. Base de datos: el backend aplica solo `backend/sql/mejoras-v7.sql` al arrancar (es seguro repetirlo). A mano:
   `psql "$DATABASE_URL" -f backend/sql/mejoras-v7.sql`.
3. Entra a **Admin → Envíos** y llena “Remitente de las etiquetas” (es lo que sale en “REMITENTE”).

**1. Etiqueta de envío en PDF** (Admin → Pedidos)
- Botón **Etiqueta** en cada pedido pagado (y en el detalle). Se arma sola con los datos que el cliente ya dio: nombre, dirección,
  ciudad, teléfono, nota de entrega, productos y un QR con el número de pedido. Ya no hay que escribirla a mano.
- Dos formatos: **10×15 cm** (impresora de etiquetas) y **hoja carta con 4 etiquetas** (impresora normal, con guías para recortar).
- Se pueden marcar varios pedidos y descargar **todas las etiquetas en un solo PDF**. Solo para pedidos ya pagados.
- Cada pedido muestra “✓ etiqueta descargada” para no repetir ni olvidar ninguna.

**2. ¿Cómo sabe el cliente el estado de su pedido?**
- **Correo automático** cuando el pedido pasa a **Enviado** (con transportadora y número de guía) y a **Entregado**. Al despachar,
  la casilla “Avisar al cliente por correo” viene marcada (se puede desmarcar).
- **Página “Seguir mi pedido”** (`/pedido`): el cliente escribe su **número de guía** y ve el estado. Con solo la guía ve únicamente el
  estado del envío (transportadora, guía, fechas); si además escribe su correo ve el detalle completo. Con número de pedido sigue
  pidiéndose el correo. Los enlaces de los correos ya llevan todo y consultan solos.
- Al despachar se registra transportadora + número de guía (+ enlace de rastreo opcional) en la ventana **Despachar / Estado**.
- Arreglado: el correo de confirmación prometía un aviso de envío que nunca se mandaba, y su botón apuntaba a una pantalla antigua.

**3. Historial de pedidos**
- Dos pestañas: **Por atender** (lo que hay que despachar va primero; los sin pagar, al final) e **Historial**.
- **Nada se borra**: los pedidos terminados se *archivan*. Se mueven solos al historial a los **7 días** de entregados o cancelados
  (se cambia en “Limpiar y archivar → Archivo automático”; 0 = solo a mano). También hay “Archivar entregados” y
  “Archivar cancelados y sin pagar (+3 días)”, o archivar/restaurar uno por uno o varios a la vez.
- **Búsqueda** por número de pedido, **número de guía**, nombre, correo, teléfono o ciudad, más filtros por estado y fechas, con paginación.
- **Detalle completo** de cada pedido: cliente, envío, guía, productos, descuento y total, datos del pago y línea de tiempo de estados.
- Un pedido archivado vuelve a “Por atender” si se vuelve a poner en proceso o si el pago llega tarde.

**Panel de administración en celular**
- **Menú lateral**: ahora se desliza (antes, en pantallas pequeñas “Cerrar sesión” quedaba fuera de alcance), se cierra al tocar una opción y
  la barra superior muestra en qué sección estás. El botón de menú es más grande.
- **Pedidos** se muestra como tarjetas con botones grandes (Despachar, Etiqueta, Ver, Archivar); la barra de acciones de lo seleccionado
  queda pegada abajo. En computador sigue la tabla.
- **Tablas del resto del panel** (Productos, Clientes, Inventario, Tipos de preparación, Líneas de cuidado…) pasan a tarjetas en celular
  en vez de salirse de la pantalla y esconder los botones de editar.
- Campos y botones más grandes para tocar con el dedo, y sin el “zoom” automático del iPhone al tocar un campo. Las pestañas de Citas se
  deslizan en una sola fila. Las ventanas de Eventos y Carrusel ya caben en pantallas angostas.

**Logo del menú de la web**
- Antes, al subir `logo.png` se mostraba solo la imagen y desaparecían las letras. Ahora, si el archivo es **solo el símbolo** (casi cuadrado),
  se escribe “YERBATERAS” debajo, como antes; si ya es el **logo completo con letras** (ancho), se muestra solo la imagen para no repetir el nombre.
  Se puede forzar en `Navbar.jsx` con `NOMBRE_DEBAJO = 'siempre'` o `'nunca'`.

**Entrar al panel de administración (“Credenciales inválidas”)**
- El correo del login ya **no distingue mayúsculas** (los teclados de celular suelen poner la primera en mayúscula).
- `node scripts/verificar-admin.js correo ["contraseña"]` dice exactamente por qué no entra: la cuenta no existe en esa base de datos,
  no es administradora, está desactivada o la contraseña no coincide. No muestra ninguna contraseña.
- **Crear el administrador sin terminal**: en Render pon `ADMIN_EMAIL` y `ADMIN_PASSWORD` (mínimo 10 caracteres), guarda y espera el redespliegue.
  Si la cuenta no existe se crea; si ya existe no se toca nada (salvo `ADMIN_RESET=true`, que cambia su contraseña). Después **borra `ADMIN_PASSWORD`**.

**Ícono de la pestaña del navegador (favicon)**
- La pestaña usa **el mismo logo del menú** (`frontend/public/logo.svg`, o `logo.png` si no hay svg): se pone solo al compilar/desplegar,
  sin tocar nada más. Si cambias el logo, vuelve a desplegar. Si no hay logo, se usa un ícono por defecto (hoja dorada sobre verde).
- Antes `index.html` apuntaba a un `favicon.svg` que no existía, y por eso no salía nada. Detalles en `public/LEEME-LOGO.txt`.

**Dominio propio (www.yerbateras.com)**
- `CLIENT_URL` puede ser una lista (`https://www.yerbateras.com,https://yerbateras.com`): todos se aceptan en el CORS y los enlaces de los
  correos usan el **primero** (se ignora la “/” final). Antes, con una lista los enlaces de los correos salían rotos.

**Correcciones de paso**
- Pago de Wompi repetido: si Wompi reenviaba el aviso cuando el pedido ya estaba en “Preparando” o “Enviado”, se descontaba el stock otra vez
  y el estado volvía a “Pagado”. Ahora solo se confirma una vez.
- Cambiar solo el estado de un pedido borraba la nota interna: ya no.
- En producción se activa `trust proxy`: sin eso, todos los visitantes parecían tener la misma IP y el limitador de intentos podía bloquear
  la consulta de pedidos a todos a la vez.

## Versión 6 — carrusel, secciones, envíos, vista previa, botiquín y masajes

**Para ponerlo en marcha**
1. Sube los cambios (`git push`) y vuelve a desplegar **backend y frontend**.
2. Base de datos: el backend aplica solo `backend/sql/mejoras-v6.sql` al arrancar (es seguro repetirlo). Si prefieres hacerlo a mano:
   `psql "$DATABASE_URL" -f backend/sql/mejoras-v6.sql`. Para que no lo aplique solo: `AUTO_MIGRAR=false`.
3. No hay variables de entorno obligatorias nuevas ni dependencias nuevas.

**1. Carrusel: encuadre antes de subir** (Admin → Carrusel)
- Al elegir la imagen aparecen dos marcos (computador y celular). Se **arrastra** la imagen dentro del marco, se puede **acercar**
  y existe la opción **“Mostrar la imagen completa, sin recortar”** (útil si la imagen trae texto).
- El encuadre se guarda por imagen (`pos_x`, `pos_y`, `zoom`, `ajuste`) y se puede editar después con el lápiz sin volver a subir la foto.
- En celular el carrusel ahora tiene proporción ≈ 4:5 (antes se recortaba mucho más).

**2. Secciones y temporadas editables** (Admin → Secciones y temporadas)
- Lápiz en cada fila: cambia nombre, texto corto y orden. La “clave” interna no cambia, así no se pierde nada enlazado.

**3. Envío gratis** (Admin → Envíos, nuevo)
- Activar/desactivar, “en todas las compras” o “desde un monto”, fecha límite opcional y costo del envío.
- El servidor es quien calcula al cobrar (nadie puede alterarlo desde el navegador). Por defecto queda igual que antes ($150.000 / $10.000).

**4. Vista previa de productos**
- **Causa de la pantalla en blanco**: la ficha del producto llamaba a una función que no existía (`setPuedeResenar`) y React se rompía. Corregido.
- Nuevo botón **Vista previa** en cada tarjeta (ventana emergente con fotos, precio, cantidad y “Agregar al carrito”).
- Red de seguridad: si una página falla, ahora se muestra un aviso con “Recargar / Ir a la tienda” en vez de pantalla en blanco.

**5. Botiquín (“Arma tu kit”) con interruptor**
- Interruptor en Admin → Botiquín (es la misma sección de “Secciones y temporadas”). Apagado = no aparece en el menú, la tienda ni como ventana.
- Corregido: con el botiquín apagado, entrar a `/botiquin` dejaba la página sin poder desplazarse.

**6. Masajes: horario propio y cupos por masaje** (Admin → Citas / masajes)
- Cada masaje se **habilita/deshabilita** con un interruptor (sin perder su configuración).
- **Horario propio** por masaje (varias franjas por día) o el horario general; **cupos por semana** (lunes a domingo) y **por día**.
- Cliente: ve el horario de cada masaje y avisos claros (“no se atiende ese día”, “ya no quedan cupos esta semana”, “quedan N cupos”).
- Pestaña **Resumen semanal**: cruza masaje × día × franjas × citas × cupos usados.
- Los cupos y el choque de horarios se revisan con un candado en la base de datos: dos personas reservando a la vez no pueden pasarse del cupo ni tomar la misma hora. También se respetan al reprogramar.

**CORS más flexible (error “blocked by CORS policy”)**
- `CLIENT_URL` ahora acepta varios dominios separados por coma y se ignora la “/” final (en Render conviene poner, por ejemplo,
  `https://yerbateras.vercel.app`). En desarrollo se acepta cualquier puerto de `localhost` (Vite pasa a 5174 si el 5173 está ocupado).

**Pagos: aviso claro si falta configurar Wompi**
- Si faltan `WOMPI_PUBLIC_KEY` / `WOMPI_INTEGRITY_KEY` en el servidor, el pedido o la cita ya no se crean a medias: se muestra
  “La pasarela de pagos no está configurada todavía” y queda el aviso en los logs. Antes aparecía solo “No se pudo procesar el pedido”.

## Primeros pasos (para empezar a cargar productos)
1. Crear tu usuario administrador: `cd backend && node scripts/crear-admin.js correo@ejemplo.com "Tu Nombre" "UnaContraseñaLarga"`
2. Entrar a `/admin` con ese correo y contraseña.
3. Admin → Categorías (crear primero) → Productos y kits → Nuevo producto.
4. Logo: guardar `logo.svg` o `logo.png` en `frontend/public/` y aparece en el menú.


## Pagos con Wompi
1. En Wompi (modo pruebas): Desarrollo → Programadores. Copiar llave pública (`pub_test_`), secreto de integridad (`test_integrity_`) y secreto de eventos (`test_events_`) a `backend/.env`.
2. `cd backend && node scripts/verificar-wompi.js` revisa que las llaves estén completas y sean del mismo ambiente.
3. Probar en la web con tarjeta `4242 4242 4242 4242` (aprobada) o `4111 1111 1111 1111` (rechazada).
4. En tu computador Wompi no puede avisar a `localhost`: `node scripts/simular-pago.js <referencia>` envía el aviso firmado (la referencia sale en la terminal del backend).
5. En producción: llaves `pub_prod_` / `prod_integrity_` / `prod_events_` y, en el dashboard de Wompi (modo producción), la URL de eventos `https://TU-DOMINIO/api/pagos/webhook`.

## Imágenes (corrección)
- Las imágenes se guardan como `/uploads/archivo.jpg` y las sirve el backend. El frontend ahora las pide al backend
  (`src/utils/urls.js` + `src/services/api.js`); en producción hay que fijar `VITE_API_URL` con la dirección real del API
  al hacer el `build` del frontend (ej. `https://api.tudominio.com/api`).
- Subidas: límite de 10 MB, la carpeta `backend/uploads` se crea sola, y los errores (muy pesada, HEIC de iPhone, formato) salen en español.
- Si cambias `vite.config.js` hay que reiniciar `npm run dev`.

## Para ponerlo en marcha
1. Base de datos: `psql -d yerbateras -f backend/sql/mejoras-v4.sql` (se puede correr más de una vez).
2. `npm install` en `backend/` y `frontend/`, igual que antes. No hay variables de entorno nuevas
   (si ya usas `EMAIL_NEGOCIO`, también recibe el aviso de cada inscripción a taller).
3. Administración: entra a **`/admin`** (no hay enlace en el sitio). Sin sesión de administrador se muestra
   el login de admin en esa misma dirección.

## Qué hay de nuevo
- **Diseño**: paleta verde `#0f3c27` + crema + dorado apagado; menú desplegable por categorías / guía de cuidado /
  kits / temporadas; nuevo inicio (`/`) con categorías, más vendidos, kits, servicios, talleres y eventos.
- **Secciones y temporadas** (Admin → "Secciones y temporadas"): prende/apaga masajes, talleres, eventos, kits,
  "Arma tu kit" y temporadas (Navidad viene creada; puedes crear más). Al apagar una temporada se ocultan sus productos.
- **Kits** = productos marcados como kit (Admin → Productos y kits). Cada artículo tiene botón de activar/desactivar y
  campo "Temporada".
- **Eventos**: calendario mensual; al pasar el cursor por un día se ve el flyer (en celular, al tocar).
- **Talleres**: inscripción con pago mínimo del 50% (configurable por taller, nunca menos de 50%), cupos con reserva de
  30 minutos, saldo registrable desde el admin.
- **Arma tu kit**: ahora es una ventana emergente dentro de la tienda (`/botiquin` redirige).
- **Masajes**: política de 24 horas (solo reprogramación, sin devolución), aceptada antes de pagar y exigida en el servidor.
- Se quitó INVIMA del sitio y de los correos, y el pago contraentrega.
- **Cotización para empresas**: se mantiene y ahora incluye talleres.

## Tipografía y contenido (segunda ronda)
- **Fuente de toda la web: Patrick Hand** (instalada localmente con `@fontsource/patrick-hand`, sin Google Fonts).
  Es la más cercana al flyer "Inicia tu ritual con esta frase" (se comparó con Delius, Mali, Gochi Hand y otras).
  Solo existe en un peso, por eso se desactivó el "negrita falso" (`font-synthesis: none`) y la jerarquía se hace con
  tamaño, color y espaciado. Para cambiar de fuente: `src/index.css` (variable `--font-marca`) y `tailwind.config.js`.
- **Contenido oficial** (PDF "CONTENIDO SECCIONES") colocado en `Nosotros`, `Masajes` (`/citas`) y `Talleres`,
  con piezas compartidas en `src/components/ui/Seccion.jsx`.

## Tercera ronda: sin cuentas, carrusel, destacados y diseño limpio
**Base de datos:** correr también `backend/sql/mejoras-v5.sql` (después de v4; se puede repetir).

- **Sin login para clientes.** Se quitaron login, registro, verificación de correo, OTP/SMS y Google. El correo es solo un dato
  del pago (y la confirmación llega ahí). El único login que existe es el de administración en `/admin`.
  - Carrito en el navegador; el servidor valida precios y stock (`POST /api/carrito/validar`) y **nunca confía en el precio que manda el navegador**.
  - Checkout como invitada: nombre, correo, celular y dirección. Casilla opcional para recibir novedades por correo.
  - **Seguir mi pedido** (`/pedido`): número de pedido + correo.
  - **Citas**: el correo de confirmación trae un enlace privado (`/cita/<código>`) para ver y reprogramar (regla de 24 h).
  - Admin: "Usuarios" ahora es **Clientes** (quienes han comprado) y en Pedidos se ve el celular y la dirección de envío.
- **Carrusel de portada** (Admin → Carrusel): imágenes con título, texto y botón opcionales; avance automático, flechas, puntos y deslizar en celular.
- **Destacados de la semana y promociones** (Admin → Destacados y promos): estrella para destacar y % de descuento para promocionar.
  La portada muestra "Destacados de la semana" y "En promoción". El descuento ahora **sí se cobra** (antes se mostraba pero se cobraba el precio completo).
- **Diseño más limpio**: menú con logo centrado, enlaces a los lados y banda beige con el título de cada página; tienda con una sola fila de
  filtros y cuadrícula simple; portada, pie de página y carrito con mucho menos contenido. Se quitó el botón flotante de cotización
  (sigue en Servicios, pie de página y Contacto). Se conservan las hojas que caen al navegar y el efecto de gota.
- **Contacto** (`/contacto`) con WhatsApp, correo e Instagram.

**Pendiente / a tener en cuenta**
- Ya no se pueden escribir reseñas nuevas (antes exigían cuenta); las existentes se siguen mostrando.
- Pagos: el webhook ahora valida el monto, descuenta stock en una transacción y no se repite si Wompi reenvía el evento.

## Correcciones hechas de paso
- Webhook de Wompi: la firma se buscaba en el lugar equivocado del evento (debe leerse desde `data`).
- `actualizarProducto`: lista blanca de columnas (antes el SQL se armaba con las llaves del body).
- Subida de imágenes: solo JPG/PNG/WEBP/GIF (se bloquea SVG).
- Citas: hora de Colombia, y se valida que el horario sea futuro y esté dentro del horario de atención.
- Correos: se escapa el texto del usuario (evita inyección de HTML).
- Login de admin con límite de intentos.
