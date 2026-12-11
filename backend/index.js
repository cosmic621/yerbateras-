if (process.env.NODE_ENV !== 'production') {
  require('dotenv').config();
}
const express = require('express');
const cors    = require('cors');
const path    = require('path');

const authRoutes     = require('./routes/auth.routes');
const productosRoutes = require('./routes/productos.routes');
const carritoRoutes  = require('./routes/carrito.routes');
const pedidosRoutes  = require('./routes/pedidos.routes');
const pagosRoutes    = require('./routes/pagos.routes');
const adminRoutes    = require('./routes/admin.routes');
const tiendaRoutes   = require('./routes/tienda.routes');
const reportesRoutes = require('./routes/reportes.routes');
const citasRoutes    = require('./routes/citas.routes');
const newsletterRoutes = require('./routes/newsletter.routes');
const cotizacionesRoutes = require('./routes/cotizaciones.routes');
const botiquinRoutes = require('./routes/botiquin.routes');
const talleresRoutes = require('./routes/talleres.routes');
const eventosRoutes  = require('./routes/eventos.routes');
const { aplicarMigraciones } = require('./config/migrar');
const { asegurarAdminInicial } = require('./config/admin-inicial');
const { explicarErrorDB } = require('./config/diagnostico-db');
const pool = require('./config/db');

const app  = express();

// En produccion (Render, etc.) el servidor esta detras de un proxy: sin esto todos los visitantes parecen tener la misma IP
// y el limitador de intentos (login de admin, consulta de pedidos) bloquearia a todos a la vez.
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;

// Origenes que pueden usar el API. CLIENT_URL admite varios separados por coma
// (ej. https://tienda.com,https://www.tienda.com). Se ignora la "/" final, error muy comun al copiar la URL.
// Fuera de produccion tambien se acepta cualquier puerto de localhost (Vite cambia a 5174, 5175... si el 5173 esta ocupado).
const origenesPermitidos = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',').map(o => o.trim().replace(/\/+$/, '')).filter(Boolean);
const esLocalhost = (o) => /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(o);

app.use(cors({
  origin: (origin, cb) => {
    const permitido = !origin || origenesPermitidos.includes(origin)
      || (process.env.NODE_ENV !== 'production' && esLocalhost(origin));
    cb(null, permitido);
  },
  credentials: true,
  methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization'],
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.use('/api/auth',      authRoutes);
app.use('/api/productos', productosRoutes);
app.use('/api/carrito',   carritoRoutes);
app.use('/api/pedidos',   pedidosRoutes);
app.use('/api/pagos',     pagosRoutes);
app.use('/api/admin',     adminRoutes);
app.use('/api/tienda',    tiendaRoutes);
app.use('/api/admin/reportes', reportesRoutes);
app.use('/api/citas',     citasRoutes);
app.use('/api/newsletter', newsletterRoutes);
app.use('/api/cotizaciones', cotizacionesRoutes);
app.use('/api/botiquin', botiquinRoutes);
app.use('/api/talleres', talleresRoutes);
app.use('/api/eventos',  eventosRoutes);

app.get('/health', (req, res) =>
  res.json({ status:'ok', service:'Yerbateras API', ts: new Date() })
);

// Para comprobar desde el navegador que el servidor SÍ llega a su base de datos: https://TU-BACKEND.onrender.com/health/db
app.get('/health/db', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, base_de_datos: 'conectada' });
  } catch (err) {
    const d = explicarErrorDB(err);
    res.status(503).json({ ok: false, base_de_datos: 'sin conexión', problema: d.codigo, ayuda: d.texto });
  }
});

app.use((err, req, res, next) => {
  // Errores de subida de archivos: mensajes claros en español
  if (err.name === 'MulterError') {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? 'La imagen pesa demasiado (máximo 10 MB). Redúcela o expórtala en menor calidad.'
      : err.code === 'LIMIT_UNEXPECTED_FILE' ? 'El archivo se envió en un campo que no corresponde.'
      : 'No se pudo subir el archivo.';
    return res.status(400).json({ ok: false, mensaje: msg });
  }
  console.error('Error:', err.stack);
  res.status(err.status || 500).json({ ok:false, mensaje: err.message || 'Error interno' });
});

// Primero se aplican las migraciones seguras (columnas nuevas) y luego se atiende el trafico.
aplicarMigraciones().then((lista) => (lista ? asegurarAdminInicial() : null)).catch(() => {}).finally(() =>
  app.listen(PORT, () =>
    console.log(`🌿 Yerbateras API corriendo en http://localhost:${PORT}`)
  )
);

module.exports = app;
