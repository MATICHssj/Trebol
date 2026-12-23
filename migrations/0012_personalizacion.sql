-- Personalización de la agencia (nombre, colores, logo) hecha desde la app. Lo que no esté aquí sale de clientes/<id>.json.
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_by TEXT REFERENCES users(id),
  updated_at TEXT NOT NULL
);
