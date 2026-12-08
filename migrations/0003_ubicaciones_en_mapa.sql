-- Ubicaciones en el mapa: además de agencias puede haber talleres, bodegas u otros lugares.
ALTER TABLE agencies ADD COLUMN kind TEXT NOT NULL DEFAULT 'agencia'; -- agencia | taller | bodega | otro
ALTER TABLE agencies ADD COLUMN lat REAL;
ALTER TABLE agencies ADD COLUMN lng REAL;
ALTER TABLE agencies ADD COLUMN maps_url TEXT;
ALTER TABLE agencies ADD COLUMN notes TEXT;
