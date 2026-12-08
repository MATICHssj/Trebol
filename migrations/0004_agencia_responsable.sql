-- De qué agencia es cada carro (su inventario), aparte de dónde está físicamente.
-- Así una agencia ve sus carros aunque estén en un taller o prestados en otra agencia.
ALTER TABLE cars ADD COLUMN home_agency_id TEXT REFERENCES agencies(id);
UPDATE cars SET home_agency_id = agency_id WHERE home_agency_id IS NULL;
CREATE INDEX idx_cars_home ON cars(home_agency_id);

-- Un traslado puede ser un traspaso: al llegar, el carro pasa a ser de la agencia destino.
ALTER TABLE movements ADD COLUMN transfer INTEGER NOT NULL DEFAULT 0;
