const express = require('express');
const pool = require('../config/db');
const { limitarIntentos } = require('../middlewares/limitador');

const router = express.Router();

const PASOS = ['pagado', 'preparando', 'enviado', 'entregado'];
// Formato del numero de pedido: YRB-2026-000001
const ES_NUMERO_PEDIDO = /^YRB-\d{4}-\d+$/;
const normalizarGuia = (t) => String(t || '').toUpperCase().replace(/[\s-]/g, '');

// GET /api/pedidos/seguimiento?numero=<pedido o guia>&email=cliente@correo.com
//
//  · Con NUMERO DE PEDIDO se exige tambien el correo (el numero es consecutivo y se podria adivinar):
//    muestra el detalle completo.
//  · Con NUMERO DE GUIA el correo es opcional:
//      - sin correo → solo el estado del envio (transportadora, guia y fechas). Nada de datos personales.
//      - con el correo de la compra → detalle completo (productos, total y direccion).
//    Si se escribe un correo que no corresponde, se responde "no encontrado" (no se filtra nada).
router.get('/seguimiento', limitarIntentos({ max: 15 }), async (req, res) => {
  const codigo = String(req.query.numero || req.query.guia || '').trim().toUpperCase();
  const email = String(req.query.email || '').trim().toLowerCase();
  const falla = () => { res.locals.falloLogin?.(); return res.status(404).json({ ok: false, mensaje: 'No encontramos un pedido con esos datos' }); };
  if (!codigo || codigo.length > 80) return falla();

  const esPedido = ES_NUMERO_PEDIDO.test(codigo);
  if (esPedido && !email) return falla();

  try {
    const cols = `id, numero_pedido, estado, subtotal, descuento, descuento_auto_pct, costo_envio, total, creado_en,
                  nombre_cliente, direccion_envio, ciudad_envio, departamento_envio, email_cliente,
                  transportadora, numero_guia, url_rastreo, enviado_en, entregado_en`;
    const { rows } = esPedido
      ? await pool.query(`SELECT ${cols} FROM pedidos WHERE numero_pedido = $1 AND LOWER(email_cliente) = $2`, [codigo, email])
      : await pool.query(
          `SELECT ${cols} FROM pedidos
           WHERE numero_guia IS NOT NULL AND UPPER(REGEXP_REPLACE(numero_guia, '[\\s-]', '', 'g')) = $1
           ORDER BY creado_en DESC LIMIT 1`,
          [normalizarGuia(codigo)]
        );
    const p = rows[0];
    if (!p) return falla();
    const coincideCorreo = !!email && (p.email_cliente || '').toLowerCase() === email;
    if (email && !coincideCorreo) return falla();

    // Linea de tiempo: la primera vez que el pedido llego a cada paso
    const hist = (await pool.query(
      'SELECT estado, MIN(creado_en) AS fecha FROM pedido_historial WHERE pedido_id = $1 AND estado = ANY($2) GROUP BY estado', [p.id, PASOS]
    )).rows;
    const fechaDe = (estado) => hist.find(h => h.estado === estado)?.fecha
      || (estado === 'enviado' ? p.enviado_en : estado === 'entregado' ? p.entregado_en : null) || null;
    const linea_tiempo = PASOS.map(estado => ({ estado, fecha: fechaDe(estado) }));

    const envio = { estado: p.estado, transportadora: p.transportadora, numero_guia: p.numero_guia, url_rastreo: p.url_rastreo, linea_tiempo };

    if (!coincideCorreo) {
      // Solo por guia: unicamente el estado del envio
      return res.json({ ok: true, pedido: { acceso: 'basico', ...envio } });
    }
    const items = await pool.query(
      'SELECT nombre_producto AS nombre, imagen_producto AS imagen, cantidad, precio_unitario, subtotal FROM pedido_items WHERE pedido_id = $1 ORDER BY id', [p.id]
    );
    res.json({
      ok: true,
      pedido: {
        acceso: 'completo', ...envio,
        numero_pedido: p.numero_pedido, subtotal: p.subtotal, descuento: p.descuento, descuento_auto_pct: p.descuento_auto_pct, costo_envio: p.costo_envio, total: p.total, creado_en: p.creado_en,
        nombre_cliente: p.nombre_cliente, direccion_envio: p.direccion_envio, ciudad_envio: p.ciudad_envio, departamento_envio: p.departamento_envio,
        items: items.rows,
      },
    });
  } catch (err) {
    console.error('Error seguimiento pedido:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al consultar el pedido' });
  }
});

module.exports = router;
