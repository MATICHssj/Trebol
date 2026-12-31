-- Puestos de lavado y preparación y de taller, lista de cosas por hacer en cada orden, comisiones y búsqueda más rápida.

-- Cosas por hacer de la orden: [{"n": "Cambiar balatas", "by": "Ana", "at": "2026-…"}]; by y at, cuando ya se hizo
ALTER TABLE work_orders ADD COLUMN tasks TEXT;
CREATE INDEX idx_ordenes_taller ON work_orders(agency_id, status);

-- Cuánto se paga por vender. seller_id vacío = la regla de la agencia; con persona = solo para ella.
CREATE TABLE commissions (
  agency_id    TEXT NOT NULL REFERENCES agencies(id),
  condition    TEXT NOT NULL,                      -- nuevo | seminuevo
  seller_id    TEXT NOT NULL DEFAULT '',
  kind         TEXT NOT NULL CHECK (kind IN ('precio', 'ganancia', 'fijo')),
  value        REAL NOT NULL,                      -- % o pesos por auto
  bonus_cars   INTEGER,                            -- con cuántos autos al mes se gana el bono…
  bonus_amount INTEGER,                            -- …y de cuánto es
  updated_by   TEXT REFERENCES users(id),
  updated_at   TEXT NOT NULL,
  PRIMARY KEY (agency_id, condition, seller_id)
);

CREATE INDEX idx_cars_activos ON cars(home_agency_id, status) WHERE deleted_at IS NULL;
CREATE INDEX idx_cars_recientes ON cars(updated_at) WHERE deleted_at IS NULL;

-- Los gerentes pueden dar los dos permisos nuevos
UPDATE users SET permissions = json_insert(permissions, '$[#]', 'autos.preparar', '$[#]', 'taller.trabajar')
 WHERE role IN ('director', 'gerente_general', 'gerente', 'gerente_nuevos', 'gerente_seminuevos') AND permissions NOT LIKE '%autos.preparar%';
