const pool = require('../config/db');
const { leerReglasEnvio, reglasPublicas } = require('../config/envio');

// ─── PUBLICO: GET /api/tienda/envio ─────────────────────────
exports.obtenerEnvioPublico = async (req, res) => {
  try {
    res.json({ ok: true, envio: reglasPublicas(await leerReglasEnvio()) });
  } catch (err) {
    console.error('Error obtenerEnvioPublico:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al obtener el envío' });
  }
};

// ─── ADMIN: GET /api/admin/envio ────────────────────────────
exports.obtenerEnvioAdmin = async (req, res) => {
  try {
    res.json({ ok: true, envio: await leerReglasEnvio() });
  } catch (err) {
    console.error('Error obtenerEnvioAdmin:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al obtener la configuración de envíos' });
  }
};

// ─── ADMIN: PUT /api/admin/envio  { activo, desde, costo, hasta } ───────
exports.guardarEnvioAdmin = async (req, res) => {
  const { activo, desde, costo, hasta } = req.body;
  const entero = (v) => (v !== '' && v !== null && v !== undefined && Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 100000000 ? Number(v) : null);
  const d = entero(desde);
  const c = entero(costo);
  if (typeof activo !== 'boolean') return res.status(400).json({ ok: false, mensaje: 'Indica si el envío gratis está activado' });
  if (d === null) return res.status(400).json({ ok: false, mensaje: 'El monto mínimo debe ser un número entero (0 = todas las compras)' });
  if (c === null) return res.status(400).json({ ok: false, mensaje: 'El costo de envío debe ser un número entero' });
  const fin = hasta ? String(hasta) : '';
  if (fin && (!/^\d{4}-\d{2}-\d{2}$/.test(fin) || Number.isNaN(Date.parse(fin)))) {
    return res.status(400).json({ ok: false, mensaje: 'La fecha límite no es válida' });
  }
  try {
    const guardar = (clave, valor) => pool.query(
      `INSERT INTO configuracion_tienda (clave, valor) VALUES ($1,$2)
       ON CONFLICT (clave) DO UPDATE SET valor = $2, actualizado_en = NOW()`, [clave, String(valor)]);
    await guardar('envio_gratis_activo', activo);
    await guardar('envio_gratis_desde', d);
    await guardar('costo_envio_base', c);
    await guardar('envio_gratis_hasta', fin);
    res.json({ ok: true, mensaje: 'Configuración de envíos guardada', envio: await leerReglasEnvio() });
  } catch (err) {
    console.error('Error guardarEnvioAdmin:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al guardar la configuración de envíos' });
  }
};
