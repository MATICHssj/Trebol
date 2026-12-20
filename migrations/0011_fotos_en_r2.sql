-- Las fotos pueden guardarse en R2 (almacenamiento de archivos de Cloudflare) en vez de dentro de la base.
-- r2 = 1: el archivo está en R2 con la clave fotos/<id> y la columna data queda vacía.
ALTER TABLE photos ADD COLUMN r2 INTEGER NOT NULL DEFAULT 0;
