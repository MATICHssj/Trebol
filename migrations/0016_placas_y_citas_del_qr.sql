-- La foto de las placas va aparte de las fotos del auto: esa nunca se le enseña a un cliente. Una por auto.
CREATE TABLE plate_photos (
  id          TEXT PRIMARY KEY,
  car_id      TEXT NOT NULL UNIQUE REFERENCES cars(id),
  mime        TEXT NOT NULL,
  data        BLOB NOT NULL,
  size        INTEGER NOT NULL,
  created_by  TEXT REFERENCES users(id),
  created_at  TEXT NOT NULL,
  r2          INTEGER NOT NULL DEFAULT 0
);

-- Cita que pidió un cliente al escanear el auto: el asesor la confirma con él
ALTER TABLE appointments ADD COLUMN to_confirm INTEGER NOT NULL DEFAULT 0;
