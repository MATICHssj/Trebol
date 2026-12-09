-- Conteo de patio (pasar lista a los carros de una agencia) y última vez que alguien vio cada carro.

-- Última vez que alguien vio el carro físicamente: en un conteo de patio o al confirmar su llegada.
ALTER TABLE cars ADD COLUMN seen_at TEXT;
ALTER TABLE cars ADD COLUMN seen_by TEXT REFERENCES users(id);
ALTER TABLE cars ADD COLUMN seen_agency_id TEXT REFERENCES agencies(id);

-- Cada conteo terminado: quién lo hizo, dónde y qué resultó.
CREATE TABLE counts (
  id          TEXT PRIMARY KEY,
  agency_id   TEXT NOT NULL REFERENCES agencies(id),
  user_id     TEXT NOT NULL REFERENCES users(id),
  started_at  TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  -- Cuántos decía la app que había, cuántos se encontraron, cuántos faltaron y cuántos había de más
  expected    INTEGER NOT NULL,
  found       INTEGER NOT NULL,
  missing     INTEGER NOT NULL,
  extra       INTEGER NOT NULL,
  notes       TEXT
);
CREATE INDEX idx_counts_agency ON counts(agency_id, created_at);
CREATE INDEX idx_counts_created ON counts(created_at);

-- Resultado de cada carro en el conteo
CREATE TABLE count_items (
  count_id  TEXT NOT NULL REFERENCES counts(id) ON DELETE CASCADE,
  car_id    TEXT NOT NULL REFERENCES cars(id),
  -- encontrado: estaba donde dice la app; faltante: la app dice que está aquí y no se encontró;
  -- de_mas: se encontró aquí aunque la app dice que está en otro lugar
  result    TEXT NOT NULL CHECK (result IN ('encontrado', 'faltante', 'de_mas')),
  PRIMARY KEY (count_id, car_id)
);
CREATE INDEX idx_count_items_car ON count_items(car_id);
