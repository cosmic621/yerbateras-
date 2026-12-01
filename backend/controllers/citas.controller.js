const crypto = require('crypto');
const pool = require('../config/db');
const { enviarCitaConfirmadaCliente, enviarAlertaCitaNegocio, enviarPagoCitaConfirmado } = require('../config/email');
const { notificarNuevaCita } = require('../config/whatsapp');
const { generarReferenciaCita, firmarIntegridad, wompiConfigurado } = require('../config/wompi');

const MINUTOS_PARA_PAGAR = 30; // tiempo que se reserva el horario mientras el cliente paga

// ─── Helpers ────────────────────────────────────────────────
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const tiene = (o, k) => Object.prototype.hasOwnProperty.call(o || {}, k);

// Una cita "ocupa" un espacio (y cuenta para los cupos) si esta confirmada/atendida, o si
// esta esperando el pago y su reserva de 30 min aun no vence.
const cuentaCita = (a = '') => `(${a}estado IN ('confirmada','completada','no_asistio') OR (${a}estado = 'pendiente_pago' AND ${a}pago_expira > NOW()))`;

// Franjas en las que se puede atender ESTE masaje un dia de la semana (0=domingo..6=sabado).
// - horario_propio = TRUE  → las franjas de servicio_horarios (puede haber varias por dia)
// - horario_propio = FALSE → el horario general de atencion
const obtenerVentanas = async (db, servicio, diaSemana) => {
  if (servicio.horario_propio) {
    const { rows } = await db.query(
      'SELECT hora_inicio, hora_fin FROM servicio_horarios WHERE servicio_id = $1 AND dia_semana = $2 ORDER BY hora_inicio',
      [servicio.id, diaSemana]
    );
    return rows.map(r => ({ apertura: r.hora_inicio, cierre: r.hora_fin }));
  }
  const { rows } = await db.query(
    'SELECT hora_apertura, hora_cierre, activo FROM horario_atencion WHERE dia_semana = $1', [diaSemana]
  );
  return rows[0]?.activo ? [{ apertura: rows[0].hora_apertura, cierre: rows[0].hora_cierre }] : [];
};

const generarSlots = (apertura, cierre, duracionMin) => {
  const slots = [];
  const [hA, mA] = apertura.split(':').map(Number);
  const [hC, mC] = cierre.split(':').map(Number);
  let cursor = hA * 60 + mA;
  const fin = hC * 60 + mC;
  while (cursor + duracionMin <= fin) {
    const h = String(Math.floor(cursor / 60)).padStart(2, '0');
    const m = String(cursor % 60).padStart(2, '0');
    slots.push(`${h}:${m}:00`);
    cursor += duracionMin;
  }
  return slots;
};

// Todos los inicios posibles (HH:MM:SS) dentro de varias franjas, sin repetir y en orden
const slotsDeVentanas = (ventanas, duracionMin) => {
  const set = new Set();
  ventanas.forEach(v => generarSlots(v.apertura, v.cierre, duracionMin).forEach(x => set.add(x)));
  return [...set].sort();
};

// Fecha y hora actuales en Colombia (el servidor puede estar en UTC).
const ahoraBogota = () => {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date());
  const g = (t) => partes.find(p => p.type === t).value;
  return { fecha: `${g('year')}-${g('month')}-${g('day')}`, minutos: Number(g('hour')) * 60 + Number(g('minute')) };
};

const POLITICA_CANCELACION = 'Las citas solo se pueden reprogramar (no hay devolución de dinero) y debe hacerse con mínimo 24 horas de anticipación.';

const minutos = (horaStr) => {
  const [h, m] = horaStr.split(':').map(Number);
  return h * 60 + m;
};

const dentroDeVentanas = (ventanas, inicioMin, finMin) =>
  ventanas.some(v => inicioMin >= minutos(v.apertura) && finMin <= minutos(v.cierre));

// Citas de este masaje en el dia y en la semana (lunes a domingo) de `fecha`.
// excluirCitaId sirve al reprogramar: la propia cita no cuenta contra si misma.
const contarCupos = async (db, servicioId, fecha, excluirCitaId = null) => {
  const { rows } = await db.query(
    `SELECT COUNT(*) FILTER (WHERE fecha = $2::date)::int AS dia, COUNT(*)::int AS semana
     FROM citas
     WHERE servicio_id = $1
       AND fecha >= ($2::date - (EXTRACT(ISODOW FROM $2::date)::int - 1))
       AND fecha <  ($2::date - (EXTRACT(ISODOW FROM $2::date)::int - 1) + 7)
       AND ${cuentaCita()}
       AND ($3::uuid IS NULL OR id <> $3::uuid)`,
    [servicioId, fecha, excluirCitaId]
  );
  return rows[0];
};

// Cupos del masaje: { semana:{limite,usados,restantes}|null, dia:{...}|null, motivo }
const evaluarCupos = (servicio, conteo) => {
  const arma = (limite, usados) => (limite === null || limite === undefined ? null : { limite, usados, restantes: Math.max(limite - usados, 0) });
  const semana = arma(servicio.cupos_semana, conteo.semana);
  const dia = arma(servicio.cupos_dia, conteo.dia);
  const motivo = semana && semana.restantes === 0 ? 'semana_llena' : dia && dia.restantes === 0 ? 'dia_lleno' : null;
  return { semana, dia, motivo };
};

const MENSAJE_CUPOS = {
  semana_llena: 'Ya no quedan cupos para este masaje en esa semana. Elige otra semana.',
  dia_lleno: 'Ya no quedan cupos para este masaje ese día. Elige otro día.',
};

// Lunes de la semana de `fecha` (AAAA-MM-DD) y los 7 dias de esa semana
const diasDeLaSemana = (fecha) => {
  const d = new Date(`${fecha}T00:00:00Z`);
  const lunes = d.getTime() - ((d.getUTCDay() + 6) % 7) * 864e5;
  return Array.from({ length: 7 }, (_, i) => {
    const x = new Date(lunes + i * 864e5);
    return { fecha: x.toISOString().slice(0, 10), dia_semana: x.getUTCDay() };
  });
};

// ─── GET /api/citas/servicios ──────────────────────────────
exports.listarServicios = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, nombre, descripcion, duracion_minutos, precio, cupos_semana, horario_propio
       FROM servicios_masaje WHERE activo = TRUE ORDER BY nombre`
    );
    // Horario en el que se atiende cada masaje (el propio, o el general si no tiene uno propio)
    const propios = await pool.query(
      `SELECT servicio_id, dia_semana, to_char(hora_inicio,'HH24:MI') AS hora_inicio, to_char(hora_fin,'HH24:MI') AS hora_fin
       FROM servicio_horarios ORDER BY dia_semana, hora_inicio`
    );
    const general = await pool.query(
      `SELECT dia_semana, to_char(hora_apertura,'HH24:MI') AS hora_inicio, to_char(hora_cierre,'HH24:MI') AS hora_fin
       FROM horario_atencion WHERE activo = TRUE ORDER BY dia_semana`
    );
    const servicios = rows.map(({ horario_propio, ...sv }) => ({
      ...sv,
      horario: horario_propio
        ? propios.rows.filter(h => h.servicio_id === sv.id).map(({ servicio_id, ...h }) => h)
        : general.rows,
    }));
    res.json({ ok: true, servicios });
  } catch (err) {
    console.error('Error listarServicios:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al obtener servicios' });
  }
};

// ─── GET /api/citas/disponibilidad?fecha=&servicio_id=&excluir_cita_id= ─
// excluir_cita_id es opcional: se usa al reprogramar, para que la propia
// cita que se esta moviendo no cuente como "ocupada" contra si misma.
exports.obtenerDisponibilidad = async (req, res) => {
  const { fecha, servicio_id, excluir_cita_id } = req.query;
  if (!fecha || !servicio_id) {
    return res.status(400).json({ ok: false, mensaje: 'fecha y servicio_id son requeridos' });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !UUID_RE.test(servicio_id) || (excluir_cita_id && !UUID_RE.test(excluir_cita_id))) {
    return res.status(400).json({ ok: false, mensaje: 'Datos inválidos' });
  }
  try {
    const servicioRes = await pool.query(
      `SELECT id, duracion_minutos, horario_propio, cupos_semana, cupos_dia
       FROM servicios_masaje WHERE id = $1 AND activo = TRUE`,
      [servicio_id]
    );
    const servicio = servicioRes.rows[0];
    if (!servicio) return res.status(404).json({ ok: false, mensaje: 'Servicio no encontrado' });
    const duracion = servicio.duracion_minutos;

    const cupos = evaluarCupos(servicio, await contarCupos(pool, servicio.id, fecha, excluir_cita_id || null));
    const responder = (horarios, motivo) =>
      res.json({ ok: true, horarios, duracion_minutos: duracion, cupos: { semana: cupos.semana, dia: cupos.dia }, motivo });

    const ventanas = await obtenerVentanas(pool, servicio, new Date(`${fecha}T00:00:00`).getDay());
    if (!ventanas.length) return responder([], 'cerrado');
    if (cupos.motivo) return responder([], cupos.motivo);

    const todosLosSlots = slotsDeVentanas(ventanas, duracion);

    const paramsOcupadas = [fecha];
    let excluirClause = '';
    if (excluir_cita_id) { paramsOcupadas.push(excluir_cita_id); excluirClause = 'AND id != $2'; }

    const { rows: ocupadas } = await pool.query(
      `SELECT hora_inicio, hora_fin FROM citas
       WHERE fecha = $1 ${excluirClause}
         AND (estado = 'confirmada' OR (estado = 'pendiente_pago' AND pago_expira > NOW()))`,
      paramsOcupadas
    );
    const { rows: bloqueos } = await pool.query(
      `SELECT hora_inicio, hora_fin FROM bloqueos_agenda WHERE fecha = $1`,
      [fecha]
    );
    const ocupadosTodos = [...ocupadas, ...bloqueos];

    let disponibles = todosLosSlots.filter(slot => {
      const inicioMin = minutos(slot);
      const finMin = inicioMin + duracion;
      return !ocupadosTodos.some(o => {
        const oInicio = minutos(o.hora_inicio);
        const oFin = minutos(o.hora_fin);
        return inicioMin < oFin && finMin > oInicio;
      });
    });

    const ahora = ahoraBogota();
    let motivo = null;
    if (fecha < ahora.fecha) {
      disponibles = []; motivo = 'pasado';
    } else if (fecha === ahora.fecha) {
      disponibles = disponibles.filter(slot => minutos(slot) > ahora.minutos);
    }
    if (!disponibles.length && !motivo) motivo = 'lleno';

    responder(disponibles, motivo);
  } catch (err) {
    console.error('Error obtenerDisponibilidad:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al calcular disponibilidad' });
  }
};

// ─── POST /api/citas/iniciar-pago (publica, o autenticada) ──
// Reemplaza el flujo anterior de "reservar y confirmar por correo".
// Ahora la cita solo queda CONFIRMADA cuando Wompi confirma el pago
// (ver confirmarPagoCita, que llama el webhook de pagos).
exports.iniciarPagoCita = async (req, res) => {
  const { servicio_id, nombre, email, telefono, fecha, hora, notas, acepta_politica } = req.body;
  if (!servicio_id || !nombre || !email || !telefono || !fecha || !hora) {
    return res.status(400).json({ ok: false, mensaje: 'Todos los campos son requeridos' });
  }
  if (acepta_politica !== true) {
    return res.status(400).json({ ok: false, mensaje: 'Debes aceptar la política de cancelación y reprogramación' });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !/^\d{1,2}:\d{2}/.test(hora) || !UUID_RE.test(String(servicio_id))) {
    return res.status(400).json({ ok: false, mensaje: 'Fecha u hora inválida' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ ok: false, mensaje: 'Email inválido' });
  }
  if (!wompiConfigurado()) {
    console.error('Wompi sin configurar: faltan WOMPI_PUBLIC_KEY y/o WOMPI_INTEGRITY_KEY.');
    return res.status(503).json({ ok: false, mensaje: 'La pasarela de pagos no está configurada todavía. Escríbenos por WhatsApp para agendar tu cita.' });
  }

  const client = await pool.connect();
  try {
    const servicioRes = await client.query(
      `SELECT id, nombre, duracion_minutos, precio, horario_propio, cupos_semana, cupos_dia
       FROM servicios_masaje WHERE id = $1 AND activo = TRUE`,
      [servicio_id]
    );
    const servicio = servicioRes.rows[0];
    if (!servicio) return res.status(404).json({ ok: false, mensaje: 'Servicio no encontrado' });
    const { nombre: servicioNombre, duracion_minutos, precio } = servicio;

    const inicioMin = minutos(hora);
    const finMin = inicioMin + duracion_minutos;
    const pad = (n) => String(n).padStart(2, '0');
    const horaInicio = `${pad(Math.floor(inicioMin / 60))}:${pad(inicioMin % 60)}:00`;
    const horaFin = `${pad(Math.floor(finMin / 60))}:${pad(finMin % 60)}:00`;

    // El horario debe ser futuro, de un dia con atencion para ESTE masaje y dentro de sus franjas.
    const ahoraC = ahoraBogota();
    if (fecha < ahoraC.fecha || (fecha === ahoraC.fecha && inicioMin <= ahoraC.minutos)) {
      return res.status(400).json({ ok: false, mensaje: 'Ese horario ya pasó, elige otro.' });
    }
    const ventanas = await obtenerVentanas(client, servicio, new Date(`${fecha}T00:00:00`).getDay());
    if (!dentroDeVentanas(ventanas, inicioMin, finMin)) {
      return res.status(400).json({ ok: false, mensaje: 'Ese horario está fuera del horario de atención de este masaje.' });
    }

    const reference = generarReferenciaCita();
    const amountInCents = Math.round(Number(precio) * 100);
    const currency = 'COP';
    const signature = firmarIntegridad(reference, amountInCents, currency);
    const pagoExpira = new Date(Date.now() + MINUTOS_PARA_PAGAR * 60 * 1000);
    const tokenGestion = crypto.randomBytes(24).toString('hex'); // enlace privado para ver/reprogramar la cita

    // Revisar choque de horario + cupos + guardar, todo seguro frente a dos personas reservando a la vez:
    // el candado serializa las reservas, asi nadie puede pasarse del cupo ni tomar el mismo espacio.
    let citaId;
    try {
      await client.query('BEGIN');
      await client.query("SELECT pg_advisory_xact_lock(hashtext('citas'))");

      const { rows: conflictos } = await client.query(
        `SELECT id FROM citas
         WHERE fecha = $1
           AND (estado = 'confirmada' OR (estado = 'pendiente_pago' AND pago_expira > NOW()))
           AND hora_inicio < $2 AND hora_fin > $3`,
        [fecha, horaFin, horaInicio]
      );
      if (conflictos.length) {
        await client.query('ROLLBACK');
        return res.status(409).json({ ok: false, mensaje: 'Ese horario ya no está disponible, elige otro.' });
      }

      const cupos = evaluarCupos(servicio, await contarCupos(client, servicio.id, fecha));
      if (cupos.motivo) {
        await client.query('ROLLBACK');
        return res.status(409).json({ ok: false, mensaje: MENSAJE_CUPOS[cupos.motivo] });
      }

      const { rows } = await client.query(
        `INSERT INTO citas (servicio_id, nombre_cliente, email_cliente, telefono_cliente,
                             fecha, hora_inicio, hora_fin, notas, estado, wompi_reference, pago_expira, token_gestion, politica_aceptada)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pendiente_pago',$9,$10,$11,TRUE)
         RETURNING id`,
        [servicio_id, nombre, email, telefono, fecha, horaInicio, horaFin, notas || null, reference, pagoExpira, tokenGestion]
      );
      citaId = rows[0].id;
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    }
    if (process.env.NODE_ENV !== 'production') console.log(`🧾 Cita reservada. Para simular el pago: node scripts/simular-pago.js ${reference}`);

    res.status(201).json({
      ok: true,
      cita_id: citaId,
      reference,
      amountInCents,
      currency,
      publicKey: process.env.WOMPI_PUBLIC_KEY,
      signature,
      precio: Number(precio),
      servicio_nombre: servicioNombre,
    });
  } catch (err) {
    console.error('Error iniciarPagoCita:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al iniciar el pago de la cita' });
  } finally {
    client.release();
  }
};

// ─── Llamada desde el webhook de Wompi cuando un pago de cita ─
// (reference que empieza con "CITA-") queda APPROVED. No es una ruta
// HTTP directa — la usa pagos.controller.js.
exports.confirmarPagoCita = async (reference, transaccion) => {
  const { rows } = await pool.query(
    `UPDATE citas SET estado = 'confirmada', pagada = TRUE, monto_pagado = $1,
            wompi_transaction_id = $2, actualizado_en = NOW()
     WHERE wompi_reference = $3 AND estado != 'confirmada'
     RETURNING id, servicio_id, nombre_cliente, email_cliente, telefono_cliente,
               fecha, hora_inicio, hora_fin, notas, monto_pagado, token_gestion`,
    [transaccion.amount_in_cents / 100, transaccion.id, reference]
  );
  const cita = rows[0];
  if (!cita) return; // ya estaba confirmada o no existe (evita duplicar notificaciones)

  const servicioRes = await pool.query('SELECT nombre FROM servicios_masaje WHERE id = $1', [cita.servicio_id]);
  const citaCompleta = { ...cita, servicio_nombre: servicioRes.rows[0]?.nombre || 'Masaje' };

  enviarPagoCitaConfirmado(cita.email_cliente, cita.nombre_cliente, citaCompleta)
    .catch(err => console.error('Error enviando email de pago de cita:', err));

  if (process.env.EMAIL_NEGOCIO) {
    enviarAlertaCitaNegocio(process.env.EMAIL_NEGOCIO, citaCompleta)
      .catch(err => console.error('Error enviando alerta de cita al negocio:', err));
  }

  notificarNuevaCita(citaCompleta)
    .then(enviado => {
      if (enviado) pool.query('UPDATE citas SET whatsapp_enviado = TRUE WHERE id = $1', [cita.id]).catch(console.error);
    })
    .catch(err => console.error('Error notificando WhatsApp (opcional):', err));
};

// Cuando un pago de cita falla/se cancela, liberamos el horario.
exports.cancelarPagoCita = async (reference) => {
  await pool.query(
    `UPDATE citas SET estado = 'cancelada', actualizado_en = NOW() WHERE wompi_reference = $1 AND estado != 'confirmada'`,
    [reference]
  ).catch(err => console.error('Error cancelando pago de cita:', err));
};

// ─── GET /api/citas/gestion/:token  (enlace privado del correo) ─────────
exports.verCitaGestion = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT c.id, c.servicio_id, to_char(c.fecha,'YYYY-MM-DD') AS fecha, c.hora_inicio, c.hora_fin, c.estado, c.nombre_cliente,
              s.nombre AS servicio_nombre, s.duracion_minutos,
              (((c.fecha + c.hora_inicio) AT TIME ZONE 'America/Bogota') - NOW() >= INTERVAL '24 hours') AS puede_reprogramar
       FROM citas c JOIN servicios_masaje s ON s.id = c.servicio_id
       WHERE c.token_gestion = $1`,
      [req.params.token]
    );
    if (!rows[0]) return res.status(404).json({ ok: false, mensaje: 'No encontramos esta cita' });
    res.json({ ok: true, cita: rows[0], politica: POLITICA_CANCELACION });
  } catch (err) {
    console.error('Error verCitaGestion:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al consultar la cita' });
  }
};

// ─── PATCH /api/citas/gestion/:token/reprogramar ─
exports.reprogramarCita = async (req, res) => {
  const { fecha, hora } = req.body;
  if (!fecha || !hora) return res.status(400).json({ ok: false, mensaje: 'fecha y hora son requeridas' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !/^\d{1,2}:\d{2}/.test(hora)) {
    return res.status(400).json({ ok: false, mensaje: 'Fecha u hora inválida' });
  }

  const client = await pool.connect();
  try {
    const citaRes = await client.query(
      `SELECT c.*, s.duracion_minutos, s.nombre AS servicio_nombre, s.horario_propio, s.cupos_semana, s.cupos_dia,
              (((c.fecha + c.hora_inicio) AT TIME ZONE 'America/Bogota') - NOW() >= INTERVAL '24 hours') AS puede_reprogramar
       FROM citas c JOIN servicios_masaje s ON s.id = c.servicio_id
       WHERE c.token_gestion = $1`,
      [req.params.token]
    );
    const cita = citaRes.rows[0];
    const id = cita?.id;
    if (!cita) return res.status(404).json({ ok: false, mensaje: 'Cita no encontrada' });
    if (cita.estado !== 'confirmada') {
      return res.status(400).json({ ok: false, mensaje: 'Solo puedes reprogramar una cita confirmada' });
    }

    if (!cita.puede_reprogramar) {
      return res.status(400).json({ ok: false, mensaje: 'Ya no es posible reprogramar: la cita empieza en menos de 24 horas. ' + POLITICA_CANCELACION });
    }

    const servicio = { id: cita.servicio_id, horario_propio: cita.horario_propio, cupos_semana: cita.cupos_semana, cupos_dia: cita.cupos_dia };
    const ventanas = await obtenerVentanas(client, servicio, new Date(`${fecha}T00:00:00`).getDay());
    if (!ventanas.length) return res.status(400).json({ ok: false, mensaje: 'Ese día no atendemos este masaje' });

    const inicioMin = minutos(hora);
    const finMin = inicioMin + cita.duracion_minutos;
    const pad = (n) => String(n).padStart(2, '0');
    const horaInicio = `${pad(Math.floor(inicioMin / 60))}:${pad(inicioMin % 60)}:00`;
    const horaFin = `${pad(Math.floor(finMin / 60))}:${pad(finMin % 60)}:00`;

    if (!dentroDeVentanas(ventanas, inicioMin, finMin)) {
      return res.status(400).json({ ok: false, mensaje: 'Ese horario está fuera del horario de atención de este masaje' });
    }
    const ahoraR = ahoraBogota();
    if (fecha < ahoraR.fecha || (fecha === ahoraR.fecha && inicioMin <= ahoraR.minutos)) {
      return res.status(400).json({ ok: false, mensaje: 'Ese horario ya pasó, elige otro.' });
    }

    try {
      await client.query('BEGIN');
      await client.query("SELECT pg_advisory_xact_lock(hashtext('citas'))");

      const { rows: conflictos } = await client.query(
        `SELECT id FROM citas
         WHERE fecha = $1 AND id != $2
           AND (estado = 'confirmada' OR (estado = 'pendiente_pago' AND pago_expira > NOW()))
           AND hora_inicio < $3 AND hora_fin > $4`,
        [fecha, id, horaFin, horaInicio]
      );
      if (conflictos.length) {
        await client.query('ROLLBACK');
        return res.status(409).json({ ok: false, mensaje: 'Ese horario ya no está disponible, elige otro.' });
      }

      // Al mover la cita a otra semana/dia tambien se respetan los cupos de ese masaje
      const cupos = evaluarCupos(servicio, await contarCupos(client, cita.servicio_id, fecha, id));
      if (cupos.motivo) {
        await client.query('ROLLBACK');
        return res.status(409).json({ ok: false, mensaje: MENSAJE_CUPOS[cupos.motivo] });
      }

      await client.query(
        `UPDATE citas SET fecha = $1, hora_inicio = $2, hora_fin = $3, actualizado_en = NOW() WHERE id = $4`,
        [fecha, horaInicio, horaFin, id]
      );
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    }

    const citaActualizada = { ...cita, fecha, hora_inicio: horaInicio, hora_fin: horaFin };
    enviarCitaConfirmadaCliente(cita.email_cliente, cita.nombre_cliente, citaActualizada)
      .catch(err => console.error('Error enviando email de reprogramacion:', err));
    if (process.env.EMAIL_NEGOCIO) {
      enviarAlertaCitaNegocio(process.env.EMAIL_NEGOCIO, citaActualizada)
        .catch(err => console.error('Error notificando reprogramacion al negocio:', err));
    }

    res.json({ ok: true, mensaje: 'Cita reprogramada correctamente' });
  } catch (err) {
    console.error('Error reprogramarCita:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al reprogramar la cita' });
  } finally {
    client.release();
  }
};

// ─── ADMIN: GET /api/admin/citas?fecha= ─────────────────────
exports.listarAgendaAdmin = async (req, res) => {
  const { fecha } = req.query;
  if (!fecha) return res.status(400).json({ ok: false, mensaje: 'fecha requerida' });
  try {
    const { rows } = await pool.query(
      `SELECT c.id, c.nombre_cliente, c.email_cliente, c.telefono_cliente,
              c.fecha, c.hora_inicio, c.hora_fin, c.estado, c.notas,
              s.nombre AS servicio_nombre, s.duracion_minutos
       FROM citas c JOIN servicios_masaje s ON s.id = c.servicio_id
       WHERE c.fecha = $1 AND c.estado IN ('confirmada','completada','no_asistio')
       ORDER BY c.hora_inicio`,
      [fecha]
    );
    res.json({ ok: true, citas: rows });
  } catch (err) {
    console.error('Error listarAgendaAdmin:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al obtener la agenda' });
  }
};

// ─── ADMIN: PATCH /api/admin/citas/:id/estado ───────────────
exports.actualizarEstadoCita = async (req, res) => {
  const { id } = req.params;
  const { estado } = req.body;
  const validos = ['confirmada', 'cancelada', 'completada', 'no_asistio'];
  if (!validos.includes(estado)) {
    return res.status(400).json({ ok: false, mensaje: 'Estado inválido' });
  }
  try {
    const { rows } = await pool.query(
      'UPDATE citas SET estado = $1 WHERE id = $2 RETURNING id',
      [estado, id]
    );
    if (!rows[0]) return res.status(404).json({ ok: false, mensaje: 'Cita no encontrada' });
    res.json({ ok: true, mensaje: 'Estado actualizado' });
  } catch (err) {
    console.error('Error actualizarEstadoCita:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al actualizar el estado' });
  }
};

// ─── ADMIN: GET /api/admin/citas/horario ────────────────────
exports.obtenerHorarioAtencion = async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT dia_semana, hora_apertura, hora_cierre, activo FROM horario_atencion ORDER BY dia_semana'
    );
    res.json({ ok: true, horario: rows });
  } catch (err) {
    console.error('Error obtenerHorarioAtencion:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al obtener el horario' });
  }
};

// ─── ADMIN: PUT /api/admin/citas/horario  { dias: [{dia_semana, hora_apertura, hora_cierre, activo}] } ─
exports.actualizarHorarioAtencion = async (req, res) => {
  const { dias } = req.body;
  if (!Array.isArray(dias) || dias.length === 0) {
    return res.status(400).json({ ok: false, mensaje: 'Formato de horario inválido' });
  }
  try {
    for (const d of dias) {
      if (d.dia_semana < 0 || d.dia_semana > 6) continue;
      await pool.query(
        `UPDATE horario_atencion SET hora_apertura = $1, hora_cierre = $2, activo = $3 WHERE dia_semana = $4`,
        [d.hora_apertura, d.hora_cierre, !!d.activo, d.dia_semana]
      );
    }
    res.json({ ok: true, mensaje: 'Horario actualizado' });
  } catch (err) {
    console.error('Error actualizarHorarioAtencion:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al actualizar el horario' });
  }
};

// ─── Validacion de cupos y horarios propios de un masaje ─────
const HORA_RE = /^(\d{1,2}):(\d{2})(?::\d{2})?$/;
const aHora = (v) => {
  const m = HORA_RE.exec(String(v || ''));
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return `${m[1].padStart(2, '0')}:${m[2]}:00`;
};

// body puede traer: cupos_semana, cupos_dia (numero o null/'' = sin limite), horario_propio (bool)
// y horarios: [{dia_semana, hora_inicio, hora_fin}] (reemplaza TODAS las franjas del masaje)
const validarConfigServicio = (body) => {
  const out = { campos: {}, horarios: null };

  for (const [clave, max, etiqueta] of [['cupos_semana', 1000, 'por semana'], ['cupos_dia', 100, 'por día']]) {
    if (!tiene(body, clave)) continue;
    const v = body[clave];
    if (v === null || v === '') { out.campos[clave] = null; continue; }
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0 || n > max) return { error: `Los cupos ${etiqueta} deben ser un número entero entre 0 y ${max} (o vacío = sin límite)` };
    out.campos[clave] = n;
  }

  if (tiene(body, 'horario_propio')) {
    if (typeof body.horario_propio !== 'boolean') return { error: 'horario_propio debe ser verdadero o falso' };
    out.campos.horario_propio = body.horario_propio;
  }

  if (tiene(body, 'horarios')) {
    if (!Array.isArray(body.horarios) || body.horarios.length > 28) return { error: 'Formato de horarios inválido' };
    const filas = [];
    for (const h of body.horarios) {
      const dia = Number(h?.dia_semana);
      const ini = aHora(h?.hora_inicio);
      const fin = aHora(h?.hora_fin);
      if (!Number.isInteger(dia) || dia < 0 || dia > 6 || !ini || !fin) return { error: 'Hay una franja con día u hora inválidos' };
      if (minutos(fin) <= minutos(ini)) return { error: 'En cada franja la hora final debe ser después de la inicial' };
      filas.push({ dia_semana: dia, hora_inicio: ini, hora_fin: fin });
    }
    filas.sort((a, b) => a.dia_semana - b.dia_semana || minutos(a.hora_inicio) - minutos(b.hora_inicio));
    for (let i = 1; i < filas.length; i++) {
      const a = filas[i - 1]; const b = filas[i];
      if (a.dia_semana === b.dia_semana && minutos(b.hora_inicio) < minutos(a.hora_fin)) {
        return { error: `Hay franjas que se cruzan el mismo día (${a.hora_inicio.slice(0, 5)}–${a.hora_fin.slice(0, 5)} y ${b.hora_inicio.slice(0, 5)}–${b.hora_fin.slice(0, 5)})` };
      }
    }
    out.horarios = filas;
  }
  return out;
};

// Guarda cupos, horario_propio y franjas (dentro de la transaccion del cliente recibido)
const guardarConfigServicio = async (client, id, cfg) => {
  const c = cfg.campos;
  await client.query(
    `UPDATE servicios_masaje SET
       cupos_semana = CASE WHEN $1::boolean THEN $2::int ELSE cupos_semana END,
       cupos_dia = CASE WHEN $3::boolean THEN $4::int ELSE cupos_dia END,
       horario_propio = COALESCE($5::boolean, horario_propio)
     WHERE id = $6`,
    [tiene(c, 'cupos_semana'), c.cupos_semana ?? null, tiene(c, 'cupos_dia'), c.cupos_dia ?? null,
     tiene(c, 'horario_propio') ? c.horario_propio : null, id]
  );
  if (cfg.horarios) {
    await client.query('DELETE FROM servicio_horarios WHERE servicio_id = $1', [id]);
    for (const h of cfg.horarios) {
      await client.query(
        'INSERT INTO servicio_horarios (servicio_id, dia_semana, hora_inicio, hora_fin) VALUES ($1,$2,$3,$4)',
        [id, h.dia_semana, h.hora_inicio, h.hora_fin]
      );
    }
  }
};

// ─── ADMIN: GET /api/admin/citas/servicios (incluye inactivos) ─
exports.listarServiciosAdmin = async (req, res) => {
  try {
    const hoy = ahoraBogota().fecha;
    const lunes = diasDeLaSemana(hoy)[0].fecha;
    const { rows } = await pool.query(
      `SELECT sm.id, sm.nombre, sm.descripcion, sm.duracion_minutos, sm.precio, sm.activo,
              sm.cupos_semana, sm.cupos_dia, sm.horario_propio,
              COUNT(c.id) FILTER (WHERE c.estado IN ('confirmada','completada'))::int AS total_citas,
              COUNT(c.id) FILTER (WHERE c.estado = 'confirmada' AND c.fecha >= $1::date)::int AS proximas,
              COUNT(c.id) FILTER (WHERE c.fecha >= $2::date AND c.fecha < $2::date + 7 AND ${cuentaCita('c.')})::int AS usadas_semana
       FROM servicios_masaje sm LEFT JOIN citas c ON c.servicio_id = sm.id
       GROUP BY sm.id ORDER BY sm.nombre`,
      [hoy, lunes]
    );
    const franjas = await pool.query(
      `SELECT servicio_id, dia_semana, to_char(hora_inicio,'HH24:MI') AS hora_inicio, to_char(hora_fin,'HH24:MI') AS hora_fin
       FROM servicio_horarios ORDER BY dia_semana, hora_inicio`
    );
    const servicios = rows.map(sv => ({
      ...sv,
      horarios: franjas.rows.filter(f => f.servicio_id === sv.id).map(({ servicio_id, ...f }) => f),
    }));
    res.json({ ok: true, servicios });
  } catch (err) {
    console.error('Error listarServiciosAdmin:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al obtener servicios' });
  }
};

// ─── ADMIN: GET /api/admin/citas/resumen-semanal?fecha=AAAA-MM-DD ─
// Cruza cada masaje con su horario, sus espacios posibles y las citas de la semana de esa fecha.
exports.resumenSemanalAdmin = async (req, res) => {
  const fecha = req.query.fecha || ahoraBogota().fecha;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(Date.parse(fecha))) {
    return res.status(400).json({ ok: false, mensaje: 'Fecha inválida' });
  }
  try {
    const dias = diasDeLaSemana(fecha);
    const { rows: servicios } = await pool.query(
      `SELECT id, nombre, duracion_minutos, activo, horario_propio, cupos_semana, cupos_dia
       FROM servicios_masaje ORDER BY activo DESC, nombre`
    );
    const general = (await pool.query('SELECT dia_semana, hora_apertura, hora_cierre, activo FROM horario_atencion')).rows;
    const propias = (await pool.query('SELECT servicio_id, dia_semana, hora_inicio, hora_fin FROM servicio_horarios ORDER BY hora_inicio')).rows;
    const citas = (await pool.query(
      `SELECT servicio_id, to_char(fecha,'YYYY-MM-DD') AS fecha, COUNT(*)::int AS n
       FROM citas
       WHERE fecha >= $1::date AND fecha <= $2::date AND ${cuentaCita()}
       GROUP BY servicio_id, fecha`,
      [dias[0].fecha, dias[6].fecha]
    )).rows;

    const respuesta = servicios.map(sv => {
      const porDia = dias.map(d => {
        const ventanas = sv.horario_propio
          ? propias.filter(p => p.servicio_id === sv.id && p.dia_semana === d.dia_semana).map(p => ({ apertura: p.hora_inicio, cierre: p.hora_fin }))
          : general.filter(g => g.dia_semana === d.dia_semana && g.activo).map(g => ({ apertura: g.hora_apertura, cierre: g.hora_cierre }));
        return {
          fecha: d.fecha,
          dia_semana: d.dia_semana,
          franjas: ventanas.map(v => ({ hora_inicio: v.apertura.slice(0, 5), hora_fin: v.cierre.slice(0, 5) })),
          espacios: slotsDeVentanas(ventanas, sv.duracion_minutos).length,
          citas: citas.find(c => c.servicio_id === sv.id && c.fecha === d.fecha)?.n || 0,
        };
      });
      return {
        id: sv.id, nombre: sv.nombre, activo: sv.activo, duracion_minutos: sv.duracion_minutos,
        horario_propio: sv.horario_propio, cupos_semana: sv.cupos_semana, cupos_dia: sv.cupos_dia,
        usadas_semana: porDia.reduce((t, d) => t + d.citas, 0),
        dias: porDia,
      };
    });
    res.json({ ok: true, semana: { inicio: dias[0].fecha, fin: dias[6].fecha }, hoy: ahoraBogota().fecha, servicios: respuesta });
  } catch (err) {
    console.error('Error resumenSemanalAdmin:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al armar el resumen semanal' });
  }
};

// ─── ADMIN: POST /api/admin/citas/servicios ─────────────────
exports.crearServicioMasaje = async (req, res) => {
  const { nombre, descripcion, duracion_minutos, precio } = req.body;
  if (!nombre?.trim() || !duracion_minutos || precio == null) {
    return res.status(400).json({ ok: false, mensaje: 'Nombre, duración y precio son requeridos' });
  }
  const cfg = validarConfigServicio(req.body);
  if (cfg.error) return res.status(400).json({ ok: false, mensaje: cfg.error });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO servicios_masaje (nombre, descripcion, duracion_minutos, precio) VALUES ($1,$2,$3,$4) RETURNING id`,
      [nombre.trim(), descripcion || null, duracion_minutos, precio]
    );
    await guardarConfigServicio(client, rows[0].id, cfg);
    await client.query('COMMIT');
    res.status(201).json({ ok: true, mensaje: 'Servicio creado', id: rows[0].id });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Error crearServicioMasaje:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al crear el servicio' });
  } finally {
    client.release();
  }
};

// ─── ADMIN: PUT /api/admin/citas/servicios/:id ──────────────
// Solo cambia lo que llega en el body (asi "habilitar/deshabilitar" no toca cupos ni horarios).
exports.actualizarServicioMasaje = async (req, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) return res.status(400).json({ ok: false, mensaje: 'Servicio inválido' });
  const { nombre, descripcion, duracion_minutos, precio, activo } = req.body;
  const cfg = validarConfigServicio(req.body);
  if (cfg.error) return res.status(400).json({ ok: false, mensaje: cfg.error });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rowCount } = await client.query(
      `UPDATE servicios_masaje SET
        nombre = COALESCE($1, nombre),
        descripcion = COALESCE($2, descripcion),
        duracion_minutos = COALESCE($3, duracion_minutos),
        precio = COALESCE($4, precio),
        activo = COALESCE($5, activo)
       WHERE id = $6`,
      [nombre || null, descripcion, duracion_minutos || null, precio, typeof activo === 'boolean' ? activo : null, id]
    );
    if (!rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ ok: false, mensaje: 'Servicio no encontrado' }); }
    await guardarConfigServicio(client, id, cfg);
    await client.query('COMMIT');
    res.json({ ok: true, mensaje: 'Servicio actualizado' });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Error actualizarServicioMasaje:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al actualizar el servicio' });
  } finally {
    client.release();
  }
};

// ─── ADMIN: DELETE /api/admin/citas/servicios/:id ───────────
// Borrado seguro: si ya tiene citas asociadas (historial), solo se
// desactiva para que no se pueda seguir agendando pero no se pierda
// el historial; si nunca se uso, se borra de verdad.
exports.eliminarServicioMasaje = async (req, res) => {
  const { id } = req.params;
  try {
    const { rows } = await pool.query('SELECT COUNT(*) FROM citas WHERE servicio_id = $1', [id]);
    if (Number(rows[0].count) > 0) {
      await pool.query('UPDATE servicios_masaje SET activo = FALSE WHERE id = $1', [id]);
      return res.json({ ok: true, mensaje: 'El servicio tiene citas en su historial, se desactivó en vez de borrarse.' });
    }
    await pool.query('DELETE FROM servicios_masaje WHERE id = $1', [id]);
    res.json({ ok: true, mensaje: 'Servicio eliminado' });
  } catch (err) {
    console.error('Error eliminarServicioMasaje:', err);
    res.status(500).json({ ok: false, mensaje: 'Error al eliminar el servicio' });
  }
};
