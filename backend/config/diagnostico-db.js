// Traduce un error de conexion a PostgreSQL a una explicacion clara y que hacer. No incluye direcciones ni claves.
const explicarErrorDB = (err) => {
  const code = String(err?.code || '');
  const msg = String(err?.message || '');

  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN' || /getaddrinfo/i.test(msg)) {
    return { codigo: 'no_se_encuentra',
      texto: 'No se encuentra la dirección de la base de datos. Revisa DATABASE_URL en las variables de entorno de Render. ' +
             'Si la dirección empieza por "dpg-" y NO termina en ".render.com", es la dirección INTERNA de Render: solo funciona si la base de datos todavía existe ' +
             'y está en la MISMA región que este servicio. Si la base venció o la recreaste, tiene otra dirección: copia de nuevo la "Internal Database URL" ' +
             '(o la "External Database URL") desde Render → tu base de datos → Connections, y pégala en DATABASE_URL.' };
  }
  if (code === 'ECONNREFUSED') {
    return { codigo: 'rechazada', texto: 'La base de datos rechazó la conexión. Revisa que esté encendida (no suspendida) y que el puerto de DATABASE_URL sea el correcto.' };
  }
  if (code === 'ETIMEDOUT' || code === 'ECONNRESET' || /timeout|timed out/i.test(msg)) {
    return { codigo: 'sin_respuesta', texto: 'La base de datos no responde a tiempo. Si usas la "External Database URL", revisa que la base no tenga restringidas las IP permitidas (Allow list).' };
  }
  if (code === '28P01' || code === '28000' || /password authentication failed/i.test(msg)) {
    return { codigo: 'clave_incorrecta', texto: 'El usuario o la contraseña de DATABASE_URL son incorrectos. Copia la dirección completa otra vez desde Render.' };
  }
  if (code === '3D000' || /database ".*" does not exist/i.test(msg)) {
    return { codigo: 'base_inexistente', texto: 'La base de datos indicada al final de DATABASE_URL no existe. Revisa el nombre.' };
  }
  if (/ssl/i.test(msg)) {
    return { codigo: 'ssl', texto: 'Hubo un problema de seguridad (SSL) al conectar con la base de datos.' };
  }
  return { codigo: 'desconocido', texto: `No se pudo conectar con la base de datos: ${msg}` };
};

module.exports = { explicarErrorDB };
