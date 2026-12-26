-- Operación diaria: papeles, gastos, entregas, citas y pruebas de manejo, cotizaciones, órdenes de taller,
-- avalúos de autos a cuenta, lugar y llaves de cada auto, y avisos al personal.

ALTER TABLE cars ADD COLUMN spot TEXT;                                  -- cajón o fila donde está estacionado
ALTER TABLE cars ADD COLUMN key_holder_id TEXT REFERENCES users(id);    -- quién trae las llaves…
ALTER TABLE cars ADD COLUMN key_place TEXT;                             -- …o dónde están guardadas
ALTER TABLE cars ADD COLUMN key_at TEXT;
ALTER TABLE cars ADD COLUMN sold_price INTEGER;                         -- en cuánto se vendió
ALTER TABLE cars ADD COLUMN delivered_at TEXT;                          -- cuándo se entregó al cliente (ya no está en el patio)
ALTER TABLE cars ADD COLUMN cost INTEGER;                               -- en cuánto se compró. Solo con el permiso «costos.ver»
CREATE INDEX idx_cars_vendidos ON cars(sold_at) WHERE status = 'vendido';
CREATE INDEX idx_cars_key ON cars(key_holder_id) WHERE key_holder_id IS NOT NULL;

-- Papeles de cada auto (shared/operacion.ts dice cuáles son)
CREATE TABLE car_papers (
  car_id      TEXT NOT NULL REFERENCES cars(id),
  kind        TEXT NOT NULL,
  status      TEXT NOT NULL CHECK (status IN ('si', 'falta', 'tramite', 'no_aplica')),
  expires_on  TEXT,
  note        TEXT,
  updated_by  TEXT REFERENCES users(id),
  updated_at  TEXT NOT NULL,
  PRIMARY KEY (car_id, kind)
);
CREATE INDEX idx_papers_expira ON car_papers(expires_on) WHERE expires_on IS NOT NULL;

-- Órdenes de taller
CREATE TABLE work_orders (
  id           TEXT PRIMARY KEY,
  car_id       TEXT NOT NULL REFERENCES cars(id),
  agency_id    TEXT REFERENCES agencies(id),       -- taller registrado…
  shop_name    TEXT,                               -- …o escrito a mano
  work         TEXT NOT NULL,                      -- qué se le va a hacer
  estimate     INTEGER,                            -- cuánto dijeron que cuesta
  final_cost   INTEGER,                            -- cuánto costó
  promised_on  TEXT,                               -- para cuándo lo prometieron
  status       TEXT NOT NULL DEFAULT 'abierta' CHECK (status IN ('abierta', 'terminada', 'cancelada')),
  created_by   TEXT NOT NULL REFERENCES users(id),
  created_at   TEXT NOT NULL,
  closed_by    TEXT REFERENCES users(id),
  closed_at    TEXT,
  close_notes  TEXT
);
CREATE INDEX idx_ordenes_car ON work_orders(car_id);
CREATE INDEX idx_ordenes_abiertas ON work_orders(promised_on) WHERE status = 'abierta';

-- Gastos de cada auto (lo que se le mete para venderlo)
CREATE TABLE expenses (
  id           TEXT PRIMARY KEY,
  car_id       TEXT NOT NULL REFERENCES cars(id),
  kind         TEXT NOT NULL,
  description  TEXT,
  amount       INTEGER NOT NULL,
  spent_on     TEXT NOT NULL,
  order_id     TEXT REFERENCES work_orders(id),
  created_by   TEXT NOT NULL REFERENCES users(id),
  created_at   TEXT NOT NULL
);
CREATE INDEX idx_gastos_car ON expenses(car_id);

-- Entrega al cliente de un auto vendido: lo que falta, firma y fecha
CREATE TABLE deliveries (
  car_id        TEXT PRIMARY KEY REFERENCES cars(id),
  scheduled_on  TEXT,
  items         TEXT NOT NULL DEFAULT '{}',        -- {"pago": {"by": "Nombre", "at": "ISO"}}
  signature     TEXT,                              -- firma dibujada (PNG en data URI)
  signed_name   TEXT,
  signed_at     TEXT,
  delivered_at  TEXT,
  delivered_by  TEXT REFERENCES users(id),
  updated_at    TEXT NOT NULL
);

-- Citas y pruebas de manejo
CREATE TABLE appointments (
  id            TEXT PRIMARY KEY,
  kind          TEXT NOT NULL CHECK (kind IN ('visita', 'prueba')),
  car_id        TEXT REFERENCES cars(id),
  agency_id     TEXT NOT NULL REFERENCES agencies(id),
  client_name   TEXT NOT NULL,
  client_phone  TEXT,
  seller_id     TEXT NOT NULL REFERENCES users(id),
  starts_at     TEXT NOT NULL,
  notes         TEXT,
  status        TEXT NOT NULL DEFAULT 'agendada' CHECK (status IN ('agendada', 'en_prueba', 'hecha', 'no_vino', 'cancelada')),
  license_ok    INTEGER NOT NULL DEFAULT 0,        -- el asesor revisó la licencia de manejo
  out_at        TEXT,
  back_at       TEXT,
  result        TEXT,
  created_by    TEXT NOT NULL REFERENCES users(id),
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
CREATE INDEX idx_citas_fecha ON appointments(starts_at);
CREATE INDEX idx_citas_car ON appointments(car_id);
-- Un auto solo puede estar en una prueba de manejo a la vez, y un asesor solo puede llevar una
CREATE UNIQUE INDEX idx_prueba_car ON appointments(car_id) WHERE status = 'en_prueba';
CREATE UNIQUE INDEX idx_prueba_asesor ON appointments(seller_id) WHERE status = 'en_prueba';

-- Cotizaciones con crédito
CREATE TABLE quotes (
  id            TEXT PRIMARY KEY,
  car_id        TEXT NOT NULL REFERENCES cars(id),
  client_name   TEXT NOT NULL,
  client_phone  TEXT,
  price         INTEGER NOT NULL,
  down          INTEGER NOT NULL,                  -- enganche
  months        INTEGER NOT NULL,                  -- 0 = de contado
  rate          REAL NOT NULL,                     -- tasa anual, sin IVA
  fee_pct       REAL NOT NULL,                     -- comisión por apertura, sin IVA
  monthly       INTEGER NOT NULL,
  valid_until   TEXT NOT NULL,
  created_by    TEXT NOT NULL REFERENCES users(id),
  created_at    TEXT NOT NULL
);
CREATE INDEX idx_cotizaciones_car ON quotes(car_id);

-- Avalúos de autos que un cliente deja a cuenta
CREATE TABLE appraisals (
  id            TEXT PRIMARY KEY,
  agency_id     TEXT NOT NULL REFERENCES agencies(id),
  client_name   TEXT NOT NULL,
  client_phone  TEXT,
  brand         TEXT NOT NULL,
  model         TEXT NOT NULL,
  version       TEXT,
  year          INTEGER,
  color         TEXT,
  mileage       INTEGER,
  transmission  TEXT,
  plates        TEXT,
  vin           TEXT,
  points        TEXT NOT NULL DEFAULT '{}',        -- {"motor": {"v": "bien", "n": "nota"}}
  notes         TEXT,
  repairs       INTEGER,                           -- cuánto costaría dejarlo listo
  offer         INTEGER,                           -- cuánto se ofrece
  status        TEXT NOT NULL DEFAULT 'revision' CHECK (status IN ('revision', 'ofrecido', 'aceptado', 'rechazado')),
  created_by    TEXT NOT NULL REFERENCES users(id),
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  offered_by    TEXT REFERENCES users(id),
  offered_at    TEXT,
  closed_by     TEXT REFERENCES users(id),
  closed_at     TEXT,
  close_notes   TEXT,
  car_id        TEXT REFERENCES cars(id)           -- el auto que se dio de alta al aceptarlo
);
CREATE INDEX idx_avaluos_estado ON appraisals(status, updated_at);
CREATE TABLE appraisal_photos (
  id            TEXT PRIMARY KEY,
  appraisal_id  TEXT NOT NULL REFERENCES appraisals(id),
  mime          TEXT NOT NULL,
  data          BLOB NOT NULL,
  size          INTEGER NOT NULL,
  created_by    TEXT REFERENCES users(id),
  created_at    TEXT NOT NULL,
  r2            INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_fotos_avaluo ON appraisal_photos(appraisal_id);

-- Guardias: quién se queda más tiempo en cada agencia (cierre, fin de semana, apertura)
CREATE TABLE guards (
  id          TEXT PRIMARY KEY,
  agency_id   TEXT NOT NULL REFERENCES agencies(id),
  user_id     TEXT NOT NULL REFERENCES users(id),
  day         TEXT NOT NULL,                       -- AAAA-MM-DD
  kind        TEXT NOT NULL,
  starts      TEXT NOT NULL,                       -- HH:MM
  ends        TEXT NOT NULL,
  note        TEXT,
  swap_to     TEXT REFERENCES users(id),           -- a quién le pidió que la cubra (hasta que acepte)
  created_by  TEXT NOT NULL REFERENCES users(id),
  created_at  TEXT NOT NULL,
  UNIQUE (user_id, day)
);
CREATE INDEX idx_guardias_dia ON guards(day, agency_id);

-- Avisos a cada persona (la campana) y los teléfonos donde los quiere recibir
CREATE TABLE notices (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id),
  kind        TEXT NOT NULL,
  title       TEXT NOT NULL,
  body        TEXT,
  link        TEXT NOT NULL,
  dedupe      TEXT,                                -- para no repetir el mismo recordatorio
  created_at  TEXT NOT NULL,
  read_at     TEXT
);
CREATE INDEX idx_avisos_persona ON notices(user_id, created_at);
CREATE UNIQUE INDEX idx_avisos_unico ON notices(user_id, dedupe) WHERE dedupe IS NOT NULL;
CREATE TABLE push_subs (
  endpoint    TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id),
  p256dh      TEXT NOT NULL,
  auth        TEXT NOT NULL,
  created_at  TEXT NOT NULL
);
CREATE INDEX idx_push_persona ON push_subs(user_id);

-- Ajustes de operación (hoy: las condiciones de crédito con las que se cotiza)
CREATE TABLE settings (
  key         TEXT PRIMARY KEY,
  value       TEXT NOT NULL,
  updated_by  TEXT REFERENCES users(id),
  updated_at  TEXT NOT NULL
);

-- Permisos nuevos «Costos y ganancia» y «Reporte de ventas»: para quien ya es gerente o Dirección
UPDATE users SET permissions = json_insert(permissions, '$[#]', 'costos.ver')
 WHERE role IN ('director', 'gerente_general', 'gerente', 'gerente_nuevos', 'gerente_seminuevos') AND permissions NOT LIKE '%"costos.ver"%';
UPDATE users SET permissions = json_insert(permissions, '$[#]', 'ventas.reporte')
 WHERE role IN ('director', 'gerente_general', 'gerente', 'gerente_nuevos', 'gerente_seminuevos') AND permissions NOT LIKE '%"ventas.reporte"%';
