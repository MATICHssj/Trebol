-- Panel por puesto: la meta de ventas de cada asesor. La caseta firma cada auto que deja salir.

-- Autos que debe vender al mes; la pone su gerente (NULL = sin meta)
ALTER TABLE users ADD COLUMN sales_goal INTEGER;

-- Firma de quien cuidaba la salida (PNG como data URI) y quién se llevó el auto
ALTER TABLE gate_checks ADD COLUMN signature TEXT;
ALTER TABLE gate_checks ADD COLUMN taken_by TEXT;
