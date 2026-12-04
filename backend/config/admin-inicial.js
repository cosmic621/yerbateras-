const bcrypt = require('bcryptjs');
const pool = require('./db');

// Crea el administrador al arrancar el servidor, para quien no puede usar la terminal (por ejemplo, en Render).
//
//   ADMIN_EMAIL=correo@ejemplo.com
//   ADMIN_PASSWORD=UnaContraseñaLarga        (mínimo 10 caracteres)
//   ADMIN_NOMBRE=Tu Nombre                   (opcional)
//   ADMIN_RESET=true                         (opcional: cambia la contraseña de una cuenta que ya existe)
//
//  · Si esa cuenta NO existe, se crea como administrador.
//  · Si ya existe y es administradora, no se toca nada (la contraseña no se cambia en cada reinicio),
//    a menos que pongas ADMIN_RESET=true.
//  Cuando ya puedas entrar, borra ADMIN_PASSWORD (y ADMIN_RESET) de las variables de entorno: no hace falta dejarla guardada.
const asegurarAdminInicial = async () => {
  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email && !password) return;                       // no se pidió nada
  if (!email || !password) { console.error('⚠️  Para crear el administrador hacen falta ADMIN_EMAIL y ADMIN_PASSWORD.'); return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { console.error('⚠️  ADMIN_EMAIL no es un correo válido.'); return; }
  if (password.length < 10) { console.error('⚠️  ADMIN_PASSWORD debe tener al menos 10 caracteres.'); return; }

  try {
    const rol = (await pool.query("SELECT id FROM roles WHERE nombre = 'admin'")).rows[0];
    if (!rol) { console.error("⚠️  No existe el rol 'admin': falta correr sql/schema.sql en esta base de datos."); return; }

    const previo = (await pool.query(
      `SELECT u.id, u.activo, u.rol_id FROM usuarios u WHERE LOWER(u.email) = $1 LIMIT 1`, [email]
    )).rows[0];
    const reset = String(process.env.ADMIN_RESET).toLowerCase() === 'true';

    if (previo && previo.rol_id === rol.id && previo.activo && !reset) {
      console.log(`👤 El administrador ${email} ya existe (no se cambió nada).`);
      return;
    }
    const hash = await bcrypt.hash(password, 12);
    if (previo) {
      await pool.query(
        'UPDATE usuarios SET email = $1, password_hash = $2, rol_id = $3, verificado = TRUE, activo = TRUE WHERE id = $4',
        [email, hash, rol.id, previo.id]
      );
      console.log(`👤 Administrador ${email} actualizado. Ya puedes entrar en /admin. Borra ADMIN_PASSWORD y ADMIN_RESET de las variables de entorno.`);
    } else {
      await pool.query(
        `INSERT INTO usuarios (nombre, email, password_hash, rol_id, verificado, activo, proveedor_auth)
         VALUES ($1, $2, $3, $4, TRUE, TRUE, 'email')`,
        [String(process.env.ADMIN_NOMBRE || 'Administrador').trim().slice(0, 100), email, hash, rol.id]
      );
      console.log(`👤 Administrador ${email} creado. Ya puedes entrar en /admin. Borra ADMIN_PASSWORD de las variables de entorno.`);
    }
  } catch (err) {
    console.error('⚠️  No se pudo crear el administrador automáticamente:', err.message);
  }
};

module.exports = { asegurarAdminInicial };
