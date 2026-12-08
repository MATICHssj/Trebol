-- Catálogo para clientes: qué carros se publican, precio de oferta, promoción y descripción.
ALTER TABLE cars ADD COLUMN published INTEGER NOT NULL DEFAULT 1;
ALTER TABLE cars ADD COLUMN sale_price INTEGER;
ALTER TABLE cars ADD COLUMN promo_text TEXT;
ALTER TABLE cars ADD COLUMN promo_until TEXT; -- AAAA-MM-DD (último día de la oferta), o NULL sin fecha
ALTER TABLE cars ADD COLUMN public_description TEXT;

-- Promociones generales que se muestran arriba del catálogo.
CREATE TABLE promos (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  body        TEXT,
  condition   TEXT,             -- 'nuevo' | 'seminuevo' | NULL para todos
  until       TEXT,             -- AAAA-MM-DD o NULL
  active      INTEGER NOT NULL DEFAULT 1,
  created_by  TEXT REFERENCES users(id),
  created_at  TEXT NOT NULL
);
