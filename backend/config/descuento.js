const pool = require('./db');

// Descuento automatico por compra: un porcentaje sobre el total de los PRODUCTOS del carrito (el envio no cuenta).
// Se configura desde Admin → Cupones → "Descuento por compra".
const POR_DEFECTO = { activo: true, porcentaje: 5, minimo: 0 };

const leerDescuentoCompra = async (db = pool) => {
  const { rows } = await db.query(
    `SELECT clave, valor FROM configuracion_tienda
     WHERE clave IN ('descuento_compra_activo','descuento_compra_porcentaje','descuento_compra_minimo')`
  );
  const c = Object.fromEntries(rows.map(r => [r.clave, r.valor]));
  const pct = Number(c.descuento_compra_porcentaje);
  const min = Number(c.descuento_compra_minimo);
  return {
    activo: c.descuento_compra_activo === undefined ? POR_DEFECTO.activo : String(c.descuento_compra_activo).toLowerCase() === 'true',
    porcentaje: c.descuento_compra_porcentaje !== undefined && Number.isFinite(pct) && pct >= 0 && pct <= 90 ? pct : POR_DEFECTO.porcentaje,
    minimo: c.descuento_compra_minimo !== undefined && Number.isFinite(min) && min >= 0 ? Math.round(min) : POR_DEFECTO.minimo,
  };
};

// → { porcentaje, monto }  (monto = 0 si no aplica). El mismo calculo esta en el frontend (utils/descuento.js).
const calcularDescuentoCompra = (reglas, subtotal) => {
  if (!reglas.activo || !(reglas.porcentaje > 0) || subtotal <= 0 || subtotal < reglas.minimo) return { porcentaje: 0, monto: 0 };
  return { porcentaje: reglas.porcentaje, monto: Math.min(Math.round(subtotal * reglas.porcentaje / 100), subtotal) };
};

module.exports = { leerDescuentoCompra, calcularDescuentoCompra, POR_DEFECTO };
