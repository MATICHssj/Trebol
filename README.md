# Trébol · Inventario de carros entre agencias

App para saber **dónde está cada carro**, **quién lo movió** y **en qué estado está**, en un grupo de agencias de seminuevos.

- **Buscador**: por marca, modelo, color, año, placas, VIN, número de inventario o notas. Filtros por agencia, «en camino» y estado.
- **Movimientos**: «Registrar salida» deja el carro *en camino* (de dónde a dónde y quién lo lleva) hasta que alguien **confirma la llegada**. También se puede cancelar el traslado.
- **Códigos QR**: cada carro tiene una etiqueta imprimible. Al escanearla (desde la app o con la cámara del celular) se abre su ficha.
- **Historial por carro**: alta, salidas, llegadas, cambios de estado, precio y datos, con quién y cuándo.
- **Cuentas con registro y aprobación**: cualquiera se registra; un administrador aprueba y marca los permisos de cada persona.
- **Permisos a la medida**: agregar, editar, eliminar, mover carros, exportar, gestionar agencias y gestionar usuarios.
- **Resumen**: carros por agencia y estado, carros en camino (con aviso si llevan más de un día) y actividad reciente.
- **Exportar a Excel**: inventario completo y bitácora de movimientos (.xlsx).
- **Fotos opcionales**: se reducen en el celular antes de subirlas.
- **Instalable**: como app en Android, iPhone y computadora (PWA), y como APK de Android.

## Cómo está hecha

| Parte | Tecnología |
| --- | --- |
| Interfaz | React + Vite + Tailwind, PWA (`src/`) |
| API | Cloudflare Worker con Hono (`worker/`) |
| Base de datos | Cloudflare D1, que es SQLite (`migrations/`); las fotos también se guardan ahí |
| Tipos compartidos | `shared/` (permisos, tipos, normalización de texto) |
| APK Android | Capacitor (`android/`), carga la versión publicada |

Todo corre en el plan gratuito de Cloudflare.

## Desarrollo local

```bash
npm install
npm run db:migrate:local      # crea las tablas en la base local
npm run db:seed:local         # datos de ejemplo; las contraseñas quedan en seed/credenciales.txt
npm run dev                   # http://localhost:5173
```

La primera cuenta que se registra en una base vacía queda como administrador.

## Publicar en Cloudflare

```bash
npx wrangler d1 create trebol           # copia el database_id a wrangler.jsonc
npm run db:migrate:remote
npm run deploy
```

Para cargar los datos de ejemplo en la base publicada: `npx wrangler d1 execute trebol --remote --file=seed/demo.sql` (**borra todo lo que haya**).

## APK de Android

El proyecto `android/` es una envoltura de Capacitor que abre la URL publicada (ver `capacitor.config.json`), así que los cambios a la web llegan solos a la app sin volver a instalar el APK. Para compilarlo se necesitan el JDK 21 y el Android SDK:

```bash
npx cap sync android
cd android && ./gradlew assembleDebug    # android/app/build/outputs/apk/debug/app-debug.apk
```

Copia el APK a `public/descargas/trebol.apk` antes de `npm run deploy` y aparecerá el botón «Descargar APK» en la página «Instalar la app».
