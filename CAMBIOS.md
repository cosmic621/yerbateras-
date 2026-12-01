# Cambios de esta versión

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

## Navbar con logo y nombre
- Se unió la versión con logo (`logo.png`, `favicon.png`, `apple-touch-icon.png`) con la versión base; también acepta `logo.svg` si lo agregas.
- El centro del menú muestra el logo y debajo el nombre YERBATERAS (antes el nombre solo salía si faltaba el logo).
- La barra pasó a 84 px (celular) / 100 px (computador) y el contenido de la página se desplaza igual en `App.jsx` (`pt-[84px] xl:pt-[100px]`).
- Un poco más de espacio entre los enlaces del menú en pantallas grandes.

## Imágenes que no se perdían en Render → ahora se guardan en Cloudinary
- **Causa**: las fotos se guardaban en `backend/uploads` y el disco de Render se borra en cada despliegue o reinicio; la base de datos conservaba la ruta pero el archivo ya no existía.
- **Solución**: con la variable `CLOUDINARY_URL` en Render, productos, carrusel, eventos y talleres suben la foto a Cloudinary y se guarda la URL completa. Sin la variable (local) funciona como antes, en disco.
- No requiere dependencias nuevas. Las fotos que ya se perdieron hay que volver a subirlas una vez (Admin → editar producto / carrusel).
