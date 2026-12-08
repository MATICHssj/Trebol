-- Reglas para que el inventario no se contradiga cuando varias personas registran a la vez,
-- reportes de ubicación y tipo de carro (nuevo o seminuevo).

-- 1) Un carro solo puede tener UN traslado abierto. Si dos personas registran la salida
--    del mismo carro al mismo tiempo, la segunda falla y ve quién lo registró primero.
CREATE UNIQUE INDEX idx_un_traslado_abierto_por_carro ON movements(car_id) WHERE status = 'transito';

-- 2) Un traslado cerrado (entregado o cancelado) ya no se puede cambiar: así nadie
--    "confirma" o "cancela" dos veces el mismo traslado.
CREATE TRIGGER traslado_cerrado_inmutable
BEFORE UPDATE ON movements
WHEN OLD.status != 'transito'
BEGIN
  SELECT RAISE(ABORT, 'TRASLADO_CERRADO');
END;

-- 3) Nuevo o seminuevo
ALTER TABLE cars ADD COLUMN condition TEXT NOT NULL DEFAULT 'seminuevo';
CREATE INDEX idx_cars_condition ON cars(condition);

-- 4) Reportes de ubicación: alguien ve el carro en otro lugar del que dice la app.
--    No sobrescribe nada; queda como aviso hasta que alguien con permiso lo resuelve.
CREATE TABLE reports (
  id          TEXT PRIMARY KEY,
  car_id      TEXT NOT NULL REFERENCES cars(id),
  agency_id   TEXT REFERENCES agencies(id),
  notes       TEXT,
  -- abierto | confirmado | descartado
  status      TEXT NOT NULL DEFAULT 'abierto',
  created_by  TEXT REFERENCES users(id),
  created_at  TEXT NOT NULL,
  resolved_by TEXT REFERENCES users(id),
  resolved_at TEXT,
  resolution  TEXT
);
CREATE INDEX idx_reports_car ON reports(car_id, status);
CREATE INDEX idx_reports_status ON reports(status, created_at);
CREATE UNIQUE INDEX idx_un_reporte_abierto_por_persona ON reports(car_id, created_by) WHERE status = 'abierto';

CREATE INDEX idx_movements_started ON movements(started_at);
CREATE INDEX idx_movements_driver ON movements(driver_id, status);

-- 5) Una persona no puede aparecer llevando dos carros a la vez. Si hay que mover varios
--    en grúa, se registra con un nombre libre (p. ej. "Grúa") en lugar de una persona.
CREATE UNIQUE INDEX idx_un_traslado_abierto_por_chofer ON movements(driver_id) WHERE status = 'transito' AND driver_id IS NOT NULL;
