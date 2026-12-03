const pool = require('../config/db');
const { generarEtiquetasPDF, FORMATOS } = require('../config/etiquetas');
const { enviarPedidoEnviado, enviarPedidoEntregado } = require('../config/email');

const ESTADOS = ['pendiente', 'pagado', 'preparando', 'enviado', 'entregado', 'cancelado'];
const ESTADOS_PAGADOS = ['pagado', 'preparando', 'enviado', 'entregado'];   // los que ya tienen el dinero recibido
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DIAS_SIN_PAGAR = 3;   // "Archivar sin pagar" solo toca pedidos abandonados de hace mas de estos dias

const tiene = (o, k) => Object.prototype.hasOwnProperty.call(o || {}, k);
const texto = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// ─── Archivo automatico ──────────────────────────────────────
// Los pedidos entregados/cancelados pasan solos al historial despues de N dias (config: pedidos_autoarchivar_dias, 0 = nunca).
// Se hace al consultar la lista: no necesita tareas programadas.
const leerDiasAutoarchivo = async (db = pool) => {
  const { rows } = await db.query("SELECT valor FROM configuracion_tienda WHERE clave = 'pedidos_autoarchivar_dias'");
  const n = Number(rows[0]?.valor);
  return Number.isInteger(n) && n >= 0 ? n : 7;
};

const autoarchivar = async (db = pool) => {
  const dias = await leerDiasAutoarchivo(db);
  if (dias > 0) {
    await db.query(
      `UPDATE pedidos SET archivado = TRUE, archivado_en = NOW()
       WHERE NOT archivado AND (
         (estado = 'entregado' AND COALESCE(entregado_en, actualizado_en, creado_en) < NOW() - make_interval(days => $1)) OR
         (estado = 'cancelado' AND COALESCE(actualizado_en, creado_en) < NOW() - make_interval(days => $1))
       )`, [dias]
    );
  }
  return dias;
};

// "Por atender": primero lo que hay que despachar (el mas antiguo primero, para no dejar a nadie esperando),
// luego lo que va en camino y al final los pedidos sin pagar, que son los que mas se acumulan.
const ORDEN_PRIORIDAD = `CASE p.estado WHEN 'pagado' THEN 0 WHEN 'preparando' THEN 1 WHEN 'enviado' THEN 2 WHEN 'entregado' THEN 3 WHEN 'pendiente' THEN 4 ELSE 5 END,
  CASE WHEN p.estado IN ('pagado','preparando') THEN p.creado_en END ASC, p.creado_en DESC`;

// Normaliza una guia para comparar: sin espacios ni guiones y en mayusculas
const COMPARAR_GUIA = "UPPER(REGEXP_REPLACE(COALESCE(p.numero_guia, ''), '[\\s-]', '', 'g'))";

// ─── GET /api/admin/pedidos ──────────────────────────────────
// ?vista=activos|historial  &estado=  &q=  &desde=AAAA-MM-DD  &hasta=  &page=  &limit=
exports.listarPedidos = async (req, res) => {
  const vista = req.query.vista === 'historial' ? 'historial' : 'activos';
  const estado = String(req.query.estado || '');
  const q = texto(req.query.q, 80);
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 100);
  const fecha = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null);
  const desde = fecha(req.query.desde);
  const hasta = fecha(req.query.hasta);

  try {
    const dias = await autoarchivar();

    const donde = ['p.archivado = $1'];
    const params = [vista === 'historial'];
    const poner = (v) => { params.push(v); return `$${params.length}`; };

    if (estado === 'por_despachar') donde.push("p.estado IN ('pagado','preparando')");
    else if (ESTADOS.includes(estado)) donde.push(`p.estado = ${poner(estado)}`);

    if (desde) donde.push(`p.creado_en >= ${poner(desde)}::date`);
    if (hasta) donde.push(`p.creado_en < ${poner(hasta)}::date + 1`);

    if (q) {
      // Se busca en numero de pedido, guia, nombre, correo, telefono y ciudad. Los comodines de LIKE se escapan.
      const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
      const l = poner(like);
      const guiaLike = poner(`%${q.toUpperCase().replace(/[\s-]/g, '').replace(/[\\%_]/g, '\\$&')}%`);
      donde.push(`(p.numero_pedido ILIKE ${l} OR p.nombre_cliente ILIKE ${l} OR p.email_cliente ILIKE ${l}
                   OR p.telefono_cliente ILIKE ${l} OR p.ciudad_envio ILIKE ${l} OR p.transportadora ILIKE ${l}
                   OR ${COMPARAR_GUIA} LIKE ${guiaLike})`);
    }
    const whereSql = donde.join(' AND ');

    const total = (await pool.query(`SELECT COUNT(*)::int AS n FROM pedidos p WHERE ${whereSql}`, params)).rows[0].n;
    const { rows } = await pool.query(
      `SELECT p.id, p.numero_pedido, p.total, p.estado, p.creado_en, p.archivado, p.archivado_en,
              p.nombre_cliente AS cliente, p.email_cliente AS email, p.telefono_cliente AS telefono,
              p.direccion_envio, p.ciudad_envio, p.departamento_envio, p.notas_cliente, p.notas_admin,
              p.transportadora, p.numero_guia, p.url_rastreo, p.enviado_en, p.entregado_en, p.etiqueta_generada_en,
              (SELECT string_agg(pi.cantidad || ' x ' || pi.nombre_producto, ', ' ORDER BY pi.id)
                 FROM pedido_items pi WHERE pi.pedido_id = p.id) AS resumen_items
       FROM pedidos p
       WHERE ${whereSql}
       ORDER BY ${vista === 'activos' ? ORDEN_PRIORIDAD : 'p.creado_en DESC'}
       LIMIT ${poner(limit)} OFFSET ${poner((page - 1) * limit)}`,
      params
    );

    // Contadores para las pestañas y los accesos rapidos
    const c = (await pool.query(
      `SELECT COUNT(*) FILTER (WHERE NOT archivado)::int AS activos,
              COUNT(*) FILTER (WHERE archivado)::int AS historial,
              COUNT(*) FILTER (WHERE NOT archivado AND estado IN ('pagado','preparando'))::int AS por_despachar,
              COUNT(*) FILTER (WHERE NOT archivado AND estado = 'enviado')::int AS en_camino,
              COUNT(*) FILTER (WHERE NOT archivado AND estado = 'pendiente')::int AS sin_pagar
       FROM pedidos`
    )).rows[0];

    res.json({ ok: true, pedidos: rows, total, page, paginas: Math.max(Math.ceil(total / limit), 1), contadores: c, autoarchivo_dias: dias });
  } catch (err) {
    console.error('Error listarPedidos:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al obtener pedidos' });
  }
};

// ─── GET /api/admin/pedidos/:id  (resumen completo) ──────────
exports.obtenerPedido = async (req, res) => {
  if (!UUID_RE.test(req.params.id)) return res.status(400).json({ ok: false, mensaje: 'Pedido inválido' });
  try {
    const { rows } = await pool.query(
      `SELECT p.*, p.nombre_cliente AS cliente, p.email_cliente AS email, p.telefono_cliente AS telefono, cu.codigo AS cupon_codigo
       FROM pedidos p LEFT JOIN cupones cu ON cu.id = p.cupon_id
       WHERE p.id = $1`, [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ ok: false, mensaje: 'Pedido no encontrado' });
    const items = (await pool.query(
      'SELECT nombre_producto, imagen_producto, cantidad, precio_unitario, subtotal FROM pedido_items WHERE pedido_id = $1 ORDER BY id', [req.params.id]
    )).rows;
    const historial = (await pool.query(
      'SELECT estado, nota, creado_en FROM pedido_historial WHERE pedido_id = $1 ORDER BY creado_en, id', [req.params.id]
    )).rows;
    res.json({ ok: true, pedido: rows[0], items, historial });
  } catch (err) {
    console.error('Error obtenerPedido:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al obtener el pedido' });
  }
};

// ─── PATCH /api/admin/pedidos/:id/estado ─────────────────────
// Body (todo opcional, solo cambia lo que llega):
//   { estado, notas_admin, transportadora, numero_guia, url_rastreo, avisar }
// "avisar": envia el correo al cliente (al pasar a enviado / entregado, o al corregir la guia de un pedido ya enviado).
exports.cambiarEstadoPedido = async (req, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) return res.status(400).json({ ok: false, mensaje: 'Pedido inválido' });
  const b = req.body || {};

  if (tiene(b, 'estado') && !ESTADOS.includes(b.estado)) return res.status(400).json({ ok: false, mensaje: 'Estado inválido' });

  const cambia = (k) => tiene(b, k);
  const guia = cambia('numero_guia') ? texto(b.numero_guia, 80) : null;
  const transp = cambia('transportadora') ? texto(b.transportadora, 80) : null;
  let url = null;
  if (cambia('url_rastreo')) {
    url = texto(b.url_rastreo, 500);
    if (url && !/^https?:\/\/[^\s<>"']+$/i.test(url)) {
      return res.status(400).json({ ok: false, mensaje: 'El enlace de rastreo debe empezar por http:// o https://' });
    }
  }
  const notas = cambia('notas_admin') ? String(b.notas_admin ?? '').trim().slice(0, 2000) : null;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const ant = (await client.query('SELECT * FROM pedidos WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!ant) { await client.query('ROLLBACK'); return res.status(404).json({ ok: false, mensaje: 'Pedido no encontrado' }); }

    const estadoNuevo = tiene(b, 'estado') ? b.estado : ant.estado;
    const guiaNueva = cambia('numero_guia') ? (guia || null) : ant.numero_guia;
    const huboCambioEstado = estadoNuevo !== ant.estado;
    const huboCambioGuia = cambia('numero_guia') && (guiaNueva || null) !== (ant.numero_guia || null);

    const { rows } = await client.query(
      `UPDATE pedidos SET
         estado = $1::text,
         transportadora = CASE WHEN $2::boolean THEN NULLIF($3, '') ELSE transportadora END,
         numero_guia    = CASE WHEN $4::boolean THEN NULLIF($5, '') ELSE numero_guia END,
         url_rastreo    = CASE WHEN $6::boolean THEN NULLIF($7, '') ELSE url_rastreo END,
         notas_admin    = CASE WHEN $8::boolean THEN NULLIF($9, '') ELSE notas_admin END,
         enviado_en = CASE WHEN $1::text IN ('enviado','entregado') THEN COALESCE(enviado_en, NOW())
                           WHEN $1::text = 'cancelado' THEN enviado_en ELSE NULL END,
         entregado_en = CASE WHEN $1::text = 'entregado' THEN COALESCE(entregado_en, NOW())
                             WHEN $1::text = 'cancelado' THEN entregado_en ELSE NULL END,
         -- si un pedido archivado vuelve a estar "en proceso", reaparece en la lista de activos
         archivado = CASE WHEN $1::text IN ('entregado','cancelado') THEN archivado ELSE FALSE END,
         archivado_en = CASE WHEN $1::text IN ('entregado','cancelado') THEN archivado_en ELSE NULL END,
         actualizado_en = NOW()
       WHERE id = $10 RETURNING *`,
      [estadoNuevo, cambia('transportadora'), transp, cambia('numero_guia'), guia, cambia('url_rastreo'), url, cambia('notas_admin'), notas, id]
    );
    if (huboCambioEstado) {
      await client.query('INSERT INTO pedido_historial (pedido_id, estado) VALUES ($1, $2)', [id, estadoNuevo]);
    }
    await client.query('COMMIT');
    const pedido = rows[0];

    // Aviso al cliente por correo (no bloquea la respuesta ni la rompe si el correo falla)
    let correo = 'omitido';
    const avisar = b.avisar !== false;   // por defecto se avisa al pasar a enviado / entregado
    const aEnviado = huboCambioEstado && estadoNuevo === 'enviado';
    const aEntregado = huboCambioEstado && estadoNuevo === 'entregado';
    const guiaCorregida = !huboCambioEstado && estadoNuevo === 'enviado' && huboCambioGuia && b.avisar === true;
    if ((aEnviado || aEntregado || guiaCorregida) && avisar) {
      if (!pedido.email_cliente) correo = 'sin_email';
      else {
        correo = 'enviado';
        const envio = (aEntregado ? enviarPedidoEntregado : enviarPedidoEnviado)(pedido.email_cliente, pedido.nombre_cliente, pedido);
        envio.catch((e) => console.error(`No se pudo enviar el correo del pedido ${pedido.numero_pedido}:`, e.message));
      }
    }
    res.json({ ok: true, pedido, correo });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Error cambiarEstadoPedido:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al actualizar el pedido' });
  } finally {
    client.release();
  }
};

// ─── POST /api/admin/pedidos/archivar ────────────────────────
// { ids:[...] , archivar:true|false }           → archivar / restaurar pedidos concretos
// { modo:'entregados' }                         → archiva todos los entregados
// { modo:'sin_pagar' }                          → archiva cancelados y pendientes abandonados (mas de 3 dias)
// Solo se archivan pedidos terminados (entregado / cancelado / sin pagar): uno en proceso no desaparece de la lista.
exports.archivarPedidos = async (req, res) => {
  const { ids, modo } = req.body || {};
  const archivar = req.body?.archivar !== false;
  try {
    let r;
    if (modo === 'entregados' || modo === 'sin_pagar') {
      r = await pool.query(
        `UPDATE pedidos SET archivado = TRUE, archivado_en = NOW()
         WHERE NOT archivado AND ${modo === 'entregados'
           ? "estado = 'entregado'"
           : `(estado = 'cancelado' OR (estado = 'pendiente' AND creado_en < NOW() - make_interval(days => ${DIAS_SIN_PAGAR})))`}`
      );
      return res.json({ ok: true, afectados: r.rowCount });
    }
    if (!Array.isArray(ids) || !ids.length || ids.length > 200 || !ids.every(i => UUID_RE.test(String(i)))) {
      return res.status(400).json({ ok: false, mensaje: 'Selecciona al menos un pedido' });
    }
    if (archivar) {
      r = await pool.query(
        `UPDATE pedidos SET archivado = TRUE, archivado_en = NOW()
         WHERE id = ANY($1::uuid[]) AND NOT archivado AND estado IN ('entregado','cancelado','pendiente')`, [ids]
      );
    } else {
      r = await pool.query('UPDATE pedidos SET archivado = FALSE, archivado_en = NULL WHERE id = ANY($1::uuid[]) AND archivado', [ids]);
    }
    res.json({ ok: true, afectados: r.rowCount, omitidos: ids.length - r.rowCount });
  } catch (err) {
    console.error('Error archivarPedidos:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al archivar los pedidos' });
  }
};

// ─── PUT /api/admin/pedidos/config  { autoarchivar_dias } ────
exports.guardarConfigPedidos = async (req, res) => {
  const n = Number(req.body?.autoarchivar_dias);
  if (!Number.isInteger(n) || n < 0 || n > 365) return res.status(400).json({ ok: false, mensaje: 'Los días deben ser un número entre 0 y 365 (0 = solo manual)' });
  try {
    await pool.query(
      `INSERT INTO configuracion_tienda (clave, valor) VALUES ('pedidos_autoarchivar_dias', $1)
       ON CONFLICT (clave) DO UPDATE SET valor = $1, actualizado_en = NOW()`, [String(n)]
    );
    res.json({ ok: true, autoarchivo_dias: n });
  } catch (err) {
    console.error('Error guardarConfigPedidos:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al guardar' });
  }
};

// ─── Etiquetas de envio (PDF) ────────────────────────────────
const leerRemitente = async () => {
  const { rows } = await pool.query(
    "SELECT clave, valor FROM configuracion_tienda WHERE clave IN ('remitente_nombre','remitente_direccion','remitente_ciudad','remitente_telefono')"
  );
  const c = Object.fromEntries(rows.map(r => [r.clave, r.valor]));
  return { nombre: c.remitente_nombre || 'Yerbateras', direccion: c.remitente_direccion || '', ciudad: c.remitente_ciudad || '', telefono: c.remitente_telefono || '' };
};

const entregarEtiquetas = async (res, ids, formato, nombreArchivo) => {
  if (!ids.length || ids.length > 100 || !ids.every(i => UUID_RE.test(i))) {
    return res.status(400).json({ ok: false, mensaje: 'Selecciona entre 1 y 100 pedidos' });
  }
  if (!FORMATOS[formato]) formato = '10x15';
  const { rows } = await pool.query(
    `SELECT id, numero_pedido, estado, nombre_cliente, telefono_cliente, direccion_envio, ciudad_envio, departamento_envio,
            notas_cliente, numero_guia, transportadora, creado_en
     FROM pedidos WHERE id = ANY($1::uuid[])`, [ids]
  );
  const porId = new Map(rows.map(r => [r.id, r]));
  const faltan = ids.filter(i => !porId.has(i));
  if (faltan.length) return res.status(404).json({ ok: false, mensaje: 'Algún pedido ya no existe' });
  const sinPagar = ids.map(i => porId.get(i)).filter(p => !ESTADOS_PAGADOS.includes(p.estado));
  if (sinPagar.length) {
    return res.status(400).json({ ok: false, mensaje: `La etiqueta solo se genera para pedidos pagados. Sin pagar: ${sinPagar.map(p => p.numero_pedido).join(', ')}` });
  }

  const itemsRows = (await pool.query(
    'SELECT pedido_id, cantidad, nombre_producto FROM pedido_items WHERE pedido_id = ANY($1::uuid[]) ORDER BY id', [ids]
  )).rows;
  const remitente = await leerRemitente();
  const pedidos = ids.map(i => ({ ...porId.get(i), items: itemsRows.filter(it => it.pedido_id === i), remitente }));

  const pdf = await generarEtiquetasPDF(pedidos, formato);
  await pool.query('UPDATE pedidos SET etiqueta_generada_en = NOW() WHERE id = ANY($1::uuid[])', [ids]);

  res.set({
    'Content-Type': 'application/pdf',
    'Content-Length': pdf.length,
    'Content-Disposition': `inline; filename="${nombreArchivo || (pedidos.length === 1 ? `etiqueta-${pedidos[0].numero_pedido}` : `etiquetas-${pedidos.length}`)}.pdf"`,
    'Cache-Control': 'no-store',
  });
  res.send(pdf);
};

// GET /api/admin/pedidos/:id/etiqueta?formato=10x15|carta
exports.etiquetaPedido = async (req, res) => {
  try { await entregarEtiquetas(res, [req.params.id], String(req.query.formato || '10x15')); }
  catch (err) { console.error('Error etiquetaPedido:', err); res.status(500).json({ ok: false, mensaje: 'No se pudo generar la etiqueta' }); }
};

// GET /api/admin/pedidos/etiquetas?ids=a,b,c&formato=10x15|carta   (una pagina por pedido, en ese orden)
exports.etiquetasPedidos = async (req, res) => {
  const ids = String(req.query.ids || '').split(',').map(s => s.trim()).filter(Boolean);
  try { await entregarEtiquetas(res, ids, String(req.query.formato || '10x15')); }
  catch (err) { console.error('Error etiquetasPedidos:', err); res.status(500).json({ ok: false, mensaje: 'No se pudieron generar las etiquetas' }); }
};

exports.ESTADOS = ESTADOS;
