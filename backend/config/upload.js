const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

// Carpeta de subidas: se crea sola si no existe (multer no lo hace cuando el destino es una función).
const DIR = path.join(__dirname, '../uploads');
fs.mkdirSync(DIR, { recursive: true });

// Solo se aceptan estas extensiones, y la extension final del archivo se
// decide aqui (no se confia en el nombre que manda el cliente). SVG queda
// fuera a proposito: puede llevar scripts.
const EXT_PERMITIDAS = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
const MAX_MB = 10;

// ── Dónde se guardan las imágenes ─────────────────────────────────────────────
// En Render el disco se BORRA en cada despliegue/reinicio, así que las fotos subidas a /uploads desaparecen.
// Con las variables de Cloudinary configuradas, las fotos se guardan en la nube (gratis) y en la base de datos
// queda la URL completa (https://res.cloudinary.com/...). Sin esas variables (desarrollo local) se usa el disco.
function credencialesCloudinary() {
  if (process.env.CLOUDINARY_URL) {                       // cloudinary://API_KEY:API_SECRET@CLOUD_NAME
    try {
      const u = new URL(process.env.CLOUDINARY_URL);
      return { cloud: u.hostname, key: decodeURIComponent(u.username), secret: decodeURIComponent(u.password) };
    } catch { /* se ignora y se prueba con las variables sueltas */ }
  }
  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = process.env;
  return cloud && key && secret ? { cloud, key, secret } : null;
}
const CLOUD = credencialesCloudinary();
const API_BASE = process.env.CLOUDINARY_API_BASE || 'https://api.cloudinary.com/v1_1';

// Motor de almacenamiento de multer que sube el archivo a Cloudinary (sin dependencias nuevas: usa fetch de Node 18+).
const storageNube = {
  _handleFile(req, file, cb) {
    const trozos = [];
    file.stream.on('data', (t) => trozos.push(t));
    file.stream.on('error', cb);
    file.stream.on('end', async () => {
      try {
        const buffer = Buffer.concat(trozos);
        const timestamp = String(Math.floor(Date.now() / 1000));
        const folder = process.env.CLOUDINARY_FOLDER || 'yerbateras';
        const public_id = `${file.fieldname}_${Date.now()}_${Math.round(Math.random() * 1e6)}`;
        // Firma: parámetros en orden alfabético + secreto, en SHA-1.
        const firmado = `folder=${folder}&public_id=${public_id}&timestamp=${timestamp}`;
        const signature = crypto.createHash('sha1').update(firmado + CLOUD.secret).digest('hex');

        const form = new FormData();
        form.append('file', new Blob([buffer], { type: file.mimetype }), public_id);
        form.append('api_key', CLOUD.key);
        form.append('timestamp', timestamp);
        form.append('folder', folder);
        form.append('public_id', public_id);
        form.append('signature', signature);

        const resp = await fetch(`${API_BASE}/${CLOUD.cloud}/image/upload`, { method: 'POST', body: form });
        const datos = await resp.json().catch(() => ({}));
        if (!resp.ok || !datos.secure_url) {
          const motivo = datos?.error?.message || `HTTP ${resp.status}`;
          console.error('[Cloudinary] No se pudo subir la imagen:', motivo);
          return cb(new Error(`No se pudo guardar la imagen en la nube (${motivo}).`));
        }
        cb(null, { path: datos.secure_url, filename: datos.public_id, size: buffer.length });
      } catch (e) {
        console.error('[Cloudinary] Error subiendo la imagen:', e.message);
        cb(new Error('No se pudo guardar la imagen en la nube. Inténtalo de nuevo.'));
      }
    });
  },
  _removeFile(req, file, cb) { cb(null); },
};

const storageDisco = multer.diskStorage({
  destination: (req, file, cb) => cb(null, DIR),
  filename: (req, file, cb) => {
    const ext = EXT_PERMITIDAS[file.mimetype] || '.bin';
    cb(null, `${file.fieldname}_${Date.now()}_${Math.round(Math.random() * 1e6)}${ext}`);
  },
});

const storage = CLOUD ? storageNube : storageDisco;
console.log(CLOUD ? '[Uploads] Imágenes en Cloudinary' : '[Uploads] Imágenes en disco local (se pierden al redesplegar en Render)');

// Ruta que se guarda en la base de datos: URL completa (nube) o "/uploads/archivo" (disco).
const rutaArchivo = (file) => {
  if (!file) return null;
  return /^https?:\/\//i.test(file.path || '') ? file.path : `/uploads/${file.filename}`;
};

const upload = multer({
  storage,
  limits: { fileSize: MAX_MB * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (EXT_PERMITIDAS[file.mimetype]) return cb(null, true);
    const heic = /heic|heif/i.test(file.mimetype) || /\.(heic|heif)$/i.test(file.originalname);
    const err = new Error(heic
      ? 'Las fotos HEIC del iPhone no son compatibles. Conviértela a JPG o PNG (o envíatela por WhatsApp, que la convierte) e inténtalo de nuevo.'
      : 'Formato de imagen no permitido. Usa JPG, PNG, WEBP o GIF.');
    err.status = 400;
    cb(err);
  },
});

module.exports = { upload, MAX_MB, rutaArchivo };
