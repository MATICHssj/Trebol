# Patio al Día · software de inventario para agencias de autos

App para el **personal** de una agencia o de un grupo de agencias: dice **dónde está cada carro**, **quién lo movió** y **en qué estado está**. Es una base que nosotros entregamos a cada agencia ya preparada con **su nombre, sus colores y su logo**, en una copia propia con sus datos aparte.

«Patio al Día» es el nombre provisional del producto y se cambia en un solo lugar: `shared/producto.ts`. Antes de venderlo hay que revisar la marca en el IMPI.

- **Solo para el personal**: todo pide cuenta. La única página abierta es la que abre el QR de un carro (`/c/<id>`).
- **QR para visitantes**: quien está en la agencia escanea la etiqueta del parabrisas y ve la información de **ese** carro y nada más: fotos, precio, oferta, características y en qué agencia está. No muestra placas, VIN, notas, historial ni otros carros, y no hay catálogo. Si el carro ya no está disponible, lo dice.
- **La marca la ponemos nosotros**: nombre, colores y logo se fijan al preparar la copia. En la app no hay opción para cambiarlos.
- **Lo demás lo maneja el cliente**: qué partes de la app usa, agregar, cambiar de nombre y quitar agencias, talleres y patios (al quitar uno, sus autos, su gente y sus pendientes pasan a otro de una vez), personal y puestos, autos, precios, ofertas, condiciones de crédito y guardias.

## Un cliente nuevo

1. Copia `clientes/tu-agencia.json` como `clientes/<id>.json` y pon su nombre, colores (`color` y `acento`) y emblema (`iniciales`, `auto`, `estrella`, `escudo` o `trebol`). Los demás tonos se calculan solos. Opcionales: `ocultos` (partes de la app que empiezan apagadas; las claves están en `MODULOS`, en `shared/control.ts`), `marcaInicial` (marca que se propone al dar de alta), `aviso` (texto en la entrada de la demo), `mapa`, y para los datos de ejemplo `lugares` (nombres y ubicaciones), `autos` (qué modelo nuevo toma el lugar de cada uno) y `agencias` (más agencias, con su asesor y sus autos). `clientes/trebol.json` los usa todos.
2. **Logo**: guárdalo junto, como `clientes/<id>.png` (o `.jpg`, `.webp`, `.svg`). Sale en la app, en las etiquetas y en la página del QR. Sin logo se usa el emblema, que también es el ícono de la app y del mapa.
3. **Demo para enseñársela**: `npm run demo -- <id>` genera `entregables/demo-<id>.html`, un solo archivo que se abre con doble clic, sin internet.
4. **Copia real**: ver [Entregar a un cliente](#entregar-a-un-cliente-cloudflare).

Para cambiar la marca de una copia ya entregada, se edita su archivo y se vuelve a publicar.

`clientes/trebol.json` y `clientes/dalton.json` son ejemplos de presentación. No uses el nombre ni el logo de una agencia en algo público sin su permiso. Las demos de Trébol y Dalton se publican en `/demo-trebol/` y `/demo-dalton/` del sitio de prueba (`npm run build:web:trebol` y `build:web:dalton`, después de `build:web`), sin aparecer en buscadores y con el aviso de que son propuestas; para retirar una, quita su línea de `.github/workflows/web-beta.yml`.

## Qué hace

- **Mi panel** (`/`): una portada con el saludo, cómo viene el día, el botón principal de cada puesto (asesor y valuador: escanear el número de serie; patio: dar salida o entrada; vigilancia: escanear o escribir las placas para dejar salir; gerentes: ninguno) y los accesos que más usa cada puesto (`src/componentes/Inicio.tsx`); luego su trabajo (`worker/rutas/mesa.ts`) y las agencias del grupo:
  - **Asesor**: sus ventas y su meta, a quién llamar hoy, sus citas, sus apartados y entregas, y un tablero con sus clientes, que se arrastran de una etapa a otra.
  - **Valuador**: autos por valuar, ofertas sin respuesta, preparación y taller.
  - **Patio**: autos que lleva, los que vienen, los que hay que mandar, llaves fuera y último conteo.
  - **Vigilancia**: escanea, ve si el auto puede salir y firma. La firma y quién se lo llevó quedan guardados.
  - **Lavado y preparación**: los autos de su agencia por etapa. **Taller**: sus órdenes, con la lista de cosas por hacer.
  - **Gerentes**: su equipo (meta, qué vendió cada quien y lo que lleva) y quién vendió fuera de su línea. No atienden clientes: el seguimiento les queda en «Más herramientas».
  - **Dirección y gerencia general**: una tabla con un renglón por agencia; lo demás, en «Más herramientas».
- **Quién ve las ventas**: un asesor, solo las suyas; un gerente de nuevos o de seminuevos, las de su línea y sus agencias; Dirección y gerencia general, todas. Lo aplica el servidor, también en el inventario, la ficha, el registro de actividad y las personas.
- **Menú por puesto**: ocho opciones o menos; lo demás está en «Más herramientas». En la computadora hay un buscador de autos y clientes y un botón «Nuevo» en todas las pantallas.
- **Inventario sencillo**: lista agrupada por modelo con buscador, pestañas Todos/Nuevos/Seminuevos con conteos, agencia y, solo si se necesitan, más filtros.
- **Un solo QR por carro**: a un visitante le abre la ficha de ese carro; al personal con sesión, la ficha interna. Hay etiqueta para el parabrisas (con precio y oferta) y para el llavero.
- **Ofertas**: con el permiso «Ficha del QR» se decide si la información de cada carro se muestra al escanear, y se pone precio de oferta con vigencia, texto de promoción y descripción.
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
- **Escanear el número de serie** (`/escanear`): lee el código de barras o cuadrado del VIN (puerta, parabrisas, factura). Si el auto ya está, abre su ficha; si no, dice qué auto es (marca, modelo, año, versión, motor) con otro igual que ya se registró o el catálogo público de la NHTSA (a ese servicio solo se manda el VIN de un auto que no está en el inventario). Muchos modelos que solo se venden en México no están en ese catálogo: se eligen una vez de la lista de su marca (`shared/modelos.ts`) y los siguientes con el mismo prefijo ya salen solos.
- **Buscar por placas** (`/escanear?placas`): con unas letras basta. Desde el resultado se da salida o entrada, y según el puesto se anotan llaves, cita, precio o un golpe (`/carros/:id?hacer=salida|llegada|llaves|cita|precio|dano`).
- **Quién agrega autos**: valuadores y gerentes (permiso «Agregar carros», en su línea) y asesores, solo en sus agencias y siempre como disponibles; a quien valúa y a su gerente les llega un aviso para revisarlo. Patio y vigilancia no agregan.
- **Placas obligatorias**: un seminuevo no se da de alta sin sus placas, escritas o en foto. Un nuevo sin placas lleva su VIN. El mismo VIN o las mismas placas (con o sin guiones) no entran dos veces. La foto de las placas nunca sale en la página del QR.
- **Citas desde el QR**: el visitante deja su teléfono para que le llamen o pide cita o prueba de manejo. Le llega al asesor que ya lo atiende o al que tenga menos clientes en esa agencia, y queda «Por confirmar».
- **Precio**: lo ponen asesores (autos de su agencia), valuadores y gerentes; cada cambio queda en el historial y se avisa al gerente.
- **Códigos QR**: cada carro tiene una etiqueta imprimible. Al escanearla (desde la app o con la cámara del celular) se abre su ficha.
- **Historial por carro**: alta, salidas, llegadas, cambios de estado, precio y datos, con quién y cuándo.
- **Puestos y personal por agencia**, de mayor a menor: Dirección › Gerente general (todas las agencias) › Gerente de agencia › Gerente de nuevos / Gerente de seminuevos › Valuador, Asesor de ventas, Patio y traslados, Lavado y preparación, Taller, Caseta. Cada puesto trae permisos base ajustables. Cada quien administra solo a quien tiene un puesto **más bajo** que el suyo: el gerente general, a todo el grupo salvo Dirección; el gerente de agencia, a su personal y a sus gerentes de nuevos y seminuevos; estos, al personal de su línea. Dirección administra a todos. Los gerentes ven a todo el personal, aprueban solicitudes de sus agencias y agregan o quitan gente de ellas. Cada cambio queda en el historial de la persona.
- **Línea (nuevos / seminuevos)**: cada persona puede ser de nuevos, de seminuevos o de las dos. Quien es de una sola línea (como el gerente de nuevos o una valuadora de seminuevos) solo da de alta, edita, quita y publica carros de esa línea; todos pueden buscar y mover cualquier carro.
- **Cada agencia abre su inventario**: en Mi panel › Por agencia, tocar una agencia abre su panel con todos sus carros (nuevos, seminuevos, llegando, fuera); tocar «Nuevos» o «Seminuevos» abre solo esa parte. Lo mismo desde el mapa y el resumen general.
- **Lo que te toca hoy**: al entrar, cada persona ve sus pendientes según su puesto: llegadas por confirmar, el carro que lleva, traslados demorados, avisos de ubicación, cuentas por aprobar, carros sin foto o sin precio, carros de lento movimiento y agencias donde toca pasar lista. Cada uno lleva directo a donde se resuelve.
- **Conteo de patio**: pasar lista a los carros de una agencia escaneando su etiqueta QR (o marcándolos en la lista). Al terminar dice cuáles faltan y cuáles están ahí aunque la app diga otra cosa, y puede dejar aviso de ubicación de esos carros. El avance se guarda si sales de la pantalla. Cada carro guarda la última vez que alguien lo vio en patio.
- **Registro de actividad**: todo lo que pasó en un solo lugar (altas, bajas, traslados, cambios, avisos, conteos y cambios al personal), agrupado por día, con búsqueda y filtros por tipo, agencia, persona, nuevos/seminuevos y fechas, y exportación a Excel.
- **Ficha de cada persona**: tocar cualquier nombre en la app abre su ficha con puesto, agencias, cómo contactarla (llamar, WhatsApp, correo), el carro que lleva en este momento, sus cifras (altas, bajas, traslados, conteos) y su actividad reciente.
- **Días en inventario**: cada carro muestra cuántos días lleva desde su alta; el inventario se puede agrupar por antigüedad y filtrar «más de 90 días», «sin foto» o «sin precio», y el resumen muestra cuántos hay en cada rango.
- **Compartir un carro** por WhatsApp o con el menú de compartir del teléfono, con un texto listo (modelo, color, precio, promoción y, si se muestra, el enlace de su ficha).
- **Panel de administración** (gerentes y Dirección): su alcance explicado, cifras (personas a su cargo, cuentas por aprobar, apartados, vendidos del mes, ubicaciones en duda, traslados demorados), accesos a todo lo que administran, su equipo con lo que hizo cada quien en 30 días (ventas, altas, traslados, conteos) y sus agencias (último conteo, avisos, sin ubicación en el mapa).
- **¿Quién puede hacer qué?**: tabla de permisos por puesto, con qué carros y a quién administra cada uno, las reglas que siempre aplican y quién tiene permisos distintos a los de su puesto.
- **Apartar y vender**: permiso propio (asesores y gerentes) que vale para nuevos y seminuevos sin importar la línea. Al apartar se anota el cliente y hasta cuándo (la app avisa cuando vence); al vender, quién lo vendió. Cuenta en las ventas de cada persona.
- **Línea principal**: el gerente de nuevos solo administra a la gente de nuevos y solo da de alta, edita, quita y publica nuevos (igual el de seminuevos); a quien trabaja en las dos líneas lo administra el gerente de la agencia.
- **Agencias y lugares** (Dirección y gerencia general): agregar, ponerlos en el mapa, editar, desactivar (la app dice qué falta: carros, traslados, carros suyos fuera, personal), reactivar o eliminar si nunca se usó. Cada cambio queda en el registro.
- **Todo lo que parece tocable lleva a algún lado**: nombres de agencias abren su panel y nombres de personas su ficha, en la ficha del carro, la bitácora y el registro.
- **Altas y bajas**: quién dio de alta cada carro (por omisión, los valuadores) y quién lo quitó, con motivo obligatorio; los carros quitados se pueden devolver al inventario.
- **Cuentas con registro y aprobación**: cualquiera se registra eligiendo su agencia; el gerente de esa agencia (o Dirección) la aprueba y le asigna puesto.
- **Permisos a la medida**: agregar, editar, eliminar, mover carros, exportar, gestionar agencias y gestionar usuarios.
- **Resumen**: carros por agencia y estado, carros en camino (con aviso si llevan más de un día) y actividad reciente.
- **Exportar a Excel**: inventario completo y bitácora de movimientos (.xlsx).
- **Fotos opcionales**: se reducen en el celular antes de subirlas.
- **Instalable**: como app en Android, iPhone y computadora (PWA), y como APK de Android.

### Inventario

- **Cargar desde Excel** (`/importar`): se sube el `.xlsx` o `.csv` de la agencia, con las columnas en cualquier orden. Primero se revisa todo: separa los listos, los repetidos (placas, VIN o número de inventario que ya existen) y los que traen errores, y no guarda nada hasta que se confirma. Hay plantilla para bajar.
- **Etiquetas en lote** (`/etiquetas`): las de toda una agencia en un solo envío a la impresora. En hoja carta caben 4 de parabrisas o 9 de llavero.
- **Papeles** (`/papeles` y en cada ficha): factura, tarjeta de circulación, tenencia, verificación y segunda llave; qué falta y qué vence pronto.
- **Gastos y ganancia**: cuánto costó, qué se le ha gastado y cuánto se ganaría. Permiso «Costos y ganancia» (gerentes y Dirección); a los demás el servidor no se los manda.

### Ventas y clientes

- **Seguimiento de clientes** (`/prospectos`): quién preguntó, qué busca, en qué va y cuándo llamarle. Las citas y cotizaciones con teléfono entran solas. Un teléfono solo lo lleva un asesor a la vez. Si no hay el auto que busca, el asesor recibe un aviso cuando entra o se libera uno en cualquier agencia. Los gerentes ven a su equipo y pueden pasarle un cliente a otro asesor.
- **Pedidos entre agencias** (`/solicitudes`): se pide un auto desde su ficha, el gerente de la otra agencia dice sí o no, y al registrar la salida el pedido se cierra solo.
- **Citas y pruebas de manejo** (`/citas`): agenda por día. Para salir a prueba hay que confirmar que se revisó la licencia; mientras el auto anda afuera no se puede mover ni vender, y a la hora se avisa.
- **Cotización con crédito** (`/cotizaciones`): enganche, plazo y mensualidad con IVA sobre intereses, y una hoja con la marca del cliente para WhatsApp o imprimir. Tasa, comisión, enganche mínimo y plazos los pone la gerencia. **Los valores iniciales (14.9 % anual, 2 % de comisión, 20 % de enganche) son de ejemplo**: hay que cambiarlos por los de su financiera.
- **Lista de entrega**: un auto vendido no se entrega hasta completar pago, factura, placas, lavado y llaves; el cliente firma en la pantalla.

### Patio y taller

- **Lavado y preparación** (puesto): ve los autos de su agencia por etapa y toca «Ya quedó». No ve ventas ni clientes.
- **Taller** (puesto): se le asigna uno o varios talleres en Personal. Ve lo que tiene, lo que viene, la lista de cosas por hacer de cada auto, la fecha y a dónde regresa. Confirma las llegadas a su taller.
- **Comisiones** (en `/ventas`): las pone cada gerente para sus agencias y su línea: % del precio, % de la ganancia o fijo por auto, con bono por autos al mes y excepciones por persona. Las reglas no guardan historial: al cambiarlas se recalculan también los meses pasados. «Personalizar» quita partes y columnas del reporte y del Excel de cada quien.
- **Órdenes de taller** (`/taller`): qué se le va a hacer, dónde, cuánto cuesta y para cuándo. Avisa si se atrasa; al terminar, el costo se suma a los gastos del auto.
- **Avalúos** (`/avaluos`): el asesor lo pide, el valuador revisa ocho puntos, toma fotos y pone la oferta; si el cliente acepta, pasa al inventario.
- **Golpes y daños** (`/danos` y en cada ficha): qué tiene, dónde, con hasta cuatro fotos, y quién llevó el auto la última vez. Avisa al gerente y queda hasta que se marca como reparado. Al salir y al llegar se pueden anotar kilometraje y gasolina.
- **Llaves y lugares** (`/llaves`): quién trae las llaves, desde cuándo, y en qué fila y cajón está cada auto.

- **Caseta** (`/caseta`): sin registro, no sale. Quien cuida la salida escanea el auto y ve si tiene un traslado, una prueba o una entrega registrada. Si no, lo detiene, o anota quién autorizó la excepción y se avisa al gerente. Trae su propio puesto, que solo puede revisar.
- **Preparación** (`/preparacion`): las etapas de cada seminuevo hasta estar listo para venderse (recepción, mecánica, hojalatería, detallado, fotos), cuánto lleva en cada una contra su meta y dónde se atoran más.

### Equipo y Dirección

- **Autos parados** (`/rotacion`): cuánto cuesta cada día tener parado cada auto, cuánto se ganaría hoy y qué hacer según los días que lleva. **La tasa (14 %) y el gasto fijo ($50 al día) son de ejemplo**: hay que poner los del cliente. Requiere el permiso «Costos y ganancia».
- **Resultados** (`/resultados`): para saber si el piloto funcionó. Personal que la usa, salidas con registro, conteos que cuadran y tiempo para encontrar un auto, contra una meta. Un cronómetro mide las búsquedas sin la app y con ella, y de ahí sale el ahorro.
- **Configuración** (`/configuracion`, Dirección y gerencia general): prender y apagar partes de la app, días de cada etapa y números de Autos parados. «Solo lo básico» deja lo necesario para un piloto. Lo apagado no se borra.

- **Datos y seguridad** (`/datos`), para Dirección y gerencia general:
  - **Cada mes:** el día 1 la app cierra el mes anterior en un Excel (resumen por agencia, ventas, comisiones, inventario y taller). No lleva datos de clientes y ya no cambia. Cada gerente baja la de sus agencias en el reporte de ventas. Dirección también baja un respaldo de todo lo escrito (sin fotos ni contraseñas).
  - **Fotos:** cuánto ocupan, cuánto se guarda cada tipo y qué ya cumplió su plazo. Dirección lo borra a mano o enciende el borrado automático (viene apagado; avisa 7 días antes). De un auto entregado queda la portada en chico; con «No borrar» en su ficha no se toca nada. Las ventas y los movimientos no se borran.
  - **Accesos:** quién entró, desde qué equipo, las sesiones abiertas (se cierran a distancia) y a quién se le pide la verificación en dos pasos. Una sesión se cierra sola tras 7 días sin uso.
  - **Clientes:** se buscan y se borran los datos de quien lo pida; los de una venta o una compra se conservan. El aviso de privacidad (`/privacidad`) se arma en Configuración y **debe revisarlo un abogado** antes de usarse.
- **Fotos protegidas:** las de placas, golpes y avalúos solo se abren con la sesión iniciada. Las del auto son públicas porque salen en la página del cliente. Si se activa R2 después, las que estaban en la base se pasan solas, poco a poco.
- **Contraseñas**: quien administra a una persona le puede dar una temporal, que sirve 24 horas y solo para poner una nueva. Tras varios intentos fallidos hay que esperar 15 minutos.
- **Ayuda** (`/ayuda`): cómo se hace lo de todos los días, según el puesto, y los primeros pasos para estrenar la app.

- **Guardias** (`/guardias`): quién abre, quién cierra y quién se queda el fin de semana en cada agencia, con reparto parejo por horas. Si alguien no puede, le pide a un compañero que lo cubra; la guardia sigue siendo suya hasta que el otro acepta.
- **Reporte de ventas** (`/ventas`): por mes, agencia y asesor, ganancia, días para venderse y Excel. Cada gerente ve solo lo de sus agencias.
- **Avisos** (`/avisos`): a cada quien solo lo que le toca. Con la app abierta salen solos; para que lleguen con la app cerrada ver [Avisos al celular](#avisos-al-celular). En la demo solo se simulan.

Las citas, cotizaciones, entregas y teléfonos de clientes solo los ven quienes venden y los gerentes, cada quien los de sus agencias; el valuador ve los de los avalúos. El nombre de quien apartó o compró sí sale en la ficha y su historial para todo el personal. La página del QR no muestra nada de esto.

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
| Marca del cliente | `clientes/<id>.json` y su logo, al compilar. Tonos en `shared/colores.ts` |
| APK Android | Capacitor (`android/`) |

Una agencia pequeña o mediana cabe en el plan gratuito de Cloudflare.

## Desarrollo local

```bash
npm install
npm run db:migrate:local      # crea las tablas en la base local
npm run db:seed:local         # datos de ejemplo; la contraseña queda en seed/credenciales.txt
npm run dev                   # http://localhost:5173
```

Para verla como un cliente, antepón `CLIENTE=<id>` a cualquier comando.

La primera cuenta que se registra en una base vacía queda como administrador.

## Demostración

La demo no necesita servidor: la misma API (`worker/`) corre dentro del navegador sobre SQLite (sql.js), con los datos de ejemplo de `shared/demo.ts`. Los cambios se guardan solo en ese navegador. «Reiniciar datos» los deja como al principio. Trae un **recorrido guiado** de 36 pasos para presentarla (tocando «1 de 36» se salta al que se quiera), acceso rápido por persona y el botón «Simular sin señal».

- `npm run demo -- <cliente>`: un solo archivo en `entregables/`.
- `npm run build:demo`: carpeta `dist-demo/` (la usa el APK de demostración).
- `npm run build:web`: el sitio de prueba, en `dist-web/`.

### Sitio de prueba (GitHub Pages)

El workflow `.github/workflows/web-beta.yml` publica solo, con cada cambio, la demo neutra («Tu Agencia») en la dirección gratuita `https://<usuario>.github.io/<repositorio>/`, sin dominio propio.

- **En la raíz**, la app del personal: se instala en Android, iPhone y computadora (`/instalar/`), funciona sin internet y avisa cuando hay versión nueva.
- **En `/c/<id>`**, la ficha del QR. Es una página ligera: no carga la app ni se queda guardada en el teléfono del visitante.
- Como en la demo cada teléfono tiene sus propios datos, el código lleva lo que se va a mostrar (`/c/<id>#f=…`: datos del auto, nombre y colores). Por eso abre en cualquier celular, aunque se escanee desde la pantalla de una computadora. No lleva fotos ni logo. En la versión real el enlace es solo `/c/<id>` y se consulta en vivo: si cambia el precio, no hay que reimprimir la etiqueta.
- La dirección anterior `/equipo/` lleva a la nueva.
- No aparece en buscadores (`noindex` y `robots.txt`).

## Entregar a un cliente (Cloudflare)

Cada agencia tiene su propia copia y su propia base: los datos de una nunca se mezclan con los de otra. No hace falta dominio: Cloudflare da una dirección gratuita `https://<nombre>.<cuenta>.workers.dev`.

1. En `wrangler.jsonc`, pon en `name` el nombre de la copia (será parte de la dirección).
2. Crea la base, copia su `database_id` a `wrangler.jsonc` y crea las tablas:

```bash
npx wrangler d1 create patio-al-dia
npm run db:migrate:remote
```

3. Publica con los datos del cliente:

```bash
CLIENTE=<id> npm run deploy
```

4. Abre la dirección y regístrate: **la primera cuenta queda como administrador**. Hazlo antes de compartir el enlace.
5. Se dan de alta los lugares y el personal, se cargan los carros y se imprimen las etiquetas. Los códigos guardan la dirección del sitio: si después se cambia de dirección o se pone un dominio, hay que reimprimirlos o dejar la anterior redirigiendo.

### Actualizar todas las copias

Con varios clientes no se publica una por una. Copia `copias.ejemplo.json` como `copias.json` (no se sube a git) y pon el nombre, la base y el `database_id` de cada copia; lo que sea solo de una (R2, clave pública de avisos) va en `wrangler`.

```bash
npm run publicar              # ensayo: compila todas y no publica nada
npm run publicar -- <id>      # ensayo de una sola
npm run publicar -- --si      # respalda la base, aplica los cambios y publica, copia por copia
```

Si una falla, se detiene ahí y dice cuáles quedaron pendientes. Los respaldos quedan en `respaldos/` y tienen datos de clientes: guárdalos en un lugar seguro. Prueba primero con una copia.

### Avisos al celular

Para que los avisos lleguen con la app cerrada, cada copia necesita su propia pareja de claves:

```bash
npm run claves-avisos
```

Dice qué poner en `wrangler.jsonc` (la pública) y qué guardar como secreto en Cloudflare (la privada, que nunca va en el código). Después de publicar, cada persona los activa en su teléfono desde «Avisos». En iPhone hay que instalar primero la app en la pantalla de inicio. El APK de Android todavía no los recibe con la app cerrada. Sin claves, los avisos se ven dentro de la app.

### Fotos en R2

Cuando pasen de ~1,500 fotos, activa R2 en Cloudflare (pide método de pago aunque los primeros 10 GB sean gratis), `npx wrangler r2 bucket create patio-al-dia-fotos`, quita el comentario de `r2_buckets` en `wrangler.jsonc` y vuelve a publicar. Las fotos que ya estaban siguen funcionando desde la base.

## APK de Android (demostración)

El workflow `.github/workflows/apk-demo.yml` compila el APK de la demo. En una computadora con JDK 21 y el Android SDK:

```bash
npm run apk:demo    # android/app/build/outputs/apk/debug/app-debug.apk
```

`CLIENTE=<id> node scripts/iconos-android.mjs` vuelve a dibujar su ícono y su pantalla de inicio. El nombre está en `capacitor.config.json` y en `android/app/src/main/res/values/strings.xml`.
