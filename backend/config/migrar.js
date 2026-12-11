const fs = require('fs');
const path = require('path');
const pool = require('./db');
const { explicarErrorDB } = require('./diagnostico-db');

// Al arrancar el servidor:
//   1) Comprueba que hay conexion con la base de datos y, si no, lo explica claro en los logs.
//   2) Si la base esta VACIA (p. ej. una recien creada porque la anterior vencio), crea todas las tablas.
//   3) Aplica las migraciones "seguras" (todo con IF NOT EXISTS / ON CONFLICT DO NOTHING).
// Para desactivarlo todo: AUTO_MIGRAR=false en las variables de entorno.
// Devuelve true si la base quedo lista, false si no se pudo.

// Esquema base, en el orden en que se creo el proyecto. Solo se usa si NO existe la tabla "usuarios".
const ESQUEMA_BASE = [
  'schema.sql', 'wompi.sql', 'citas.sql', 'citas-v2.sql', 'mejoras-v3.sql',
  'cotizaciones-y-pago-citas.sql', 'botiquin-y-lineas-cuidado.sql', 'mejoras-v4.sql', 'mejoras-v5.sql',
];
const MIGRACIONES = ['mejoras-v6.sql', 'mejoras-v7.sql', 'mejoras-v8.sql'];

const leer = (archivo) => fs.readFileSync(path.join(__dirname, '../sql', archivo), 'utf8');

// Si hay dos copias del servidor arrancando a la vez (despliegue sin cortes), solo una crea las tablas.
const crearEsquemaSiHaceFalta = async () => {
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock(727274)');
    const { rows } = await client.query("SELECT to_regclass('public.usuarios') AS t");
    if (rows[0].t) return;
    console.log('🆕 La base de datos está vacía: creando las tablas…');
    for (const archivo of ESQUEMA_BASE) {
      try {
        await client.query(leer(archivo));
      } catch (err) {
        throw new Error(`falló ${archivo}: ${err.message}`);
      }
    }
    console.log('🆕 Tablas creadas.');
  } finally {
    await client.query('SELECT pg_advisory_unlock(727274)').catch(() => {});
    client.release();
  }
};

const aplicarMigraciones = async () => {
  if (String(process.env.AUTO_MIGRAR).toLowerCase() === 'false') return false;

  try {
    await pool.query('SELECT 1');
  } catch (err) {
    console.error(`❌ No hay conexión con la base de datos: ${explicarErrorDB(err).texto}\n   (El servidor sigue encendido, pero nada que use la base de datos funcionará hasta que se corrija.)`);
    return false;
  }

  try {
    await crearEsquemaSiHaceFalta();
  } catch (err) {
    console.error(`❌ No se pudieron crear las tablas de una base vacía (${err.message}).\n   Créalas a mano con los archivos de backend/sql (ver CAMBIOS.md).`);
    return false;
  }

  for (const archivo of MIGRACIONES) {
    try {
      await pool.query(leer(archivo));
      console.log(`🗄️  Migración ${archivo} aplicada`);
    } catch (err) {
      // No se tumba el servidor: se avisa claro en los logs para correr el SQL a mano.
      console.error(`⚠️  No se pudo aplicar ${archivo} automáticamente: ${err.message}\n   Ejecútalo a mano: psql "$DATABASE_URL" -f sql/${archivo}`);
    }
  }
  return true;
};

module.exports = { aplicarMigraciones };
