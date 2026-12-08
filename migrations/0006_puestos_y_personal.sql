-- Puestos (roles) y personal por agencia.

-- Puesto de cada persona. Define sus permisos base y hasta dónde puede administrar a otros:
-- director > gerente > valuador / vendedor / patio
ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'vendedor';
UPDATE users SET role = 'director' WHERE permissions LIKE '%"usuarios.gestionar"%';
UPDATE users SET role = 'valuador' WHERE role = 'vendedor' AND permissions LIKE '%"carros.agregar"%';

-- Agencias a las que pertenece cada persona (un gerente puede llevar varias).
CREATE TABLE user_agencies (
  user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  agency_id TEXT NOT NULL REFERENCES agencies(id),
  PRIMARY KEY (user_id, agency_id)
);
INSERT OR IGNORE INTO user_agencies (user_id, agency_id) SELECT id, agency_id FROM users WHERE agency_id IS NOT NULL;
CREATE INDEX idx_user_agencies_agency ON user_agencies(agency_id);

-- Historial de cambios a cada persona: quién la aprobó, le cambió el puesto, la agregó o quitó de una agencia…
CREATE TABLE user_events (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_id   TEXT REFERENCES users(id),
  message    TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_user_events_user ON user_events(user_id, created_at);
CREATE INDEX idx_events_tipo ON car_events(type, created_at);
