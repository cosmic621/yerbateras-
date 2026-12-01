-- ============================================================
--  MEJORAS V6
--   1) Carrusel: encuadre de la imagen (posición, zoom, ajuste)
--   2) Secciones: se asegura que existan las secciones base (incl. "Arma tu kit")
--   3) Envío gratis configurable desde el admin
--   4) Masajes: horario propio, cupos por semana / por día
--
--  Ejecutar DESPUES de mejoras-v5.sql:   psql -d yerbateras -f sql/mejoras-v6.sql
--  Es seguro correrlo mas de una vez (el backend tambien lo aplica solo al arrancar,
--  salvo que pongas AUTO_MIGRAR=false en las variables de entorno).
-- ============================================================

-- ── 1) Carrusel: encuadre ───────────────────────────────────
-- pos_x / pos_y: punto de la imagen que debe quedar visible (0-100, 50 = centro)
-- zoom:          1 = sin acercar, hasta 3
-- ajuste:        'cubrir' (llena el espacio y recorta) | 'completa' (se ve toda la imagen)
ALTER TABLE banners ADD COLUMN IF NOT EXISTS pos_x  INTEGER      NOT NULL DEFAULT 50  CHECK (pos_x BETWEEN 0 AND 100);
ALTER TABLE banners ADD COLUMN IF NOT EXISTS pos_y  INTEGER      NOT NULL DEFAULT 50  CHECK (pos_y BETWEEN 0 AND 100);
ALTER TABLE banners ADD COLUMN IF NOT EXISTS zoom   NUMERIC(3,2) NOT NULL DEFAULT 1   CHECK (zoom BETWEEN 1 AND 3);
ALTER TABLE banners ADD COLUMN IF NOT EXISTS ajuste VARCHAR(10)  NOT NULL DEFAULT 'cubrir' CHECK (ajuste IN ('cubrir','completa'));

-- ── 2) Secciones base (no pisa lo que ya exista) ────────────
INSERT INTO secciones_sitio (clave, nombre, descripcion, tipo, activa, es_sistema, orden) VALUES
  ('citas',       'Masajes (agendar cita)', 'Página para agendar masajes',                'modulo',    TRUE, TRUE, 1),
  ('talleres',    'Talleres',               'Talleres con inscripción y pago anticipado', 'modulo',    TRUE, TRUE, 2),
  ('eventos',     'Eventos (calendario)',   'Calendario de eventos con flyers',           'modulo',    TRUE, TRUE, 3),
  ('kits',        'Kits de regalo',         'Kits listos para regalar',                   'modulo',    TRUE, TRUE, 4),
  ('arma_tu_kit', 'Arma tu kit (botiquín)', 'Ventana emergente para armar tu kit',        'modulo',    TRUE, TRUE, 5),
  ('navidad',     'Navidad',                'Artículos y kits especiales de Navidad',     'temporada', TRUE, TRUE, 10)
ON CONFLICT (clave) DO NOTHING;

-- ── 3) Envío gratis ─────────────────────────────────────────
-- Los valores por defecto replican lo que antes estaba fijo en el codigo
-- (gratis desde $150.000, envio normal $10.000), asi nada cambia hasta que el admin lo ajuste.
INSERT INTO configuracion_tienda (clave, valor, descripcion) VALUES
  ('envio_gratis_activo', 'true',   'Si el envío gratis está activado (true/false)'),
  ('envio_gratis_desde',  '150000', 'Monto mínimo para envío gratis en COP (0 = todas las compras)'),
  ('costo_envio_base',    '10000',  'Costo del envío cuando no es gratis, en COP'),
  ('envio_gratis_hasta',  '',       'Último día (AAAA-MM-DD) del envío gratis; vacío = sin fecha límite')
ON CONFLICT (clave) DO NOTHING;

-- ── 4) Masajes: cupos y horario propio ──────────────────────
-- cupos_semana: máximo de masajes de este tipo por semana (lunes a domingo). NULL = sin límite.
-- cupos_dia:    máximo por día. NULL = sin límite.
-- horario_propio: FALSE = usa el horario general de atención; TRUE = usa servicio_horarios.
ALTER TABLE servicios_masaje ADD COLUMN IF NOT EXISTS cupos_semana   INTEGER CHECK (cupos_semana IS NULL OR cupos_semana >= 0);
ALTER TABLE servicios_masaje ADD COLUMN IF NOT EXISTS cupos_dia      INTEGER CHECK (cupos_dia IS NULL OR cupos_dia >= 0);
ALTER TABLE servicios_masaje ADD COLUMN IF NOT EXISTS horario_propio BOOLEAN NOT NULL DEFAULT FALSE;

-- Franjas horarias de cada masaje (puede haber varias por día, p. ej. 9-12 y 14-18)
CREATE TABLE IF NOT EXISTS servicio_horarios (
  id           SERIAL PRIMARY KEY,
  servicio_id  UUID    NOT NULL REFERENCES servicios_masaje(id) ON DELETE CASCADE,
  dia_semana   INTEGER NOT NULL CHECK (dia_semana BETWEEN 0 AND 6),   -- 0=domingo .. 6=sábado
  hora_inicio  TIME    NOT NULL,
  hora_fin     TIME    NOT NULL,
  CHECK (hora_fin > hora_inicio)
);
CREATE INDEX IF NOT EXISTS idx_servicio_horarios ON servicio_horarios (servicio_id, dia_semana);

-- Para contar rápido las citas de un masaje en una semana
CREATE INDEX IF NOT EXISTS idx_citas_servicio_fecha ON citas (servicio_id, fecha);
