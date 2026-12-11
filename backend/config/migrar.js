const fs = require('fs');
const path = require('path');
const pool = require('./db');

// Aplica al arrancar las migraciones "seguras" (todo con IF NOT EXISTS / ON CONFLICT DO NOTHING),
// para que un despliegue nuevo (por ejemplo en Render) no se quede sin las columnas que el codigo espera.
// Para desactivarlo: AUTO_MIGRAR=false en las variables de entorno.
const MIGRACIONES = ['mejoras-v6.sql', 'mejoras-v7.sql', 'mejoras-v8.sql'];

const aplicarMigraciones = async () => {
  if (String(process.env.AUTO_MIGRAR).toLowerCase() === 'false') return;
  for (const archivo of MIGRACIONES) {
    try {
      const sql = fs.readFileSync(path.join(__dirname, '../sql', archivo), 'utf8');
      await pool.query(sql);
      console.log(`🗄️  Migración ${archivo} aplicada`);
    } catch (err) {
      // No se tumba el servidor: se avisa claro en los logs para correr el SQL a mano.
      console.error(`⚠️  No se pudo aplicar ${archivo} automáticamente: ${err.message}\n   Ejecútalo a mano: psql "$DATABASE_URL" -f sql/${archivo}`);
    }
  }
};

module.exports = { aplicarMigraciones };
