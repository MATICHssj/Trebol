// Datos de ejemplo del prototipo. Los usan scripts/seed.ts (base real) y la versión demo del navegador.
// Sin imports a otros módulos para que Node pueda ejecutarlo directamente.

export interface OpcionesDemo {
  /** Momento de referencia (ms) para que las fechas se vean recientes. */
  ahora: number;
  password: string;
  hash: (password: string) => Promise<string> | string;
}

// Ubicaciones aproximadas por zona (ejemplo). Las reales se registran en la app desde el mapa.
export const AGENCIAS_DEMO = [
  { clave: 'uni', id: 'aguniver', name: 'Universidad', kind: 'agencia', lat: 19.3622, lng: -99.1643, address: 'Zona Av. Universidad, Ciudad de México', phone: null, notes: 'Nuevos y seminuevos' },
  { clave: 'erm', id: 'agermita', name: 'Ermita', kind: 'agencia', lat: 19.3575, lng: -99.0905, address: 'Zona Calz. Ermita Iztapalapa, Ciudad de México', phone: null, notes: 'Nuevos y seminuevos' },
  { clave: 'tex', id: 'agtexcoc', name: 'Texcoco', kind: 'agencia', lat: 19.5045, lng: -98.8835, address: 'Zona Texcoco, Estado de México', phone: null, notes: 'Nuevos y seminuevos' },
  { clave: 'ixt', id: 'agixtapa', name: 'Ixtapaluca', kind: 'agencia', lat: 19.317, lng: -98.883, address: 'Zona Ixtapaluca, Estado de México', phone: null, notes: 'Nuevos y seminuevos' },
  { clave: 'bod', id: 'agbodega', name: 'Bodega de seminuevos', kind: 'bodega', lat: 19.3605, lng: -98.978, address: 'Zona Los Reyes La Paz, Estado de México', phone: null, notes: 'Unidades en espera de reacondicionamiento' },
  { clave: 'hoj', id: 'agtalhoj', name: 'Taller de hojalatería y pintura', kind: 'taller', lat: 19.351, lng: -99.062, address: 'Zona Iztapalapa (taller externo)', phone: null, notes: 'Recibe de lunes a sábado' },
  { clave: 'sus', id: 'agtalsus', name: 'Taller de suspensión y frenos', kind: 'taller', lat: 19.403, lng: -99.016, address: 'Zona Nezahualcóyotl (taller externo)', phone: null, notes: null },
] as const;

type ClaveAgencia = (typeof AGENCIAS_DEMO)[number]['clave'];
/** Índice por clave. Marcado como puro para que el build quite los datos de un grupo que no se usa. */
function porClave<T extends { clave: string }>(lista: readonly T[]): Record<string, T> {
  return Object.fromEntries(lista.map((x) => [x.clave, x]));
}
const AG = /* @__PURE__ */ porClave(AGENCIAS_DEMO) as Record<ClaveAgencia, (typeof AGENCIAS_DEMO)[number]>;

// Permisos por puesto (iguales a shared/roles.ts; se repiten aquí para que Node ejecute este archivo solo)
const TODOS = [
  'carros.agregar', 'carros.editar', 'carros.eliminar', 'carros.vender', 'carros.mover', 'carros.confirmar_todas',
  'reportes.resolver', 'catalogo.gestionar', 'exportar', 'agencias.gestionar', 'usuarios.agencia', 'usuarios.gestionar',
];
const GERENTE = ['carros.agregar', 'carros.editar', 'carros.eliminar', 'carros.vender', 'carros.mover', 'reportes.resolver', 'catalogo.gestionar', 'exportar', 'usuarios.agencia'];
const VALUADOR = ['carros.agregar', 'carros.editar', 'carros.mover'];
const MOVER = ['carros.mover'];
const VENDEDOR = ['carros.vender', 'carros.mover'];

// ag = agencia principal; mas = otras agencias a su cargo; area = línea (nuevo / seminuevo / null = las dos)
export const USUARIOS_DEMO = [
  { clave: 'admin', id: 'usadmin0', name: 'Administración', email: 'admin@demo.mx', role: 'director', puesto: 'Dirección (administra todo el grupo)', perms: TODOS, ag: 'uni', mas: [], area: null, status: 'activo' },
  { clave: 'rosa', id: 'usrosa00', name: 'Rosa Álvarez', email: 'rosa@demo.mx', role: 'gerente_general', puesto: 'Gerente general (todas las agencias)', perms: TODOS, ag: 'uni', mas: ['erm', 'tex', 'ixt', 'bod'], area: null, status: 'activo' },
  { clave: 'laura', id: 'uslaura0', name: 'Laura Méndez', email: 'laura@demo.mx', role: 'gerente', puesto: 'Gerente de Universidad y de la bodega', perms: GERENTE, ag: 'uni', mas: ['bod'], area: null, status: 'activo' },
  { clave: 'miguel', id: 'usmiguel', name: 'Miguel Torres', email: 'miguel@demo.mx', role: 'gerente', puesto: 'Gerente de Ermita y Texcoco', perms: GERENTE, ag: 'erm', mas: ['tex'], area: null, status: 'activo' },
  { clave: 'daniel', id: 'usdaniel', name: 'Daniel Castro', email: 'daniel@demo.mx', role: 'gerente_nuevos', puesto: 'Gerente de nuevos, Universidad', perms: GERENTE, ag: 'uni', mas: [], area: 'nuevo', status: 'activo' },
  { clave: 'paty', id: 'uspaty00', name: 'Patricia Ramos', email: 'paty@demo.mx', role: 'gerente_seminuevos', puesto: 'Gerente de seminuevos, Universidad y bodega', perms: GERENTE, ag: 'uni', mas: ['bod'], area: 'seminuevo', status: 'activo' },
  { clave: 'ana', id: 'usana000', name: 'Ana López', email: 'ana@demo.mx', role: 'valuador', puesto: 'Valuadora de seminuevos, Universidad', perms: VALUADOR, ag: 'uni', mas: [], area: 'seminuevo', status: 'activo' },
  { clave: 'sofia', id: 'ussofia0', name: 'Sofía Herrera', email: 'sofia@demo.mx', role: 'valuador', puesto: 'Valuadora, Texcoco', perms: VALUADOR, ag: 'tex', mas: [], area: null, status: 'activo' },
  { clave: 'carlos', id: 'uscarlos', name: 'Carlos Ruiz', email: 'carlos@demo.mx', role: 'vendedor', puesto: 'Asesor de nuevos, Ermita (también vende seminuevos)', perms: VENDEDOR, ag: 'erm', mas: [], area: 'nuevo', status: 'activo' },
  { clave: 'roberto', id: 'usrobert', name: 'Roberto Díaz', email: 'roberto@demo.mx', role: 'vendedor', puesto: 'Asesor de nuevos, Universidad', perms: VENDEDOR, ag: 'uni', mas: [], area: 'nuevo', status: 'activo' },
  { clave: 'lupita', id: 'uslupita', name: 'Guadalupe Vega', email: 'lupita@demo.mx', role: 'vendedor', puesto: 'Asesora de seminuevos, Universidad', perms: VENDEDOR, ag: 'uni', mas: [], area: 'seminuevo', status: 'activo' },
  { clave: 'jorge', id: 'usjorge0', name: 'Jorge Salinas', email: 'jorge@demo.mx', role: 'patio', puesto: 'Patio y traslados, Ixtapaluca', perms: MOVER, ag: 'ixt', mas: [], area: null, status: 'activo' },
  { clave: 'pedro', id: 'uspedro0', name: 'Pedro Gómez', email: 'pedro@demo.mx', role: 'vendedor', puesto: 'Se registró y espera aprobación', perms: [], ag: 'ixt', mas: [], area: null, status: 'pendiente' },
] as const;

type ClaveUsuario = (typeof USUARIOS_DEMO)[number]['clave'];
const US = /* @__PURE__ */ porClave(USUARIOS_DEMO) as Record<ClaveUsuario, (typeof USUARIOS_DEMO)[number]>;

// [condición, marca, modelo, versión, año, color, km, transmisión, precio, estado, agencia, placas, notas]
type FilaCarro = [
  'nuevo' | 'seminuevo', string, string, string, number, string, number, string, number,
  'disponible' | 'apartado' | 'vendido' | 'taller', ClaveAgencia, string | null, string | null,
];

const CARROS: FilaCarro[] = [
  ['nuevo', 'Chevrolet', 'Onix', 'LT', 2027, 'Rojo', 8, 'Automática', 329900, 'disponible', 'uni', null, null],
  ['nuevo', 'Chevrolet', 'Aveo Sedán', 'LS', 2027, 'Blanco', 5, 'Manual', 289900, 'disponible', 'uni', null, null],
  ['nuevo', 'Chevrolet', 'Tracker', 'Premier', 2027, 'Gris', 12, 'Automática', 489900, 'apartado', 'erm', null, 'Apartado con enganche. Entrega el sábado.'],
  ['nuevo', 'Chevrolet', 'Groove', 'LT', 2027, 'Azul', 6, 'CVT', 379900, 'disponible', 'erm', null, null],
  ['nuevo', 'Chevrolet', 'Captiva', 'Premier', 2026, 'Negro', 15, 'CVT', 549900, 'disponible', 'tex', null, null],
  ['nuevo', 'Chevrolet', 'Equinox', 'RS', 2027, 'Blanco', 9, 'Automática', 739900, 'disponible', 'tex', null, null],
  ['nuevo', 'Chevrolet', 'Silverado', 'LT Trail Boss', 2026, 'Plata', 21, 'Automática', 1089900, 'disponible', 'ixt', null, null],
  ['nuevo', 'Chevrolet', 'S10 Max', 'Doble cabina', 2027, 'Blanco', 7, 'Manual', 559900, 'apartado', 'ixt', null, 'Flotilla: faltan 2 unidades iguales.'],
  ['nuevo', 'Chevrolet', 'Blazer', 'RS', 2026, 'Rojo', 18, 'Automática', 999900, 'disponible', 'uni', null, null],
  ['nuevo', 'Chevrolet', 'Tahoe', 'High Country', 2026, 'Negro', 14, 'Automática', 1849900, 'disponible', 'erm', null, null],
  ['nuevo', 'Chevrolet', 'Montana', 'Premier', 2027, 'Gris', 10, 'Automática', 469900, 'disponible', 'tex', null, null],
  ['seminuevo', 'Chevrolet', 'Aveo', 'LT', 2022, 'Plata', 48200, 'Automática', 199900, 'disponible', 'uni', 'MXA-214-B', 'Seminuevo certificado.'],
  ['seminuevo', 'Chevrolet', 'Onix', 'Premier', 2021, 'Azul', 39100, 'Automática', 259900, 'vendido', 'erm', 'NPR-551-C', 'Vendido; falta entregar factura.'],
  ['seminuevo', 'Chevrolet', 'Trax', 'LT', 2021, 'Blanco', 52300, 'Automática', 309900, 'disponible', 'tex', 'TRX-883-D', null],
  ['seminuevo', 'Chevrolet', 'Cavalier', 'Premier', 2020, 'Rojo', 61700, 'Automática', 229900, 'taller', 'hoj', 'CVR-190-E', 'Reparación de defensa y pintura de puerta.'],
  ['seminuevo', 'Chevrolet', 'Beat', 'LT', 2020, 'Gris', 70400, 'Manual', 159900, 'disponible', 'bod', 'BTL-302-F', 'Pendiente de lavado y fotos.'],
  ['seminuevo', 'Nissan', 'Versa', 'Advance', 2021, 'Rojo', 42300, 'Automática', 239900, 'disponible', 'erm', 'NVS-776-G', 'Tomado a cuenta.'],
  ['seminuevo', 'Volkswagen', 'Jetta', 'Comfortline', 2019, 'Gris', 71500, 'Automática', 279900, 'apartado', 'tex', 'VJT-445-H', null],
  ['seminuevo', 'Toyota', 'Corolla', 'LE', 2022, 'Plata', 25400, 'CVT', 369900, 'disponible', 'uni', 'TCR-908-J', null],
  ['seminuevo', 'Mazda', '3', 'i Sport Sedán', 2020, 'Azul', 49800, 'Automática', 309500, 'disponible', 'ixt', 'MZD-617-K', 'Llaves de repuesto en la caja fuerte.'],
  ['seminuevo', 'Honda', 'CR-V', 'Turbo Plus', 2019, 'Negro', 83200, 'CVT', 409000, 'taller', 'sus', 'HCR-120-L', 'Revisión de suspensión.'],
  ['seminuevo', 'Chevrolet', 'Equinox', 'Premier', 2021, 'Vino', 44000, 'Automática', 449900, 'disponible', 'erm', 'EQX-733-M', null],
  ['seminuevo', 'Kia', 'Rio', 'EX', 2021, 'Blanco', 37200, 'Automática', 249900, 'disponible', 'ixt', 'KRO-502-N', null],
];

const q = (v: unknown) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Sentencias SQL que borran todo y cargan los datos de ejemplo. */
export async function sentenciasDemo({ ahora, password, hash }: OpcionesDemo): Promise<string[]> {
  const hace = (horas: number) => new Date(ahora - horas * 3_600_000).toISOString();
  let n = 0;
  const id = (pref: string) => `${pref}${(++n).toString(36).padStart(6, '0')}`;

  const sql: string[] = [];
  for (const t of ['count_items', 'counts', 'photos', 'reports', 'car_events', 'movements', 'promos', 'cars', 'sessions', 'user_events', 'user_agencies', 'users', 'agencies']) sql.push(`DELETE FROM ${t};`);

  for (const a of AGENCIAS_DEMO) {
    sql.push(
      `INSERT INTO agencies (id, name, kind, address, phone, notes, lat, lng, maps_url, active, created_at) VALUES (${[
        a.id, a.name, a.kind, a.address, a.phone, a.notes, a.lat, a.lng, null, 1, hace(24 * 150),
      ].map(q).join(', ')});`,
    );
  }
  const NOMBRE_ROL: Record<string, string> = {
    director: 'Dirección', gerente_general: 'Gerente general', gerente: 'Gerente de agencia', gerente_nuevos: 'Gerente de nuevos',
    gerente_seminuevos: 'Gerente de seminuevos', valuador: 'Valuador', vendedor: 'Asesor de ventas', patio: 'Patio y traslados',
  };
  for (const u of USUARIOS_DEMO) {
    const aprobado = u.status === 'activo' && u.clave !== 'admin';
    // Al gerente general y a los de agencia los aprobó Dirección; a los de nuevos y seminuevos, su gerente de agencia;
    // a la valuadora de seminuevos, su gerente de seminuevos; al resto, el gerente de su agencia.
    const aprobo =
      u.role === 'gerente' || u.role === 'gerente_general' ? US.admin
      : u.clave === 'ana' || u.clave === 'lupita' ? US.paty
      : u.clave === 'roberto' ? US.daniel
      : u.ag === 'erm' || u.ag === 'tex' ? US.miguel
      : u.ag === 'uni' ? US.laura
      : US.admin;
    const linea = u.area && !u.role.startsWith('gerente') ? ` de ${u.area === 'nuevo' ? 'nuevos' : 'seminuevos'}` : '';
    sql.push(
      `INSERT INTO users (id, name, email, phone, password_hash, status, permissions, agency_id, role, area, created_at, approved_by, approved_at) VALUES (${[
        u.id, u.name, u.email, null, await hash(password), u.status, JSON.stringify(u.perms), AG[u.ag].id, u.role, u.area,
        hace(u.clave === 'pedro' ? 5 : 24 * 120), aprobado ? aprobo.id : null, aprobado ? hace(24 * 119) : null,
      ].map(q).join(', ')});`,
    );
    for (const a of [u.ag, ...u.mas]) sql.push(`INSERT INTO user_agencies (user_id, agency_id) VALUES (${q(u.id)}, ${q(AG[a].id)});`);
    if (aprobado) {
      sql.push(
        `INSERT INTO user_events (id, user_id, actor_id, message, created_at) VALUES (${[id('u'), u.id, aprobo.id, `Aprobó la cuenta como ${NOMBRE_ROL[u.role]}${linea}.`, hace(24 * 119)].map(q).join(', ')});`,
      );
    }
  }
  sql.push(
    `INSERT INTO user_events (id, user_id, actor_id, message, created_at) VALUES (${[id('u'), US.laura.id, US.admin.id, 'Lo agregó a Bodega de seminuevos.', hace(24 * 60)].map(q).join(', ')});`,
    `INSERT INTO user_events (id, user_id, actor_id, message, created_at) VALUES (${[id('u'), US.sofia.id, US.miguel.id, 'Cambió el puesto: Asesor de ventas → Valuador.', hace(24 * 40)].map(q).join(', ')});`,
  );

  const coches = CARROS.map((f, i) => {
    const [condition, brand, model, version, year, color, mileage, transmission, price, status, ag, plates, notes] = f;
    const stock = `${condition === 'nuevo' ? 'N' : 'S'}-${String(2100 + i * 13).padStart(5, '0')}`;
    const vin = `3G1${String.fromCharCode(65 + (i % 20))}${String(year).slice(2)}${String(1000003 * (i + 7)).padStart(10, '0').slice(-10)}X`;
    const texto = normalizar([brand, model, version, year, color, plates, vin, stock, transmission, condition, notes].filter(Boolean).join(' '));
    return {
      id: id('c'), condition, brand, model, version, year, color, mileage, transmission, price, status, ag, plates, notes, stock, vin,
      agency_id: AG[ag].id as string, transit_id: null as string | null,
      search_text: `${texto} ${texto.replace(/[-.]/g, '')}`,
      created_at: hace(condition === 'nuevo' ? 24 * (20 - (i % 12)) : 24 * (170 - i * 6)),
      updated_at: '',
    };
  });
  const porModelo = (modelo: string, cond?: string) => coches.find((c) => c.model === modelo && (!cond || c.condition === cond))!;

  type Ev = { car: string; user: string; type: string; message: string; at: string };
  const eventos: Ev[] = [];
  const ev = (car: (typeof coches)[number], u: ClaveUsuario, type: string, message: string, horas: number) =>
    eventos.push({ car: car.id, user: US[u].id, type, message, at: hace(horas) });

  type Mov = { id: string; car: string; from: string; to: string; driver: string | null; driver_name: string | null; status: string; notes: string | null; by: string; at: string; closed_by: string | null; closed_at: string | null; close_notes: string | null; transfer: number };
  const movs: Mov[] = [];

  function trasladoPasado(c: (typeof coches)[number], de: ClaveAgencia, a: ClaveAgencia, chofer: ClaveUsuario, registra: ClaveUsuario, recibe: ClaveUsuario, horas: number, duracion: number, traspaso = false) {
    movs.push({ id: id('m'), car: c.id, from: AG[de].id, to: AG[a].id, driver: US[chofer].id, driver_name: null, status: 'entregado', notes: null, by: US[registra].id, at: hace(horas), closed_by: US[recibe].id, closed_at: hace(horas - duracion), close_notes: null, transfer: traspaso ? 1 : 0 });
    ev(c, registra, 'salida', `Registró la salida de ${AG[de].name} hacia ${AG[a].name}${traspaso ? ' como traspaso (al llegar será de esa agencia)' : ''}. Lo lleva ${US[chofer].name}.`, horas);
    ev(c, recibe, 'llegada', `Confirmó que llegó a ${AG[a].name}. Lo trajo ${US[chofer].name}.`, horas - duracion);
    if (traspaso) ev(c, recibe, 'traspaso', `Traspaso: ahora es de ${AG[a].name} (antes de ${AG[de].name}).`, horas - duracion - 0.01);
  }
  function trasladoCancelado(c: (typeof coches)[number], de: ClaveAgencia, a: ClaveAgencia, chofer: ClaveUsuario, registra: ClaveUsuario, horas: number) {
    movs.push({ id: id('m'), car: c.id, from: AG[de].id, to: AG[a].id, driver: US[chofer].id, driver_name: null, status: 'cancelado', notes: 'Para prueba de manejo', by: US[registra].id, at: hace(horas), closed_by: US[registra].id, closed_at: hace(horas - 0.3), close_notes: 'El cliente ya no vino', transfer: 0 });
    ev(c, registra, 'salida', `Registró la salida de ${AG[de].name} hacia ${AG[a].name}. Lo lleva ${US[chofer].name}. Nota: Para prueba de manejo`, horas);
    ev(c, registra, 'cancelado', `Canceló el traslado a ${AG[a].name}. El carro sigue en ${AG[de].name}.`, horas - 0.3);
  }
  function enCamino(c: (typeof coches)[number], a: ClaveAgencia, registra: ClaveUsuario, chofer: ClaveUsuario | null, nombreLibre: string | null, horas: number, nota: string | null, traspaso = false) {
    const m: Mov = { id: id('m'), car: c.id, from: c.agency_id, to: AG[a].id, driver: chofer ? US[chofer].id : null, driver_name: nombreLibre, status: 'transito', notes: nota, by: US[registra].id, at: hace(horas), closed_by: null, closed_at: null, close_notes: null, transfer: traspaso ? 1 : 0 };
    movs.push(m);
    c.transit_id = m.id;
    ev(c, registra, 'salida', `Registró la salida de ${AG[c.ag].name} hacia ${AG[a].name}${traspaso ? ' como traspaso (al llegar será de esa agencia)' : ''}. Lo lleva ${chofer ? US[chofer].name : nombreLibre}.${nota ? ` Nota: ${nota}` : ''}`, horas);
  }

  // Historial de traslados ya cerrados
  const corolla = porModelo('Corolla');
  const aveo = porModelo('Aveo', 'seminuevo');
  const versa = porModelo('Versa');
  const trax = porModelo('Trax');
  const mazda = porModelo('3');
  const jetta = porModelo('Jetta');
  trasladoPasado(versa, 'uni', 'erm', 'carlos', 'laura', 'carlos', 24 * 30, 1.2, true);
  trasladoPasado(trax, 'ixt', 'tex', 'jorge', 'jorge', 'sofia', 24 * 18, 2.5, true);
  trasladoPasado(mazda, 'uni', 'ixt', 'jorge', 'laura', 'jorge', 24 * 9, 1.8, true);
  trasladoPasado(corolla, 'uni', 'tex', 'sofia', 'laura', 'sofia', 24 * 4, 1.5);
  trasladoPasado(corolla, 'tex', 'uni', 'sofia', 'sofia', 'laura', 24 * 2, 1.4);
  trasladoCancelado(aveo, 'uni', 'erm', 'carlos', 'laura', 30);
  trasladoPasado(jetta, 'erm', 'tex', 'carlos', 'carlos', 'sofia', 24 * 12, 2);
  trasladoPasado(porModelo('Cavalier'), 'ixt', 'hoj', 'jorge', 'jorge', 'jorge', 22, 1.1);
  trasladoPasado(porModelo('CR-V'), 'tex', 'sus', 'sofia', 'sofia', 'sofia', 24 * 3, 1.3);
  trasladoPasado(porModelo('Beat'), 'uni', 'bod', 'laura', 'laura', 'admin', 24 * 6, 1.6);

  // Cambios de estado y precio
  // Apartados y ventas: un asesor de nuevos también vende seminuevos
  const diaMx = (dias: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date(ahora + dias * 86_400_000));
  const corta = (d: string) => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`));
  const apartados: [string, string | undefined, ClaveUsuario, string, number, number, string | null][] = [
    // [modelo, condición, quién lo apartó, cliente, vence en días, hace horas, nota]
    ['Tracker', 'nuevo', 'carlos', 'Fam. Hernández', 3, 26, 'Dejó enganche; entrega el sábado.'],
    ['S10 Max', 'nuevo', 'rosa', 'Constructora del Valle (flotilla)', -1, 24 * 4, 'Faltan 2 unidades iguales.'],
    ['Jetta', 'seminuevo', 'miguel', 'Luis Ortega', 0, 9, null],
  ];
  const ventas: { car: (typeof coches)[number]; por: ClaveUsuario; cliente: string; vence: string; at: string }[] = [];
  for (const [modelo, cond, por, cliente, vence, horas, nota] of apartados) {
    const car = porModelo(modelo, cond);
    const hasta = diaMx(vence);
    ev(car, por, 'venta', `Lo apartó para ${cliente} hasta el ${corta(hasta)}.${nota ? ` Nota: ${nota}` : ''}`, horas);
    ventas.push({ car, por, cliente, vence: hasta, at: '' });
  }
  const onixVendido = porModelo('Onix', 'seminuevo');
  ev(onixVendido, 'carlos', 'venta', 'Lo apartó para Mariana Soto hasta el ' + corta(diaMx(-2)) + '.', 24 * 5);
  ev(onixVendido, 'miguel', 'venta', 'Lo marcó como vendido a Mariana Soto; lo vendió Carlos Ruiz. Nota: Falta entregar factura.', 24 * 3);
  ev(porModelo('Cavalier'), 'jorge', 'estado', 'Cambió el estado: Disponible → En taller.', 22);
  ev(porModelo('CR-V'), 'sofia', 'estado', 'Cambió el estado: Disponible → En taller.', 24 * 3);
  ev(mazda, 'laura', 'editado', 'Editó precio $319,900 → $309,500.', 24 * 5);

  // Traslados en curso
  enCamino(porModelo('Blazer'), 'erm', 'laura', 'carlos', null, 1.3, 'Cliente lo quiere ver hoy en Ermita.');
  enCamino(porModelo('Equinox', 'seminuevo'), 'uni', 'carlos', 'jorge', null, 4.5, null, true);
  enCamino(porModelo('Montana'), 'ixt', 'sofia', null, 'Grúa de traslados', 31, 'Va en grúa con otras unidades.', true);

  // Alta de cada carro (en la agencia de origen de su primer traslado)
  for (const c of coches) {
    const primero = movs.filter((m) => m.car === c.id).sort((a, b) => a.at.localeCompare(b.at))[0];
    const origen = (Object.keys(AG) as ClaveAgencia[]).find((k) => AG[k].id === (primero?.from ?? c.agency_id))!;
    // Los carros los dan de alta los valuadores (o el gerente donde no hay valuador)
    // En Universidad: los seminuevos los da de alta la valuadora de seminuevos y los nuevos, el gerente de nuevos
    const quien: ClaveUsuario = origen === 'uni' ? (c.condition === 'nuevo' ? 'daniel' : 'ana') : origen === 'tex' ? 'sofia' : origen === 'erm' ? 'miguel' : 'admin';
    if (AG[origen].kind !== 'agencia') throw new Error(`El carro ${c.model} se daría de alta en ${AG[origen].name}`);
    ev(c, quien, 'creado', `Dio de alta el carro (${c.condition}) en ${AG[origen].name}.`, (ahora - Date.parse(c.created_at)) / 3_600_000);
  }

  // Avisos de ubicación abiertos
  const avisos: { car: (typeof coches)[number]; por: ClaveUsuario; ag: ClaveAgencia | null; notas: string; horas: number }[] = [
    { car: mazda, por: 'sofia', ag: 'tex', notas: 'Está en el patio de Texcoco, junto a la entrada.', horas: 3 },
    { car: aveo, por: 'carlos', ag: null, notas: 'Fui por él a Universidad y no estaba en el patio.', horas: 2 },
  ];
  for (const a of avisos) {
    ev(a.car, a.por, 'reporte', a.ag ? `Avisó que lo vio en ${AG[a.ag].name}, aunque la app decía ${AG[a.car.ag].name}. Nota: ${a.notas}` : `Avisó que no lo encuentra en ${AG[a.car.ag].name}. Nota: ${a.notas}`, a.horas);
  }

  const responsable = new Map<string, string>();
  for (const c of coches) {
    const propios = movs.filter((m) => m.car === c.id).sort((a, b) => a.at.localeCompare(b.at));
    let home = propios[0]?.from ?? c.agency_id;
    for (const m of propios) if (m.transfer && m.status === 'entregado') home = m.to;
    responsable.set(c.id, home);
  }

  for (const c of coches) {
    const ult = eventos.filter((e) => e.car === c.id).sort((a, b) => b.at.localeCompare(a.at))[0];
    c.updated_at = ult?.at ?? c.created_at;
    sql.push(
      `INSERT INTO cars (id, stock_number, vin, plates, brand, model, version, year, color, mileage, transmission, price, status, condition, notes, agency_id, home_agency_id, transit_id, search_text, created_by, created_at, updated_at) VALUES (${[
        c.id, c.stock, c.vin, c.plates, c.brand, c.model, c.version, c.year, c.color, c.mileage, c.transmission, c.price, c.status, c.condition,
        c.notes, c.agency_id, responsable.get(c.id), c.transit_id, c.search_text, US.admin.id, c.created_at, c.updated_at,
      ].map(q).join(', ')});`,
    );
  }
  // Carros que se quitaron del inventario (para el registro de altas y bajas)
  const quitados: [string, string, string, number, string, ClaveAgencia, ClaveUsuario, ClaveUsuario, string, number, number][] = [
    // [marca, modelo, versión, año, color, agencia, dio de alta, quitó, motivo, horas alta, horas baja]
    ['Chevrolet', 'Spark', 'LT', 2019, 'Azul', 'ixt', 'admin', 'admin', 'Se capturó dos veces (duplicado del N-02100).', 24 * 15, 24 * 15 - 2],
    ['Nissan', 'March', 'Sense', 2018, 'Gris', 'tex', 'sofia', 'miguel', 'Se regresó al cliente: no se cerró la compra a cuenta.', 24 * 8, 24 * 6],
  ];
  for (const [brand, model, version, year, color, ag, alta, baja, motivo, hAlta, hBaja] of quitados) {
    const cid = id('c');
    const texto = normalizar([brand, model, version, year, color].join(' '));
    sql.push(
      `INSERT INTO cars (id, brand, model, version, year, color, status, condition, agency_id, home_agency_id, search_text, created_by, created_at, updated_at, deleted_at) VALUES (${[
        cid, brand, model, version, year, color, 'disponible', 'seminuevo', AG[ag].id, AG[ag].id, texto, US[alta].id, hace(hAlta), hace(hBaja), hace(hBaja),
      ].map(q).join(', ')});`,
    );
    eventos.push({ car: cid, user: US[alta].id, type: 'creado', message: `Dio de alta el carro (seminuevo) en ${AG[ag].name}.`, at: hace(hAlta) });
    eventos.push({ car: cid, user: US[baja].id, type: 'eliminado', message: `Quitó el carro del inventario. Motivo: ${motivo}`, at: hace(hBaja) });
  }

  for (const m of movs) {
    sql.push(
      `INSERT INTO movements (id, car_id, from_agency_id, to_agency_id, driver_id, driver_name, status, notes, started_by, started_at, closed_by, closed_at, close_notes, transfer) VALUES (${[
        m.id, m.car, m.from, m.to, m.driver, m.driver_name, m.status, m.notes, m.by, m.at, m.closed_by, m.closed_at, m.close_notes, m.transfer,
      ].map(q).join(', ')});`,
    );
  }
  for (const e of eventos) {
    sql.push(`INSERT INTO car_events (id, car_id, user_id, type, message, created_at) VALUES (${[id('e'), e.car, e.user, e.type, e.message, e.at].map(q).join(', ')});`);
  }
  // Catálogo: ofertas, promociones y descripciones para clientes (de ejemplo)
  const enDias = (d: number) => new Date(ahora + d * 86_400_000).toISOString().slice(0, 10);
  const catalogo: [string, string | undefined, number | null, string | null, number | null, string | null][] = [
    // [modelo, condición, precio de oferta, promoción, días de vigencia, descripción]
    ['Groove', 'nuevo', 359900, 'Bono de $20,000', 24, 'SUV compacta con pantalla táctil, cámara de reversa y conectividad con tu celular.'],
    ['Onix', 'nuevo', null, 'Tasa preferencial en financiamiento', 24, 'Sedán eficiente y equipado, ideal para la ciudad.'],
    ['Captiva', 'nuevo', 529900, 'Bono de $20,000', 24, 'SUV de 7 pasajeros con gran espacio de carga.'],
    ['Aveo', 'seminuevo', 189900, 'Precio especial', null, 'Un solo dueño, servicios al corriente.'],
    ['Corolla', 'seminuevo', null, null, null, 'Muy buen estado, llantas nuevas.'],
    ['Versa', 'seminuevo', 229900, 'Rebajado', 10, null],
  ];
  for (const [modelo, cond, oferta, promo, dias, desc] of catalogo) {
    const c = porModelo(modelo, cond);
    sql.push(
      `UPDATE cars SET sale_price = ${q(oferta)}, promo_text = ${q(promo)}, promo_until = ${q(dias === null ? null : enDias(dias))}, public_description = ${q(desc)} WHERE id = ${q(c.id)};`,
    );
  }
  // El Jetta (apartado) y el Beat (en preparación) no se publican todavía; al Beat aún no le ponen precio
  sql.push(`UPDATE cars SET published = 0, price = NULL WHERE id IN (${q(porModelo('Beat').id)});`);
  const promos: [string, string, string | null, number | null][] = [
    ['Bonos de hasta $20,000 en SUVs nuevas', 'Pregunta por Groove y Captiva en cualquiera de nuestras agencias.', 'nuevo', 24],
    ['Seminuevos con enganche desde 10%', 'Llévate tu seminuevo con planes a tu medida. Sujeto a aprobación de crédito.', 'seminuevo', 30],
  ];
  promos.forEach(([title, body, cond, dias], i) =>
    sql.push(
      `INSERT INTO promos (id, title, body, condition, until, active, created_by, created_at) VALUES (${[`pr${i + 1}`, title, body, cond, dias === null ? null : enDias(dias), 1, US.admin.id, hace(24 * (3 + i))].map(q).join(', ')});`,
    ),
  );

  for (const a of avisos) {
    sql.push(
      `INSERT INTO reports (id, car_id, agency_id, notes, status, created_by, created_at) VALUES (${[id('r'), a.car.id, a.ag ? AG[a.ag].id : null, a.notas, 'abierto', US[a.por].id, hace(a.horas)].map(q).join(', ')});`,
    );
  }

  for (const v of ventas) {
    sql.push(`UPDATE cars SET reserved_by = ${q(US[v.por].id)}, reserved_for = ${q(v.cliente)}, reserved_until = ${q(v.vence)} WHERE id = ${q(v.car.id)};`);
  }
  sql.push(`UPDATE cars SET sold_by = ${q(US.carlos.id)}, sold_at = ${q(hace(24 * 3))}, reserved_for = 'Mariana Soto' WHERE id = ${q(onixVendido.id)};`);

  // Historial de los lugares: alta de cada uno y algunos cambios
  const ARTICULO: Record<string, string> = { agencia: 'la agencia', bodega: 'la bodega', taller: 'el taller', otro: 'el lugar' };
  for (const a of AGENCIAS_DEMO) {
    sql.push(
      `INSERT INTO agency_events (id, agency_id, agency_name, actor_id, message, created_at) VALUES (${[
        id('l'), a.id, a.name, US.admin.id, `Dio de alta ${ARTICULO[a.kind]} ${a.name} y lo puso en el mapa.`, hace(24 * 150),
      ].map(q).join(', ')});`,
    );
  }
  sql.push(
    `INSERT INTO agency_events (id, agency_id, agency_name, actor_id, message, created_at) VALUES (${[
      id('l'), AG.sus.id, AG.sus.name, US.rosa.id, `Editó ${AG.sus.name}: notas, movió su ubicación en el mapa.`, hace(24 * 20),
    ].map(q).join(', ')});`,
  );

  // Conteos de patio de ejemplo: Ixtapaluca hace 2 días (todo cuadró) y Ermita hace 9 días (faltó uno).
  // En Universidad nunca se ha hecho uno: la app se lo recuerda a su gente.
  const conteos: [ClaveAgencia, ClaveUsuario, number, string | null][] = [
    ['ixt', 'jorge', 50, null],
    ['erm', 'miguel', 24 * 9, 'El estacionamiento de atrás estaba cerrado.'],
  ];
  for (const [ag, quien, horas, notas] of conteos) {
    const aqui = coches.filter((c) => c.agency_id === AG[ag].id && !c.transit_id);
    const faltante = ag === 'erm' ? aqui[aqui.length - 1] : null;
    const vistos = aqui.filter((c) => c !== faltante);
    const kid = id('k');
    const at = hace(horas);
    sql.push(
      `INSERT INTO counts (id, agency_id, user_id, started_at, created_at, expected, found, missing, extra, notes) VALUES (${[
        kid, AG[ag].id, US[quien].id, hace(horas + 0.5), at, aqui.length, vistos.length, faltante ? 1 : 0, 0, notas,
      ].map(q).join(', ')});`,
    );
    for (const c of vistos) {
      sql.push(`INSERT INTO count_items (count_id, car_id, result) VALUES (${q(kid)}, ${q(c.id)}, 'encontrado');`);
      sql.push(`UPDATE cars SET seen_at = ${q(at)}, seen_by = ${q(US[quien].id)}, seen_agency_id = ${q(AG[ag].id)} WHERE id = ${q(c.id)};`);
    }
    if (faltante) {
      sql.push(`INSERT INTO count_items (count_id, car_id, result) VALUES (${q(kid)}, ${q(faltante.id)}, 'faltante');`);
      sql.push(
        `INSERT INTO car_events (id, car_id, user_id, type, message, created_at) VALUES (${[
          id('e'), faltante.id, US[quien].id, 'conteo', `En el conteo de patio de ${AG[ag].name} no se encontró.`, at,
        ].map(q).join(', ')});`,
      );
    }
  }
  return sql;
}
