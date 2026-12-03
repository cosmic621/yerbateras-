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

// ─── ADMIN: datos del remitente que salen en las etiquetas ────
const CLAVES_REMITENTE = { nombre: ['remitente_nombre', 120], direccion: ['remitente_direccion', 200], ciudad: ['remitente_ciudad', 120], telefono: ['remitente_telefono', 40] };

exports.obtenerRemitente = async (req, res) => {
  try {
    const { rows } = await pool.query("SELECT clave, valor FROM configuracion_tienda WHERE clave LIKE 'remitente\_%'");
    const c = Object.fromEntries(rows.map(r => [r.clave, r.valor]));
    const remitente = Object.fromEntries(Object.entries(CLAVES_REMITENTE).map(([k, [clave]]) => [k, c[clave] ?? '']));
    res.json({ ok: true, remitente });
  } catch (err) {
    console.error('Error obtenerRemitente:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al obtener el remitente' });
  }
};

exports.guardarRemitente = async (req, res) => {
  try {
    for (const [k, [clave, max]] of Object.entries(CLAVES_REMITENTE)) {
      if (!Object.prototype.hasOwnProperty.call(req.body || {}, k)) continue;
      const valor = String(req.body[k] ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
      await pool.query(
        `INSERT INTO configuracion_tienda (clave, valor) VALUES ($1,$2)
         ON CONFLICT (clave) DO UPDATE SET valor = $2, actualizado_en = NOW()`, [clave, valor]);
    }
    res.json({ ok: true, mensaje: 'Datos del remitente guardados' });
  } catch (err) {
    console.error('Error guardarRemitente:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al guardar el remitente' });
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
