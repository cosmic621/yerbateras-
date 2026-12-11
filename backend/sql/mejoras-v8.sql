-- ============================================================
--  MEJORAS V8  ·  Descuento automático por compra
--   Un porcentaje de descuento sobre el total de los productos del carrito (sin contar el envío).
--   Se configura en Admin → Cupones → "Descuento por compra".
--
--  Ejecutar DESPUES de mejoras-v7.sql:   psql -d yerbateras -f sql/mejoras-v8.sql
--  Es seguro correrlo mas de una vez (el backend tambien lo aplica solo al arrancar,
--  salvo que pongas AUTO_MIGRAR=false).
-- ============================================================

INSERT INTO configuracion_tienda (clave, valor, descripcion) VALUES
  ('descuento_compra_activo',     'true', 'Descuento automatico por compra activado (true/false)'),
  ('descuento_compra_porcentaje', '5',    'Porcentaje de descuento sobre el total de los productos'),
  ('descuento_compra_minimo',     '0',    'Compra minima en COP para recibir el descuento (0 = todas las compras)')
ON CONFLICT (clave) DO NOTHING;

-- Si el pedido llevo el descuento automatico, aqui queda el porcentaje que se aplico (NULL = no se aplico, o fue un cupon)
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS descuento_auto_pct NUMERIC(5,2);
