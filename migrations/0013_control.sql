-- Control de salidas (caseta), preparación de cada auto para la venta y medición de resultados.

-- Preparación: por qué etapa va cada auto desde que entra hasta que está listo para venderse.
-- Cada renglón es una etapa; la que no tiene left_at es en la que va ahora (solo puede haber una).
ALTER TABLE cars ADD COLUMN ready_at TEXT;                    -- cuándo quedó listo para venderse
CREATE TABLE prep_steps (
  id          TEXT PRIMARY KEY,
  car_id      TEXT NOT NULL REFERENCES cars(id),
  stage       TEXT NOT NULL,                                  -- ver ETAPAS en shared/control.ts
  entered_at  TEXT NOT NULL,
  entered_by  TEXT REFERENCES users(id),
  left_at     TEXT,
  left_by     TEXT REFERENCES users(id),
  notes       TEXT
);
CREATE INDEX idx_prep_car ON prep_steps(car_id, entered_at);
CREATE UNIQUE INDEX idx_prep_abierta ON prep_steps(car_id) WHERE left_at IS NULL;

-- Caseta: cada auto que se revisó al salir y si tenía registro.
CREATE TABLE gate_checks (
  id           TEXT PRIMARY KEY,
  car_id       TEXT NOT NULL REFERENCES cars(id),
  agency_id    TEXT NOT NULL REFERENCES agencies(id),
  user_id      TEXT NOT NULL REFERENCES users(id),
  authorized   INTEGER NOT NULL,                              -- 1 = había registro que lo dejaba salir
  reason       TEXT NOT NULL,                                 -- traslado | prueba | entregado | sin_registro | otro_lugar
  outcome      TEXT NOT NULL CHECK (outcome IN ('salio', 'detenido')),
  movement_id  TEXT REFERENCES movements(id),
  notes        TEXT,
  created_at   TEXT NOT NULL
);
CREATE INDEX idx_caseta_lugar ON gate_checks(agency_id, created_at);
CREATE INDEX idx_caseta_auto ON gate_checks(car_id, created_at);

-- Cuánto se tarda alguien en encontrar un auto, con la app y sin ella (para comparar antes y después).
CREATE TABLE searches (
  id          TEXT PRIMARY KEY,
  agency_id   TEXT NOT NULL REFERENCES agencies(id),
  user_id     TEXT NOT NULL REFERENCES users(id),
  with_app    INTEGER NOT NULL,
  seconds     INTEGER NOT NULL,
  found       INTEGER NOT NULL DEFAULT 1,
  notes       TEXT,
  created_at  TEXT NOT NULL
);
CREATE INDEX idx_busquedas_lugar ON searches(agency_id, created_at);

-- Permiso para revisar salidas: lo recibe quien ya movía autos. Hay además un puesto «Caseta» que solo tiene este permiso.
UPDATE users SET permissions = json_insert(permissions, '$[#]', 'caseta.revisar')
 WHERE json_valid(permissions) AND permissions LIKE '%"carros.mover"%' AND permissions NOT LIKE '%"caseta.revisar"%';
