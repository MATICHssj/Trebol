# Trébol · Inventario de carros entre agencias

App para saber **dónde está cada carro**, **quién lo movió** y **en qué estado está**, en un grupo de agencias de seminuevos.

- **Portada**: saludo con las cifras del día, buscador, accesos rápidos (inventario, mi agencia, agregar, escanear, mapa, movimientos, catálogo, promociones), tarjetas por agencia con nuevos y seminuevos, ofertas del momento e inventario organizado por agencia, talleres y en camino.
- **Inventario sencillo**: lista agrupada por modelo con buscador, pestañas Todos/Nuevos/Seminuevos con conteos, agencia y, solo si se necesitan, más filtros.
- **Catálogo para clientes** (`/catalogo`, sin cuenta): autos disponibles con fotos, precio, precio de oferta, promociones y en qué agencia verlos (Cómo llegar, llamar, WhatsApp). No muestra placas, VIN, notas ni historial. Cada auto tiene su ficha pública.
- **Un solo QR por carro**: a un cliente le abre la ficha pública; al personal con sesión, la ficha interna. Etiqueta para el parabrisas (con precio y promoción), etiqueta interna para el llavero y cartel con el QR del catálogo para la sala de exhibición.
- **Ofertas y promociones**: con el permiso «Catálogo para clientes» se publica u oculta cada auto, se pone precio de oferta con vigencia y texto de promoción, y se administran las promociones generales del catálogo.
- **Apartados** («Mi agencia»): al entrar, cada persona ve el apartado de su agencia: lo que hay en piso (separado en nuevos y seminuevos), lo que viene llegando, sus carros que están fuera (en taller, en otra agencia o en camino), los de otras agencias que tiene y lo que salió. Puede cambiar a otra agencia o al apartado **General** del grupo, y filtrar todo a **Nuevos** o **Seminuevos**.
- **De quién es vs. dónde está**: cada carro tiene su agencia responsable aparte del lugar donde está. Un traslado puede ser **traspaso** (al llegar pasa a la otra agencia) o solo de visita.
- **Mapa de agencias y talleres**: cada lugar del grupo (agencias, talleres, bodegas u otros) en el mapa, con cuántos carros tiene, cuántos van llegando y botones de «Cómo llegar» (Google Maps y Waze).
- **Registrar lugares desde Maps**: se pega el enlace de Google Maps (también los cortos `maps.app.goo.gl`), se busca la dirección, se usa la ubicación actual o se toca el mapa.
- **Talleres**: al mandar un carro a un taller se puede marcar «En taller» en el mismo paso; al regresar, «Disponible».
- **Buscador**: por marca, modelo, color, año, placas, VIN, número de inventario o notas. Filtros por lugar, «en camino», estado y nuevo/seminuevo.
- **Nuevos y seminuevos**: cada carro dice si es nuevo o seminuevo, y se filtra por eso.
- **Traslados**: «Registrar salida» deja el carro *en camino* (de dónde a dónde, quién lo lleva y quién lo registró) hasta que alguien de la agencia que lo recibe **confirma la llegada**.
- **Bitácora de movimientos**: todos los traslados con filtros por agencia, persona, estado y fechas: quién lo llevó, quién registró la salida, quién lo recibió y cuánto tardó.
- **Avisos de ubicación**: si alguien ve un carro en otro lugar, avisa sin cambiar nada; el carro queda como «ubicación en duda» hasta que un encargado confirma o descarta el aviso.
- **Códigos QR**: cada carro tiene una etiqueta imprimible. Al escanearla (desde la app o con la cámara del celular) se abre su ficha.
- **Historial por carro**: alta, salidas, llegadas, cambios de estado, precio y datos, con quién y cuándo.
- **Puestos y personal por agencia**, de mayor a menor: Dirección › Gerente general (todas las agencias) › Gerente de agencia › Gerente de nuevos / Gerente de seminuevos › Valuador, Asesor de ventas, Patio y traslados. Cada puesto trae permisos base ajustables. Cada quien administra solo a quien tiene un puesto **más bajo** que el suyo: el gerente general, a todo el grupo salvo Dirección; el gerente de agencia, a su personal y a sus gerentes de nuevos y seminuevos; estos, al personal de su línea. Dirección administra a todos. Los gerentes ven a todo el personal, aprueban solicitudes de sus agencias y agregan o quitan gente de ellas. Cada cambio queda en el historial de la persona.
- **Línea (nuevos / seminuevos)**: cada persona puede ser de nuevos, de seminuevos o de las dos. Quien es de una sola línea (como el gerente de nuevos o una valuadora de seminuevos) solo da de alta, edita, quita y publica carros de esa línea; todos pueden buscar y mover cualquier carro.
- **Cada agencia abre su inventario**: en Inicio › Nuestras agencias, tocar una agencia abre su panel con todos sus carros (nuevos, seminuevos, llegando, fuera); tocar «Nuevos» o «Seminuevos» abre solo esa parte. Lo mismo desde el mapa y el resumen general.
- **Lo que te toca hoy**: al entrar, cada persona ve sus pendientes según su puesto: llegadas por confirmar, el carro que lleva, traslados demorados, avisos de ubicación, cuentas por aprobar, carros sin foto o sin precio, carros de lento movimiento y agencias donde toca pasar lista. Cada uno lleva directo a donde se resuelve.
- **Conteo de patio**: pasar lista a los carros de una agencia escaneando su etiqueta QR (o marcándolos en la lista). Al terminar dice cuáles faltan y cuáles están ahí aunque la app diga otra cosa, y puede dejar aviso de ubicación de esos carros. El avance se guarda si sales de la pantalla. Cada carro guarda la última vez que alguien lo vio en patio.
- **Registro de actividad**: todo lo que pasó en un solo lugar (altas, bajas, traslados, cambios, catálogo, avisos, conteos y cambios al personal), agrupado por día, con búsqueda y filtros por tipo, agencia, persona, nuevos/seminuevos y fechas, y exportación a Excel.
- **Ficha de cada persona**: tocar cualquier nombre en la app abre su ficha con puesto, agencias, cómo contactarla (llamar, WhatsApp, correo), el carro que lleva en este momento, sus cifras (altas, bajas, traslados, conteos) y su actividad reciente.
- **Días en inventario**: cada carro muestra cuántos días lleva desde su alta; el inventario se puede agrupar por antigüedad y filtrar «más de 90 días», «sin foto» o «sin precio», y el resumen muestra cuántos hay en cada rango.
- **Compartir un carro** por WhatsApp o con el menú de compartir del teléfono, con un texto listo (modelo, color, precio, promoción y, si está publicado, el enlace del catálogo).
- **Panel de administración** (gerentes y Dirección): su alcance explicado, cifras (personas a su cargo, cuentas por aprobar, apartados, vendidos del mes, ubicaciones en duda, traslados demorados), accesos a todo lo que administran, su equipo con lo que hizo cada quien en 30 días (ventas, altas, traslados, conteos) y sus agencias (último conteo, avisos, sin ubicación en el mapa).
- **¿Quién puede hacer qué?**: tabla de permisos por puesto, con qué carros y a quién administra cada uno, las reglas que siempre aplican y quién tiene permisos distintos a los de su puesto.
- **Apartar y vender**: permiso propio (asesores y gerentes) que vale para nuevos y seminuevos sin importar la línea. Al apartar se anota el cliente y hasta cuándo (la app avisa cuando vence); al vender, quién lo vendió. Cuenta en las ventas de cada persona.
- **Línea principal**: el gerente de nuevos solo administra a la gente de nuevos y solo da de alta, edita, quita y publica nuevos (igual el de seminuevos); a quien trabaja en las dos líneas lo administra el gerente de la agencia.
- **Agencias y lugares**: crear, ponerlos en el mapa, editar, desactivar (la app dice qué falta: carros, traslados, carros suyos fuera, personal), reactivar o eliminar si nunca se usó. Cada cambio queda en el registro.
- **Todo lo que parece tocable lleva a algún lado**: nombres de agencias abren su panel y nombres de personas su ficha, en la ficha del carro, la bitácora y el registro.
- **Altas y bajas**: quién dio de alta cada carro (por omisión, los valuadores) y quién lo quitó, con motivo obligatorio; los carros quitados se pueden devolver al inventario.
- **Cuentas con registro y aprobación**: cualquiera se registra eligiendo su agencia; el gerente de esa agencia (o Dirección) la aprueba y le asigna puesto.
- **Permisos a la medida**: agregar, editar, eliminar, mover carros, exportar, gestionar agencias y gestionar usuarios.
- **Resumen**: carros por agencia y estado, carros en camino (con aviso si llevan más de un día) y actividad reciente.
- **Exportar a Excel**: inventario completo y bitácora de movimientos (.xlsx).
- **Fotos opcionales**: se reducen en el celular antes de subirlas.
- **Instalable**: como app en Android, iPhone y computadora (PWA), y como APK de Android.

## Reglas para que el inventario no se contradiga

Cuando varias personas registran cosas del mismo carro, la app no adivina ni deja que una sobrescriba a otra:

| Situación | Qué hace la app |
| --- | --- |
| Dos personas registran la salida del mismo carro al mismo tiempo | Solo puede haber **un traslado abierto por carro** (regla en la base de datos). La segunda ve quién se adelantó. |
| Alguien registra que X se lleva un carro, pero X ya aparece llevando otro | **Una persona no puede llevar dos carros a la vez.** Se rechaza y se dice cuál lleva y quién lo registró. Para varios en grúa se usa un nombre libre («Grúa»). |
| Quien lleva el carro quiere confirmar su propia llegada | **Doble verificación**: la llegada la confirma quien lo recibe en la agencia destino (o alguien con permiso «Confirmar llegadas en cualquier agencia»). En talleres externos, donde no hay personal del grupo, confirma quien lo dejó. |
| Dos personas confirman (o cancelan) el mismo traslado | Un traslado cerrado **ya no se puede modificar** (regla en la base de datos). La segunda ve quién lo cerró. |
| Alguien registra con la pantalla desactualizada | Se compara con lo que esa persona vio; si cambió, se le avisa en lugar de guardar. |
| Cancelar un traslado | Solo quien lo registró, quien lo lleva o un administrador. |
| Alguien ve el carro en otro lugar del que dice la app | No cambia la ubicación: crea un **aviso** visible para todos hasta que alguien con permiso lo confirma o lo descarta. |
| Dar de alta un carro con un VIN o placas que ya existen | Se rechaza para evitar duplicados. |
| Un auto **nuevo** va a una agencia de otra marca (un Toyota a una Kia) | Puede ir de visita (exhibición, prueba de manejo), pero **no se traspasa**: sigue siendo de su agencia de marca. Los seminuevos se traspasan libres. La marca de cada agencia se pone en su ficha. |
| Se registra una salida, llegada o aviso **sin señal** (patio, taller) | Se guarda en el teléfono y se envía sola, en orden, al volver la señal, con la hora real en que se registró. Si mientras tanto alguien más movió ese carro, el servidor lo rechaza con su explicación y la app lo muestra: **nunca se guarda encima**. |

Todo queda en el historial del carro y en la bitácora.

## Cómo está hecha

| Parte | Tecnología |
| --- | --- |
| Interfaz | React + Vite + Tailwind, PWA (`src/`) |
| Mapas | Leaflet con OpenStreetMap; búsqueda de direcciones con Nominatim. En la demo, mapa base propio de alcaldías y municipios (CONABIO/INEGI, `scripts/mapa-base.mjs`) |
| API | Cloudflare Worker con Hono (`worker/`) |
| Base de datos | Cloudflare D1, que es SQLite (`migrations/`) |
| Fotos | Se reducen en el celular (1280 px, ~300 KB) y van a D1, que en el plan gratis guarda unas 1,700. Con R2 activado (`wrangler.jsonc`) van a R2: 10 GB gratis, unas 35,000 |
| Tipos compartidos | `shared/` (permisos, tipos, normalización de texto) |
| APK Android | Capacitor (`android/`), carga la versión publicada |

Todo corre en el plan gratuito de Cloudflare.

## Desarrollo local

```bash
npm install
npm run db:migrate:local      # crea las tablas en la base local
npm run db:seed:local         # datos de ejemplo; la contraseña queda en seed/credenciales.txt
npm run dev                   # http://localhost:5173
```

La primera cuenta que se registra en una base vacía queda como administrador.

## Demostración (artefacto)

`npm run build:demo` genera en `dist-demo/` una versión que no necesita servidor: la misma API (`worker/`) corre dentro del navegador sobre SQLite (sql.js), con los datos de ejemplo de `shared/demo.ts`. Los cambios se guardan solo en ese navegador y se pueden reiniciar. Tiene acceso rápido por persona para probar los permisos.

### Demostración para Grupo Dalton (propuesta)

El mismo código sirve para otro grupo de agencias: `VITE_GRUPO=dalton` cambia nombre, colores, emblema, mapa (zona metropolitana de Guadalajara) y datos de ejemplo (`shared/demo-dalton.ts`: agencias Toyota, Honda, Hyundai y Kia, lotes de seminuevos, patio y talleres; personas ficticias). Trae un **recorrido guiado** de 13 pasos para presentarla («Ver el recorrido guiado» al entrar, o «Recorrido guiado» en la barra de la demo) y el botón «Simular sin señal».

```bash
npm run demo:dalton     # entregables/grupo-dalton-demo.html: un solo archivo, se abre con doble clic, sin internet
```

Es una **propuesta con datos de ejemplo**, no un sitio oficial del grupo: lo dice en la entrada y en el catálogo, no usa logotipos del grupo y no se publica (no aparece en el workflow de GitHub Pages; `noindex`). Antes de usar nombres, logotipos o datos reales hace falta la autorización del grupo.

## Versión web beta (GitHub Pages)

Son **dos sitios** con el mismo código:

- **Trébol Agencias** (clientes), en la dirección principal: solo el catálogo, la ficha de cada auto y la que abre el QR. Es una página normal (no se instala).
- **Grupo Trébol** (equipo), en `/equipo/`: la app del personal, instalable con el nombre «Grupo Trébol».

`npm run build:web` genera en `dist-web/` (y `dist-web/equipo/`) la demo con su propia dirección: los mismos datos de ejemplo en el navegador (cada teléfono o computadora tiene los suyos, sin iniciar sesión real), pero instalable como app (PWA) y que se actualiza desde la nube.

- **Se publica sola**: el workflow `.github/workflows/web-beta.yml` la construye con cada cambio y sube los archivos compilados a la rama `gh-pages`, que GitHub Pages sirve en `https://<usuario>.github.io/<repositorio>/`.
- **Instalar** (`/equipo/instalar/`, sin entrar): se elige Android, iPhone o computadora y se siguen los pasos; en Chrome (Android y computadora) hay botón de instalar. Queda como app propia: ícono, pantalla completa, sin la barra del navegador, en la lista de apps. Tiene código QR y enlace para mandarla por WhatsApp.
- **Se actualiza sola**: el service worker busca versión nueva al abrir la app y cada 30 minutos; cuando la hay, aparece «Hay una versión nueva · Actualizar».
- **Sin internet**: la app y sus datos quedan guardados en el teléfono.
- **QR y enlaces de cada auto**: como en la beta cada teléfono tiene sus propios datos, la etiqueta del parabrisas y el enlace que se comparte llevan los datos que ve el cliente (`/c/<id>#f=…`: precio, promoción, agencia; nunca placas, VIN ni notas). Así abren el auto correcto en cualquier celular. Si cambia el precio o la promoción, hay que reimprimir la etiqueta. El teléfono y la ubicación de la agencia salen de la agencia registrada, no del enlace. En la versión real el enlace es solo `/c/<id>` y se consulta en vivo.
- **Cartel del catálogo**: QR para la sala de exhibición con todo el catálogo o solo los autos de una agencia.
- No aparece en buscadores (`noindex` y `robots.txt`). Lleva la etiqueta **Beta** y muestra su versión (número, fecha y commit) en «Más» y en «Instalar».

## Publicar en Cloudflare

```bash
npx wrangler d1 create trebol           # copia el database_id a wrangler.jsonc
npm run db:migrate:remote
npm run deploy
```

Fotos en R2 (cuando pasen de ~1,500 fotos): activa R2 en Cloudflare (pide método de pago aunque los primeros 10 GB sean gratis), `npx wrangler r2 bucket create trebol-fotos`, quita el comentario de `r2_buckets` en `wrangler.jsonc` y vuelve a publicar. Las fotos que ya estaban siguen funcionando desde la base.

Para cargar los datos de ejemplo en la base publicada: `npx wrangler d1 execute trebol --remote --file=seed/demo.sql` (**borra todo lo que haya**).

## APK de Android

El proyecto `android/` es una envoltura de Capacitor que abre la URL publicada (ver `capacitor.config.json`), así que los cambios a la web llegan solos a la app sin volver a instalar el APK. Para compilarlo se necesitan el JDK 21 y el Android SDK:

```bash
npx cap sync android
cd android && ./gradlew assembleDebug    # android/app/build/outputs/apk/debug/app-debug.apk
```

Copia el APK a `public/descargas/trebol.apk` antes de `npm run deploy` y aparecerá el botón «Descargar APK» en la página «Instalar la app».
