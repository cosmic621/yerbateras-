const pool = require('../config/db');

const { rutaArchivo } = require('../config/upload');
const COLS = 'id, titulo, subtitulo, boton_texto, boton_url, imagen_url, orden, activo, pos_x, pos_y, zoom, ajuste';
const vacio = (v) => (v === undefined || v === null || v === '' ? null : v);

// ─── Encuadre de la imagen (lo que el admin ajusta antes de subirla) ───
// pos_x / pos_y: 0-100 (50 = centro) · zoom: 1 a 3 · ajuste: 'cubrir' | 'completa'
const acotar = (v, min, max) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null; };
const encuadre = (b) => ({
  pos_x:  vacio(b.pos_x)  === null ? null : Math.round(acotar(b.pos_x, 0, 100) ?? 50),
  pos_y:  vacio(b.pos_y)  === null ? null : Math.round(acotar(b.pos_y, 0, 100) ?? 50),
  zoom:   vacio(b.zoom)   === null ? null : Math.round((acotar(b.zoom, 1, 3) ?? 1) * 100) / 100,
  ajuste: ['cubrir', 'completa'].includes(b.ajuste) ? b.ajuste : null,
});
// pg devuelve NUMERIC como texto: se entrega como numero
const salida = (r) => ({ ...r, zoom: Number(r.zoom) });

// Solo se permiten enlaces internos (/tienda...) o https:// para evitar javascript: u otros esquemas
const urlSegura = (u) => !u || /^\/[^\s]*$/.test(u) || /^https:\/\/[^\s]+$/.test(u);

// ─── PUBLICO: GET /api/tienda/banners ───────────────────────
exports.listarBanners = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT ${COLS} FROM banners WHERE activo = TRUE ORDER BY orden, creado_en`);
    res.json({ ok: true, banners: rows.map(salida) });
  } catch (err) {
    console.error('Error listarBanners:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al obtener el carrusel' });
  }
};

// ─── ADMIN ──────────────────────────────────────────────────
exports.listarBannersAdmin = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT ${COLS} FROM banners ORDER BY orden, creado_en`);
    res.json({ ok: true, banners: rows.map(salida) });
  } catch (err) {
    console.error('Error listarBannersAdmin:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al obtener el carrusel' });
  }
};

exports.crearBanner = async (req, res) => {
  const { titulo, subtitulo, boton_texto, boton_url, orden, activo } = req.body;
  if (!req.file) return res.status(400).json({ ok: false, mensaje: 'La imagen es requerida' });
  if (!urlSegura(boton_url)) return res.status(400).json({ ok: false, mensaje: 'El enlace debe empezar por / o https://' });
  const e = encuadre(req.body);
  try {
    const { rows } = await pool.query(
      `INSERT INTO banners (titulo, subtitulo, boton_texto, boton_url, imagen_url, orden, activo, pos_x, pos_y, zoom, ajuste)
       VALUES ($1,$2,$3,$4,$5,$6,$7, COALESCE($8::int,50), COALESCE($9::int,50), COALESCE($10::numeric,1), COALESCE($11,'cubrir')) RETURNING id`,
      [vacio(titulo), vacio(subtitulo), vacio(boton_texto), vacio(boton_url), rutaArchivo(req.file),
       Number(orden) || 0, activo === undefined ? true : (activo === true || activo === 'true'),
       e.pos_x, e.pos_y, e.zoom, e.ajuste]
    );
    res.status(201).json({ ok: true, id: rows[0].id, mensaje: 'Imagen agregada al carrusel' });
  } catch (err) {
    console.error('Error crearBanner:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al crear la imagen del carrusel' });
  }
};

exports.actualizarBanner = async (req, res) => {
  const { titulo, subtitulo, boton_texto, boton_url, orden, activo } = req.body;
  if (!urlSegura(boton_url)) return res.status(400).json({ ok: false, mensaje: 'El enlace debe empezar por / o https://' });
  // Si no se manda el encuadre (p. ej. al ocultar/mostrar), se conserva el que ya tenia.
  const e = encuadre(req.body);
  try {
    const { rows } = await pool.query(
      `UPDATE banners SET titulo = $1, subtitulo = $2, boton_texto = $3, boton_url = $4,
              imagen_url = COALESCE($5, imagen_url), orden = COALESCE($6::int, orden), activo = COALESCE($7::boolean, activo),
              pos_x = COALESCE($9::int, pos_x), pos_y = COALESCE($10::int, pos_y),
              zoom = COALESCE($11::numeric, zoom), ajuste = COALESCE($12, ajuste)
       WHERE id = $8 RETURNING id`,
      [vacio(titulo), vacio(subtitulo), vacio(boton_texto), vacio(boton_url), rutaArchivo(req.file),
       vacio(orden), activo === undefined ? null : String(activo), req.params.id,
       e.pos_x, e.pos_y, e.zoom, e.ajuste]
    );
    if (!rows[0]) return res.status(404).json({ ok: false, mensaje: 'Imagen no encontrada' });
    res.json({ ok: true, mensaje: 'Carrusel actualizado' });
  } catch (err) {
    console.error('Error actualizarBanner:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al actualizar el carrusel' });
  }
};

exports.eliminarBanner = async (req, res) => {
  try {
    await pool.query('DELETE FROM banners WHERE id = $1', [req.params.id]);
    res.json({ ok: true, mensaje: 'Imagen eliminada del carrusel' });
  } catch (err) {
    console.error('Error eliminarBanner:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al eliminar la imagen' });
  }
};
