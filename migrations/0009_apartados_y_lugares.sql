-- Apartados y ventas con nombre, permiso para apartar y vender, y registro de cambios a los lugares.

-- Apartado: para quién, quién lo apartó y hasta cuándo. Venta: quién la cerró y cuándo.
ALTER TABLE cars ADD COLUMN reserved_by TEXT REFERENCES users(id);
ALTER TABLE cars ADD COLUMN reserved_for TEXT;
ALTER TABLE cars ADD COLUMN reserved_until TEXT;
ALTER TABLE cars ADD COLUMN sold_by TEXT REFERENCES users(id);
ALTER TABLE cars ADD COLUMN sold_at TEXT;
CREATE INDEX idx_cars_sold ON cars(sold_by, sold_at);

-- Permiso nuevo «Apartar y vender» (carros.vender): lo tienen por su puesto los asesores y todos los gerentes.
-- Se agrega al final de la lista JSON de permisos sin depender de funciones JSON.
UPDATE users
   SET permissions = CASE WHEN permissions = '[]' THEN '["carros.vender"]'
                          ELSE substr(permissions, 1, length(permissions) - 1) || ',"carros.vender"]' END
 WHERE role IN ('director', 'gerente_general', 'gerente', 'gerente_nuevos', 'gerente_seminuevos', 'vendedor')
   AND permissions NOT LIKE '%"carros.vender"%'
   AND permissions LIKE '[%]';

-- Cambios a agencias, bodegas y talleres: quién lo creó, editó, puso en el mapa, desactivó o eliminó.
-- Sin llave foránea a agencies para conservar el historial de un lugar eliminado.
CREATE TABLE agency_events (
  id          TEXT PRIMARY KEY,
  agency_id   TEXT NOT NULL,
  agency_name TEXT NOT NULL,
  actor_id    TEXT REFERENCES users(id),
  message     TEXT NOT NULL,
  created_at  TEXT NOT NULL
);
CREATE INDEX idx_agency_events_created ON agency_events(created_at);
CREATE INDEX idx_agency_events_agency ON agency_events(agency_id, created_at);
