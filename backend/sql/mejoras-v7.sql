-- ============================================================
--  MEJORAS V7  ·  Envíos: guía, etiqueta, seguimiento e historial de pedidos
--   1) Guía y transportadora en cada pedido
--   2) Historial de estados (línea de tiempo del pedido)
--   3) Archivo / historial de pedidos (nunca se borran)
--   4) Datos del remitente para las etiquetas
--
--  Ejecutar DESPUES de mejoras-v6.sql:   psql -d yerbateras -f sql/mejoras-v7.sql
--  Es seguro correrlo mas de una vez (el backend tambien lo aplica solo al arrancar,
--  salvo que pongas AUTO_MIGRAR=false).
-- ============================================================

-- ── 1) Guía de envío ────────────────────────────────────────
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS transportadora       VARCHAR(80);
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS numero_guia          VARCHAR(80);
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS url_rastreo          TEXT;        -- enlace opcional a la pagina de la transportadora
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS enviado_en           TIMESTAMP;
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS entregado_en         TIMESTAMP;
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS etiqueta_generada_en TIMESTAMP;   -- la ultima vez que se descargo la etiqueta
-- La guia se busca sin importar mayusculas ni espacios (no es UNIQUE: una misma guia puede cubrir dos pedidos juntos)
CREATE INDEX IF NOT EXISTS idx_pedidos_guia ON pedidos (UPPER(REPLACE(numero_guia, ' ', '')));

-- ── 2) Historial de estados ─────────────────────────────────
CREATE TABLE IF NOT EXISTS pedido_historial (
  id         SERIAL PRIMARY KEY,
  pedido_id  UUID NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  estado     VARCHAR(30) NOT NULL,
  nota       TEXT,
  creado_en  TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pedido_historial ON pedido_historial (pedido_id, creado_en);

-- Pedidos que ya existian: se deja constancia de su estado actual (una sola vez por pedido)
INSERT INTO pedido_historial (pedido_id, estado, nota, creado_en)
SELECT p.id, p.estado, 'Estado al activar el historial', COALESCE(p.actualizado_en, p.creado_en)
FROM pedidos p
WHERE NOT EXISTS (SELECT 1 FROM pedido_historial h WHERE h.pedido_id = p.id);

-- ── 3) Archivo de pedidos ───────────────────────────────────
-- archivado = TRUE → sale de "Por atender" y pasa al "Historial" (se sigue contando en reportes y ventas)
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS archivado     BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS archivado_en  TIMESTAMP;
CREATE INDEX IF NOT EXISTS idx_pedidos_archivado ON pedidos (archivado, creado_en DESC);

-- ── 4) Configuración ────────────────────────────────────────
INSERT INTO configuracion_tienda (clave, valor, descripcion) VALUES
  ('pedidos_autoarchivar_dias', '7', 'Dias despues de entregado/cancelado para pasar un pedido al historial (0 = solo manual)'),
  ('remitente_nombre',    'Yerbateras', 'Remitente en la etiqueta: nombre'),
  ('remitente_direccion', '',           'Remitente en la etiqueta: direccion'),
  ('remitente_ciudad',    '',           'Remitente en la etiqueta: ciudad y departamento'),
  ('remitente_telefono',  '',           'Remitente en la etiqueta: telefono')
ON CONFLICT (clave) DO NOTHING;
