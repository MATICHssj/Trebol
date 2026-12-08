-- Esquema inicial del inventario de carros Trébol

CREATE TABLE agencies (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  address     TEXT,
  phone       TEXT,
  active      INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL
);

CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  phone         TEXT,
  password_hash TEXT NOT NULL,
  -- pendiente | activo | desactivado | rechazado
  status        TEXT NOT NULL DEFAULT 'pendiente',
  -- arreglo JSON con las claves de permiso (ver shared/permisos.ts)
  permissions   TEXT NOT NULL DEFAULT '[]',
  agency_id     TEXT REFERENCES agencies(id),
  created_at    TEXT NOT NULL,
  approved_by   TEXT,
  approved_at   TEXT,
  last_login_at TEXT
);

CREATE TABLE sessions (
  token_hash  TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL,
  expires_at  TEXT NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE cars (
  id             TEXT PRIMARY KEY,
  stock_number   TEXT,
  vin            TEXT,
  plates         TEXT,
  brand          TEXT NOT NULL,
  model          TEXT NOT NULL,
  version        TEXT,
  year           INTEGER,
  color          TEXT,
  mileage        INTEGER,
  transmission   TEXT,
  price          INTEGER,
  -- disponible | apartado | vendido | taller
  status         TEXT NOT NULL DEFAULT 'disponible',
  notes          TEXT,
  -- agencia donde está (si va en tránsito: agencia de donde salió)
  agency_id      TEXT REFERENCES agencies(id),
  -- movimiento abierto (en tránsito) o NULL
  transit_id     TEXT,
  cover_photo_id TEXT,
  search_text    TEXT NOT NULL DEFAULT '',
  created_by     TEXT,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL,
  deleted_at     TEXT
);
CREATE INDEX idx_cars_agency ON cars(agency_id);
CREATE INDEX idx_cars_status ON cars(status);

CREATE TABLE movements (
  id             TEXT PRIMARY KEY,
  car_id         TEXT NOT NULL REFERENCES cars(id),
  from_agency_id TEXT REFERENCES agencies(id),
  to_agency_id   TEXT NOT NULL REFERENCES agencies(id),
  -- quién se lleva el carro: un usuario o un nombre libre
  driver_id      TEXT REFERENCES users(id),
  driver_name    TEXT,
  -- transito | entregado | cancelado
  status         TEXT NOT NULL DEFAULT 'transito',
  notes          TEXT,
  started_by     TEXT REFERENCES users(id),
  started_at     TEXT NOT NULL,
  closed_by      TEXT REFERENCES users(id),
  closed_at      TEXT,
  close_notes    TEXT
);
CREATE INDEX idx_movements_car ON movements(car_id);
CREATE INDEX idx_movements_status ON movements(status);

CREATE TABLE car_events (
  id          TEXT PRIMARY KEY,
  car_id      TEXT NOT NULL REFERENCES cars(id),
  user_id     TEXT REFERENCES users(id),
  -- creado | editado | estado | salida | llegada | cancelado | foto | eliminado
  type        TEXT NOT NULL,
  message     TEXT NOT NULL,
  created_at  TEXT NOT NULL
);
CREATE INDEX idx_events_car ON car_events(car_id, created_at);
CREATE INDEX idx_events_created ON car_events(created_at);

CREATE TABLE photos (
  id          TEXT PRIMARY KEY,
  car_id      TEXT NOT NULL REFERENCES cars(id),
  mime        TEXT NOT NULL,
  data        BLOB NOT NULL,
  size        INTEGER NOT NULL,
  created_by  TEXT REFERENCES users(id),
  created_at  TEXT NOT NULL
);
CREATE INDEX idx_photos_car ON photos(car_id);
