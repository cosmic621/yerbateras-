#!/usr/bin/env node
// Diagnostica por que NO deja entrar a /admin ("Credenciales inválidas"), sin mostrar ninguna contraseña.
//
//   cd backend
//   node scripts/verificar-admin.js correo@ejemplo.com                  (revisa si la cuenta existe y es administradora)
//   node scripts/verificar-admin.js correo@ejemplo.com "Tu contraseña"  (además prueba si la contraseña coincide)
//
// Usa la base de datos de backend/.env. Para revisar la de Render, pon ahí DATABASE_URL (la "External Database URL").
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const bcrypt = require('bcryptjs');
const pool = require('../config/db');

const enmascarar = (e) => e.replace(/^(.).*(@.*)$/, '$1***$2');

(async () => {
  const [email, password] = process.argv.slice(2);
  if (!email) { console.error('Uso: node scripts/verificar-admin.js correo@ejemplo.com ["contraseña"]'); process.exit(1); }
  const destino = process.env.DATABASE_URL ? `DATABASE_URL (${new URL(process.env.DATABASE_URL).host})` : `${process.env.DB_HOST || 'localhost'} / ${process.env.DB_NAME || ''}`;
  console.log(`Base de datos revisada: ${destino}\n`);
  try {
    const { rows } = await pool.query(
      `SELECT u.email, u.activo, u.password_hash, r.nombre AS rol FROM usuarios u JOIN roles r ON r.id = u.rol_id WHERE LOWER(u.email) = LOWER($1)`, [email.trim()]);
    if (!rows.length) {
      const admins = (await pool.query(`SELECT u.email FROM usuarios u JOIN roles r ON r.id = u.rol_id WHERE r.nombre = 'admin'`)).rows;
      console.log('✘ No existe ninguna cuenta con ese correo en esta base de datos.');
      console.log(admins.length ? `  Administradores que sí existen: ${admins.map(a => enmascarar(a.email)).join(', ')}` : '  No hay NINGÚN administrador en esta base de datos.');
      console.log('  → Créalo con:  node scripts/crear-admin.js correo "Tu Nombre" "UnaContraseñaLarga"');
      console.log('    (o pon ADMIN_EMAIL y ADMIN_PASSWORD en las variables de entorno de Render y vuelve a desplegar)');
      process.exit(2);
    }
    const u = rows[0];
    const esAdmin = u.rol === 'admin';
    console.log(`✔ La cuenta existe (${u.email}).`);
    console.log(esAdmin ? '✔ Tiene rol de administrador.' : `✘ Su rol es "${u.rol}", no administrador. → vuelve a correr crear-admin.js con ese correo.`);
    console.log(u.activo ? '✔ Está activa.' : '✘ Está desactivada. → vuelve a correr crear-admin.js con ese correo.');
    const cuentaOk = esAdmin && u.activo;
    if (password === undefined) {
      console.log('\n(Agrega la contraseña como segundo dato para comprobar si coincide.)');
      process.exit(cuentaOk ? 0 : 2);
    }
    if (!u.password_hash) { console.log('✘ Esta cuenta no tiene contraseña guardada. → corre crear-admin.js.'); process.exit(2); }
    const coincide = await bcrypt.compare(password, u.password_hash);
    if (!coincide) console.log('✘ La contraseña NO coincide con la guardada. → fija una nueva con crear-admin.js.');
    else if (cuentaOk) console.log('✔ La contraseña COINCIDE: todo está bien en la base de datos. Si aún no entra, revisa que el frontend apunte a este backend (VITE_API_URL) y que el backend de Render use esta misma base de datos.');
    else console.log('✔ La contraseña coincide, pero la cuenta no puede entrar por lo anterior.');
    process.exit(coincide && cuentaOk ? 0 : 2);
  } catch (err) {
    console.error('No se pudo consultar la base de datos:', err.message);
    process.exit(1);
  }
})();
