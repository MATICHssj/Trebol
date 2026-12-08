// Genera seed/demo.sql con datos de ejemplo para el prototipo.
// Uso: node scripts/seed.mjs   (las contraseñas quedan en seed/credenciales.txt, que no se sube a git)
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

mkdirSync('seed', { recursive: true });
const ARCHIVO_CRED = 'seed/credenciales.txt';

// Una contraseña compartida para las cuentas de demostración (se conserva entre ejecuciones).
let password;
if (existsSync(ARCHIVO_CRED)) {
  password = readFileSync(ARCHIVO_CRED, 'utf8').match(/Contraseña: (\S+)/)[1];
} else {
  const alfabeto = 'abcdefghjkmnpqrstuvwxyz23456789';
  const r = randomBytes(8);
  password = 'trebol-' + Array.from(r, (b) => alfabeto[b % alfabeto.length]).join('');
}

function hash(p) {
  const salt = randomBytes(16);
  const h = pbkdf2Sync(p, salt, 100_000, 32, 'sha256');
  return `pbkdf2$100000$${salt.toString('base64')}$${h.toString('base64')}`;
}

const q = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const ahora = Date.now();
const hace = (horas) => new Date(ahora - horas * 3_600_000).toISOString();
const normalizar = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
let n = 0;
const id = (pref) => `${pref}${(++n).toString(36).padStart(6, '0')}`;

const sql = ['-- Datos de ejemplo generados por scripts/seed.mjs'];
const borrar = ['photos', 'car_events', 'movements', 'cars', 'sessions', 'users', 'agencies'];
borrar.forEach((t) => sql.push(`DELETE FROM ${t};`));

// --- Agencias
const agencias = {
  centro: { id: 'agcentro', name: 'Agencia Centro', address: 'Av. Juárez 120, Centro', phone: '55 1234 5601' },
  norte: { id: 'agnorte1', name: 'Agencia Norte', address: 'Blvd. Norte 450, Col. Industrial', phone: '55 1234 5602' },
  sur: { id: 'agsur001', name: 'Agencia Sur', address: 'Calz. del Sur 88, Col. Jardines', phone: '55 1234 5603' },
  poniente: { id: 'agponien', name: 'Seminuevos Poniente', address: 'Periférico Pte. 2010', phone: '55 1234 5604' },
};
for (const a of Object.values(agencias)) {
  sql.push(`INSERT INTO agencies (id, name, address, phone, active, created_at) VALUES (${q(a.id)}, ${q(a.name)}, ${q(a.address)}, ${q(a.phone)}, 1, ${q(hace(24 * 120))});`);
}

// --- Usuarios
const TODOS = ['carros.agregar', 'carros.editar', 'carros.eliminar', 'carros.mover', 'exportar', 'agencias.gestionar', 'usuarios.gestionar'];
const usuarios = {
  admin: { name: 'Administrador General', email: 'admin@trebol.demo', perms: TODOS, agency: 'centro', status: 'activo' },
  laura: { name: 'Laura Méndez', email: 'laura@trebol.demo', perms: ['carros.agregar', 'carros.editar', 'carros.mover', 'exportar'], agency: 'norte', status: 'activo' },
  carlos: { name: 'Carlos Ruiz', email: 'carlos@trebol.demo', perms: ['carros.mover'], agency: 'sur', status: 'activo' },
  sofia: { name: 'Sofía Herrera', email: 'sofia@trebol.demo', perms: ['carros.mover', 'carros.editar'], agency: 'poniente', status: 'activo' },
  pedro: { name: 'Pedro Gómez', email: 'pedro@trebol.demo', perms: [], agency: 'centro', status: 'pendiente' },
};
for (const [clave, u] of Object.entries(usuarios)) {
  u.id = `us${clave.padEnd(6, '0')}`;
  sql.push(
    `INSERT INTO users (id, name, email, phone, password_hash, status, permissions, agency_id, created_at, approved_by, approved_at) VALUES (${q(u.id)}, ${q(u.name)}, ${q(u.email)}, NULL, ${q(hash(password))}, ${q(u.status)}, ${q(JSON.stringify(u.perms))}, ${q(agencias[u.agency].id)}, ${q(hace(clave === 'pedro' ? 3 : 24 * 100))}, ${u.status === 'activo' && clave !== 'admin' ? q('usadmin0') : 'NULL'}, ${u.status === 'activo' && clave !== 'admin' ? q(hace(24 * 99)) : 'NULL'});`,
  );
}

// --- Carros: [marca, modelo, versión, año, color, km, transmisión, precio, estado, agencia, placas, notas]
const carros = [
  ['Nissan', 'Versa', 'Advance', 2021, 'Rojo', 42300, 'Automática', 239900, 'disponible', 'centro', 'NXR-214-A', null],
  ['Chevrolet', 'Aveo', 'LT', 2020, 'Blanco', 58100, 'Manual', 179900, 'disponible', 'centro', 'MKL-883-B', 'Un servicio pendiente de 60,000 km.'],
  ['Volkswagen', 'Jetta', 'Comfortline', 2019, 'Gris', 71500, 'Automática', 289000, 'apartado', 'centro', 'PJT-551-C', 'Apartado por cliente de Laura. Entrega el viernes.'],
  ['Toyota', 'Corolla', 'LE', 2022, 'Plata', 25400, 'CVT', 379000, 'disponible', 'norte', 'TCR-190-D', null],
  ['Mazda', '3', 'i Sport Sedán', 2020, 'Azul', 49800, 'Automática', 319500, 'disponible', 'norte', 'MZD-302-E', 'Llaves de repuesto en la caja fuerte.'],
  ['Honda', 'CR-V', 'Turbo Plus', 2019, 'Negro', 83200, 'CVT', 429000, 'taller', 'norte', 'HCR-776-F', 'Cambio de balatas y alineación.'],
  ['Kia', 'Rio', 'EX', 2021, 'Blanco', 37200, 'Automática', 259900, 'disponible', 'sur', 'KRO-445-G', null],
  ['Hyundai', 'Tucson', 'GLS', 2020, 'Gris', 66000, 'Automática', 389900, 'disponible', 'sur', 'HTS-908-H', null],
  ['Nissan', 'Sentra', 'Sense', 2022, 'Negro', 21900, 'CVT', 339000, 'apartado', 'sur', 'NST-617-J', null],
  ['Ford', 'Ranger', 'XLT 4x2', 2021, 'Blanco', 54300, 'Manual', 469000, 'disponible', 'poniente', 'FRN-120-K', 'Con caja de batea.'],
  ['Volkswagen', 'Vento', 'Highline', 2020, 'Rojo', 61200, 'Automática', 219900, 'disponible', 'poniente', 'VVT-733-L', 'Rayón leve en defensa trasera.'],
  ['Chevrolet', 'Onix', 'Premier', 2022, 'Azul', 18700, 'Automática', 299900, 'disponible', 'poniente', 'CON-502-M', null],
  ['Toyota', 'Hilux', 'SR', 2018, 'Plata', 98400, 'Manual', 399000, 'vendido', 'centro', 'THX-310-N', 'Vendido, falta entregar factura.'],
  ['Seat', 'Ibiza', 'Style', 2019, 'Naranja', 64100, 'Manual', 199900, 'disponible', 'centro', 'SIB-288-P', null],
  ['Mitsubishi', 'L200', 'GLS', 2020, 'Gris', 77000, 'Manual', 409000, 'taller', 'sur', 'ML2-654-Q', 'Revisión de clutch.'],
  // En tránsito (se registran más abajo)
  ['Nissan', 'Kicks', 'Exclusive', 2021, 'Naranja', 33900, 'CVT', 349900, 'disponible', 'centro', 'NKC-401-R', null],
  ['Kia', 'Seltos', 'EX Pack', 2022, 'Blanco', 15200, 'Automática', 429900, 'apartado', 'norte', 'KSL-822-S', 'Cliente lo quiere ver en Agencia Sur.'],
  ['Chevrolet', 'Tracker', 'LT', 2021, 'Vino', 40100, 'Automática', 339900, 'disponible', 'poniente', 'CTR-119-T', null],
];

const vinBase = '3N1CN7AD';
const coches = carros.map((c, i) => {
  const [brand, model, version, year, color, mileage, transmission, price, status, agencia, plates, notes] = c;
  const carro = {
    id: id('c'),
    stock_number: `SN-${String(140 + i * 7).padStart(4, '0')}`,
    vin: `${vinBase}${String(year).slice(2)}${String(100000 + i * 7919).slice(-6)}X`.slice(0, 17).toUpperCase(),
    plates, brand, model, version, year, color, mileage, transmission, price, status, notes,
    agency_id: agencias[agencia].id,
    agencia,
    created_at: hace(24 * (90 - i * 4)),
  };
  const textos = [brand, model, version, year, color, plates, carro.vin, carro.stock_number, transmission, notes].filter(Boolean).join(' ');
  const nn = normalizar(textos);
  carro.search_text = `${nn} ${nn.replace(/[-.]/g, '')}`;
  return carro;
});

const eventos = [];
const movimientos = [];
const ev = (car, user, type, message, horas) => eventos.push({ id: id('e'), car_id: car.id, user_id: usuarios[user].id, type, message, created_at: hace(horas) });


// Algunos traslados ya completados (historial)
function trasladoPasado(c, de, a, chofer, horasSalida, horasLlegada, quienRecibe) {
  movimientos.push({
    id: id('m'), car_id: c.id, from: agencias[de].id, to: agencias[a].id, driver_id: usuarios[chofer].id, status: 'entregado',
    started_by: usuarios[chofer].id, started_at: hace(horasSalida), closed_by: usuarios[quienRecibe].id, closed_at: hace(horasLlegada),
  });
  ev(c, chofer, 'salida', `Registró la salida de ${agencias[de].name} hacia ${agencias[a].name}. Lo lleva ${usuarios[chofer].name}.`, horasSalida);
  ev(c, quienRecibe, 'llegada', `Confirmó la llegada a ${agencias[a].name}.`, horasLlegada);
}
trasladoPasado(coches[3], 'centro', 'norte', 'carlos', 24 * 40, 24 * 40 - 3, 'laura');
trasladoPasado(coches[7], 'norte', 'sur', 'carlos', 24 * 21, 24 * 21 - 2, 'carlos');
trasladoPasado(coches[10], 'sur', 'poniente', 'sofia', 24 * 12, 24 * 12 - 4, 'sofia');
trasladoPasado(coches[0], 'centro', 'norte', 'laura', 24 * 3, 24 * 3 - 1.5, 'laura');
trasladoPasado(coches[0], 'norte', 'centro', 'laura', 26, 24, 'admin');

// Cambios de estado y precio
ev(coches[2], 'laura', 'estado', 'Cambió el estado: Disponible → Apartado.', 30);
ev(coches[12], 'admin', 'estado', 'Cambió el estado: Disponible → Vendido.', 24 * 2);
ev(coches[5], 'laura', 'estado', 'Cambió el estado: Disponible → En taller.', 20);
ev(coches[4], 'laura', 'editado', 'Editó precio $329,000 → $319,500.', 24 * 5);
ev(coches[8], 'carlos', 'estado', 'Cambió el estado: Disponible → Apartado.', 9);

// Carros en camino ahora mismo
function enCamino(c, a, chofer, nombreLibre, horas, nota) {
  const m = {
    id: id('m'), car_id: c.id, from: c.agency_id, to: agencias[a].id, driver_id: chofer ? usuarios[chofer].id : null, driver_name: nombreLibre,
    status: 'transito', notes: nota, started_by: usuarios[chofer ?? 'admin'].id, started_at: hace(horas),
  };
  movimientos.push(m);
  c.transit_id = m.id;
  ev(c, chofer ?? 'admin', 'salida', `Registró la salida de ${agencias[c.agencia].name} hacia ${agencias[a].name}. Lo lleva ${chofer ? usuarios[chofer].name : nombreLibre}.${nota ? ` Nota: ${nota}` : ''}`, horas);
}
enCamino(coches[15], 'sur', 'carlos', null, 1.3, 'Para prueba de manejo con cliente.');
enCamino(coches[16], 'sur', 'laura', null, 4.5, null);
enCamino(coches[17], 'norte', null, 'Chofer de traslados (Don Beto)', 31, 'Va por la mañana.');

// Alta de cada carro (en la agencia de origen de su primer traslado)
for (const c of coches) {
  const primero = movimientos.filter((m) => m.car_id === c.id).sort((a, b) => a.started_at.localeCompare(b.started_at))[0];
  const origen = primero ? Object.keys(agencias).find((k) => agencias[k].id === primero.from) : c.agencia;
  const quien = { centro: 'admin', norte: 'laura', sur: 'admin', poniente: 'sofia' }[origen];
  ev(c, quien, 'creado', `Dio de alta el carro en ${agencias[origen].name}.`, (ahora - Date.parse(c.created_at)) / 3_600_000);
}

for (const c of coches) {
  const ult = eventos.filter((e) => e.car_id === c.id).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  c.updated_at = ult?.created_at ?? c.created_at;
  sql.push(
    `INSERT INTO cars (id, stock_number, vin, plates, brand, model, version, year, color, mileage, transmission, price, status, notes, agency_id, transit_id, search_text, created_by, created_at, updated_at) VALUES (${[
      c.id, c.stock_number, c.vin, c.plates, c.brand, c.model, c.version, c.year, c.color, c.mileage, c.transmission, c.price, c.status, c.notes,
      c.agency_id, c.transit_id ?? null, c.search_text, usuarios.admin.id, c.created_at, c.updated_at,
    ].map(q).join(', ')});`,
  );
}
for (const m of movimientos) {
  sql.push(
    `INSERT INTO movements (id, car_id, from_agency_id, to_agency_id, driver_id, driver_name, status, notes, started_by, started_at, closed_by, closed_at) VALUES (${[
      m.id, m.car_id, m.from, m.to, m.driver_id, m.driver_name ?? null, m.status, m.notes ?? null, m.started_by, m.started_at, m.closed_by ?? null, m.closed_at ?? null,
    ].map(q).join(', ')});`,
  );
}
for (const e of eventos) {
  sql.push(`INSERT INTO car_events (id, car_id, user_id, type, message, created_at) VALUES (${[e.id, e.car_id, e.user_id, e.type, e.message, e.created_at].map(q).join(', ')});`);
}

writeFileSync('seed/demo.sql', sql.join('\n') + '\n');
writeFileSync(
  ARCHIVO_CRED,
  `Cuentas de demostración de Trébol\nContraseña: ${password}\n\n` +
    Object.values(usuarios)
      .map((u) => `${u.email.padEnd(22)} ${u.name} (${u.status === 'pendiente' ? 'pendiente de aprobar' : u.perms.length === TODOS.length ? 'administrador' : u.perms.join(', ')})`)
      .join('\n') +
    '\n',
);
console.log(`✓ seed/demo.sql (${coches.length} carros, ${movimientos.length} movimientos, ${eventos.length} eventos)`);
console.log(`✓ ${ARCHIVO_CRED}`);
