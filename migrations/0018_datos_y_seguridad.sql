-- Datos y seguridad: equipos con sesión, verificación en dos pasos, accesos, hoja de cada mes y fotos chicas.

-- Desde qué equipo se abrió cada sesión y cuándo se usó por última vez
ALTER TABLE sessions ADD COLUMN id TEXT;
ALTER TABLE sessions ADD COLUMN device TEXT;
ALTER TABLE sessions ADD COLUMN last_seen_at TEXT;
UPDATE sessions SET id = lower(hex(randomblob(8))), last_seen_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now');

ALTER TABLE users ADD COLUMN totp_secret TEXT;                       -- verificación en dos pasos encendida
ALTER TABLE users ADD COLUMN totp_new TEXT;                          -- empezó a encenderla y falta confirmarla
ALTER TABLE users ADD COLUMN totp_step INTEGER NOT NULL DEFAULT 0;   -- último código usado: ninguno sirve dos veces
ALTER TABLE users ADD COLUMN recovery_codes TEXT;                    -- huellas de los códigos de respaldo (JSON)

-- Entradas y acciones delicadas. Se guarda un año.
CREATE TABLE access_log (
  id          TEXT PRIMARY KEY,
  user_id     TEXT REFERENCES users(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL,                      -- entro | equipo | fallo | cerro | dos_pasos | bajo | borro | ajuste
  detail      TEXT NOT NULL,
  device      TEXT,
  created_at  TEXT NOT NULL
);
CREATE INDEX idx_access_fecha ON access_log(created_at);
CREATE INDEX idx_access_persona ON access_log(user_id, created_at);

-- La hoja de cada mes, como quedó al cerrarlo: ventas, comisiones, inventario y taller. Sin datos de clientes.
CREATE TABLE month_closes (
  month       TEXT PRIMARY KEY,                   -- AAAA-MM
  data        TEXT NOT NULL,
  created_at  TEXT NOT NULL
);

-- La foto en chico, para las listas; y es la que se queda de portada cuando se borran las fotos de un auto entregado
ALTER TABLE photos ADD COLUMN mini BLOB;
ALTER TABLE photos ADD COLUMN mini_size INTEGER NOT NULL DEFAULT 0;
ALTER TABLE photos ADD COLUMN only_mini INTEGER NOT NULL DEFAULT 0;
-- 1 = no borrar sus fotos (una queja, un seguro)
ALTER TABLE cars ADD COLUMN keep_files INTEGER NOT NULL DEFAULT 0;
CREATE INDEX idx_cars_entregados ON cars(delivered_at) WHERE delivered_at IS NOT NULL;
