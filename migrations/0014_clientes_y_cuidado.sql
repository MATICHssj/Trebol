-- Seguimiento de clientes, golpes y daños, autos que se piden entre agencias y protección de cuentas.

-- Clientes interesados y en qué va cada uno.
CREATE TABLE leads (
  id            TEXT PRIMARY KEY,
  agency_id     TEXT NOT NULL REFERENCES agencies(id),
  seller_id     TEXT NOT NULL REFERENCES users(id),
  client_name   TEXT NOT NULL,
  client_phone  TEXT,
  phone_key     TEXT,                                -- últimos 10 dígitos, para no repetir al mismo cliente
  source        TEXT NOT NULL,                       -- ver ORIGENES en shared/clientes.ts
  stage         TEXT NOT NULL DEFAULT 'nuevo' CHECK (stage IN ('nuevo', 'contactado', 'cita', 'negociando', 'ganado', 'perdido')),
  car_id        TEXT REFERENCES cars(id),            -- el auto por el que preguntó
  want          TEXT,                                -- lo que busca: «Honda Civic»
  want_key      TEXT,                                -- lo mismo, como se guarda en cars.search_text
  want_kind     TEXT CHECK (want_kind IN ('nuevo', 'seminuevo')),
  year_min      INTEGER,
  budget        INTEGER,
  next_on       TEXT,                                -- cuándo hay que buscarlo otra vez (AAAA-MM-DD)
  lost_reason   TEXT,
  privacy_at    TEXT,                                -- cuándo se le dio el aviso de privacidad
  created_by    TEXT NOT NULL REFERENCES users(id),
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  closed_at     TEXT
);
CREATE INDEX idx_leads_asesor ON leads(seller_id, closed_at, next_on);
CREATE INDEX idx_leads_agencia ON leads(agency_id, closed_at);
-- Un cliente solo lo atiende un asesor a la vez
CREATE UNIQUE INDEX idx_leads_tel ON leads(phone_key) WHERE closed_at IS NULL AND phone_key IS NOT NULL;
CREATE TABLE lead_notes (
  id          TEXT PRIMARY KEY,
  lead_id     TEXT NOT NULL REFERENCES leads(id),
  user_id     TEXT REFERENCES users(id),
  message     TEXT NOT NULL,
  created_at  TEXT NOT NULL
);
CREATE INDEX idx_lead_notes ON lead_notes(lead_id, created_at);

-- Golpes, rayones y faltantes. «context» guarda quién lo había traído antes de que se viera.
CREATE TABLE damages (
  id          TEXT PRIMARY KEY,
  car_id      TEXT NOT NULL REFERENCES cars(id),
  agency_id   TEXT REFERENCES agencies(id),
  zone        TEXT NOT NULL,
  kind        TEXT NOT NULL,
  severity    TEXT NOT NULL CHECK (severity IN ('leve', 'media', 'grave')),
  notes       TEXT,
  context     TEXT,
  found_by    TEXT NOT NULL REFERENCES users(id),
  found_at    TEXT NOT NULL,
  fixed_by    TEXT REFERENCES users(id),
  fixed_at    TEXT,
  fix_notes   TEXT
);
CREATE INDEX idx_damages_car ON damages(car_id, found_at);
CREATE INDEX idx_damages_abiertos ON damages(agency_id) WHERE fixed_at IS NULL;
CREATE TABLE damage_photos (
  id          TEXT PRIMARY KEY,
  damage_id   TEXT NOT NULL REFERENCES damages(id),
  mime        TEXT NOT NULL,
  data        BLOB NOT NULL,
  size        INTEGER NOT NULL,
  created_by  TEXT REFERENCES users(id),
  created_at  TEXT NOT NULL,
  r2          INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_damage_photos ON damage_photos(damage_id);

-- Kilometraje y gasolina (en cuartos de tanque) con que salió y llegó
ALTER TABLE movements ADD COLUMN out_km INTEGER;
ALTER TABLE movements ADD COLUMN out_fuel INTEGER;
ALTER TABLE movements ADD COLUMN in_km INTEGER;
ALTER TABLE movements ADD COLUMN in_fuel INTEGER;

-- Una agencia le pide un auto a otra
CREATE TABLE car_requests (
  id              TEXT PRIMARY KEY,
  car_id          TEXT NOT NULL REFERENCES cars(id),
  from_agency_id  TEXT NOT NULL REFERENCES agencies(id),   -- donde estaba al pedirlo
  to_agency_id    TEXT NOT NULL REFERENCES agencies(id),
  needed_on       TEXT,
  notes           TEXT,
  status          TEXT NOT NULL DEFAULT 'pendiente' CHECK (status IN ('pendiente', 'aceptada', 'rechazada', 'cancelada', 'enviada')),
  answer          TEXT,
  created_by      TEXT NOT NULL REFERENCES users(id),
  created_at      TEXT NOT NULL,
  answered_by     TEXT REFERENCES users(id),
  answered_at     TEXT
);
CREATE INDEX idx_solicitudes ON car_requests(status, created_at);
CREATE UNIQUE INDEX idx_solicitud_abierta ON car_requests(car_id, to_agency_id) WHERE status IN ('pendiente', 'aceptada');
CREATE UNIQUE INDEX idx_solicitud_aceptada ON car_requests(car_id) WHERE status = 'aceptada';

-- Contraseña temporal: hasta cuándo sirve. Con ella solo se puede poner una nueva.
ALTER TABLE users ADD COLUMN temp_until TEXT;
-- Intentos de entrar (la clave es una huella del correo o de la conexión, no el dato)
CREATE TABLE login_tries (
  key         TEXT PRIMARY KEY,
  n           INTEGER NOT NULL,
  started_at  TEXT NOT NULL
);
