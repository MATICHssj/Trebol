-- Más puestos de gerencia y línea (nuevos / seminuevos) de cada persona.
--
-- Jerarquía de puestos (columna users.role):
--   director > gerente_general (todas las agencias) > gerente (de agencia)
--   > gerente_nuevos / gerente_seminuevos > valuador / vendedor / patio
-- Cada quien administra solo a quien tiene un puesto más bajo; Dirección, a todos.

-- Línea de la persona: 'nuevo', 'seminuevo' o NULL (las dos).
-- Quien es de una línea solo da de alta, edita, quita y publica carros de esa línea.
-- Los gerentes de nuevos y de seminuevos la traen fija por su puesto.
ALTER TABLE users ADD COLUMN area TEXT CHECK (area IS NULL OR area IN ('nuevo', 'seminuevo'));
