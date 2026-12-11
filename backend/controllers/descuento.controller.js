const pool = require('../config/db');
const { leerDescuentoCompra } = require('../config/descuento');

// ─── PUBLICO: GET /api/tienda/descuento-compra ──────────────
exports.obtenerDescuentoPublico = async (req, res) => {
  try {
    const d = await leerDescuentoCompra();
    res.json({ ok: true, descuento: { activo: d.activo && d.porcentaje > 0, porcentaje: d.porcentaje, minimo: d.minimo } });
  } catch (err) {
    console.error('Error obtenerDescuentoPublico:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al obtener el descuento' });
  }
};

// ─── ADMIN: GET /api/admin/descuento-compra ─────────────────
exports.obtenerDescuentoAdmin = async (req, res) => {
  try {
    res.json({ ok: true, descuento: await leerDescuentoCompra() });
  } catch (err) {
    console.error('Error obtenerDescuentoAdmin:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al obtener la configuración' });
  }
};

// ─── ADMIN: PUT /api/admin/descuento-compra  { activo, porcentaje, minimo } ─
exports.guardarDescuentoAdmin = async (req, res) => {
  const { activo, porcentaje, minimo } = req.body || {};
  const pct = Number(porcentaje);
  const min = Number(minimo);
  if (typeof activo !== 'boolean') return res.status(400).json({ ok: false, mensaje: 'Indica si el descuento está activado' });
  if (porcentaje === '' || porcentaje == null || !Number.isFinite(pct) || pct <= 0 || pct > 90) {
    return res.status(400).json({ ok: false, mensaje: 'El porcentaje debe ser un número mayor que 0 y hasta 90' });
  }
  if (minimo === '' || minimo == null || !Number.isInteger(min) || min < 0 || min > 100000000) {
    return res.status(400).json({ ok: false, mensaje: 'La compra mínima debe ser un número entero (0 = todas las compras)' });
  }
  const pctFinal = Math.round(pct * 100) / 100;   // hasta 2 decimales
  try {
    const guardar = (clave, valor) => pool.query(
      `INSERT INTO configuracion_tienda (clave, valor) VALUES ($1,$2)
       ON CONFLICT (clave) DO UPDATE SET valor = $2, actualizado_en = NOW()`, [clave, String(valor)]);
    await guardar('descuento_compra_activo', activo);
    await guardar('descuento_compra_porcentaje', pctFinal);
    await guardar('descuento_compra_minimo', min);
    res.json({ ok: true, mensaje: 'Descuento por compra guardado', descuento: await leerDescuentoCompra() });
  } catch (err) {
    console.error('Error guardarDescuentoAdmin:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al guardar el descuento' });
  }
};
