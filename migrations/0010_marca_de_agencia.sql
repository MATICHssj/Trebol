-- Marca que vende cada agencia (Toyota, Honda, Kia…), para grupos con agencias de varias marcas.
-- Un auto nuevo solo puede ser de una agencia de su marca. NULL = la agencia no tiene marca fija (vende de todas,
-- como un lote de seminuevos o un grupo de una sola marca): no se revisa.
ALTER TABLE agencies ADD COLUMN brand TEXT;
