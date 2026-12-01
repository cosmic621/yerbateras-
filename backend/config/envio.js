const pool = require('./db');

// Reglas de envío configurables desde Admin → Envíos (tabla configuracion_tienda).
// Los valores por defecto son los que antes estaban fijos en el código.
const POR_DEFECTO = { activo: true, desde: 150000, costo: 10000, hasta: null };

const hoyBogota = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date()); // AAAA-MM-DD

const aNumero = (v, def) => { const n = Number(v); return v !== null && v !== undefined && v !== '' && Number.isFinite(n) && n >= 0 ? Math.round(n) : def; };

const leerReglasEnvio = async (db = pool) => {
  const { rows } = await db.query(
    `SELECT clave, valor FROM configuracion_tienda
     WHERE clave IN ('envio_gratis_activo','envio_gratis_desde','costo_envio_base','envio_gratis_hasta')`
  );
  const c = Object.fromEntries(rows.map(r => [r.clave, r.valor]));
  const hasta = /^\d{4}-\d{2}-\d{2}$/.test(c.envio_gratis_hasta || '') ? c.envio_gratis_hasta : null;
  return {
    activo: c.envio_gratis_activo === undefined ? POR_DEFECTO.activo : String(c.envio_gratis_activo).toLowerCase() === 'true',
    desde: aNumero(c.envio_gratis_desde, POR_DEFECTO.desde),
    costo: aNumero(c.costo_envio_base, POR_DEFECTO.costo),
    hasta,
  };
};

// ¿Está vigente el envío gratis hoy? (activado y sin fecha límite vencida)
const gratisVigente = (reglas) => reglas.activo && (!reglas.hasta || hoyBogota() <= reglas.hasta);

// Calcula el envío de un subtotal (antes de descuentos)
const calcularEnvio = (reglas, subtotal) => {
  const vigente = gratisVigente(reglas);
  const gratis = vigente && subtotal >= reglas.desde;
  return {
    costo: gratis ? 0 : reglas.costo,
    gratis,
    falta: vigente && !gratis ? Math.max(reglas.desde - subtotal, 0) : 0,
  };
};

// Lo que el navegador necesita para mostrar el envío (el servidor siempre recalcula al cobrar)
const reglasPublicas = (reglas) => ({
  gratis_vigente: gratisVigente(reglas),
  desde: reglas.desde,
  costo: reglas.costo,
  hasta: reglas.hasta,
});

module.exports = { leerReglasEnvio, calcularEnvio, gratisVigente, reglasPublicas, POR_DEFECTO };
