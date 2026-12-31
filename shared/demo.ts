// Datos de ejemplo del software, iguales para todos los clientes. Los usan scripts/seed.ts (base real) y la demo del navegador.
//  - Son inventados: lugares, personas, autos, precios e historial.
//  - Cada cliente puede poner sus lugares, sus autos nuevos y más agencias en clientes/<id>.json («lugares», «autos», «agencias»); los textos los toman de ahí.
// Solo importa archivos con su extensión .ts, para que Node pueda ejecutarlo directamente.
import type { DatosDemo } from './cliente.ts';
import { digitoVin, letraDeAno } from './vin.ts';
import { sentenciasOperacion } from './demo-operacion.ts';

export interface OpcionesDemo {
  /** Momento de referencia (ms) para que las fechas se vean recientes. */
  ahora: number;
  password: string;
  hash: (password: string) => Promise<string> | string;
  /** Lugares, autos nuevos y agencias del cliente */
  cliente?: DatosDemo;
}

const LUGARES = [
  { clave: 'toyota1', id: 'agtoyno0', name: 'Toyota Norte', kind: 'agencia', brand: 'Toyota', lat: 19.492, lng: -99.128, address: 'Zona norte (lugar de ejemplo)', notes: 'Nuevos y tomas a cuenta' },
  { clave: 'toyota2', id: 'agtoysu0', name: 'Toyota Sur', kind: 'agencia', brand: 'Toyota', lat: 19.304, lng: -99.142, address: 'Zona sur (lugar de ejemplo)', notes: 'Nuevos y tomas a cuenta' },
  { clave: 'honda', id: 'aghoncen', name: 'Honda Centro', kind: 'agencia', brand: 'Honda', lat: 19.424, lng: -99.168, address: 'Zona centro (lugar de ejemplo)', notes: 'Nuevos y tomas a cuenta' },
  { clave: 'kia', id: 'agkiapon', name: 'Kia Poniente', kind: 'agencia', brand: 'Kia', lat: 19.383, lng: -99.246, address: 'Zona poniente (lugar de ejemplo)', notes: 'Nuevos y tomas a cuenta' },
  { clave: 'semi1', id: 'agsemcen', name: 'Seminuevos Centro', kind: 'agencia', brand: 'Seminuevos', lat: 19.392, lng: -99.118, address: 'Zona centro (lugar de ejemplo)', notes: 'Seminuevos de todas las marcas' },
  { clave: 'semi2', id: 'agsemori', name: 'Seminuevos Oriente', kind: 'agencia', brand: 'Seminuevos', lat: 19.366, lng: -99.022, address: 'Zona oriente (lugar de ejemplo)', notes: 'Seminuevos de todas las marcas' },
  { clave: 'patio', id: 'agpatpre', name: 'Patio de preparación', kind: 'bodega', brand: null, lat: 19.325, lng: -98.965, address: 'Zona oriente (lugar de ejemplo)', notes: 'Seminuevos en preparación: mecánica, lavado y fotos' },
  { clave: 'hojalateria', id: 'aghojpin', name: 'Hojalatería y pintura', kind: 'taller', brand: null, lat: 19.345, lng: -99.075, address: 'Taller externo de ejemplo', notes: 'Recibe de lunes a sábado' },
  { clave: 'suspension', id: 'agtalsus', name: 'Taller de suspensión', kind: 'taller', brand: null, lat: 19.452, lng: -99.058, address: 'Taller externo de ejemplo', notes: null },
] as const;

type ClaveAgencia = (typeof LUGARES)[number]['clave'];
interface Lugar { clave: ClaveAgencia; id: string; name: string; kind: 'agencia' | 'bodega' | 'taller'; brand: string | null; lat: number; lng: number; address: string; notes: string | null }

/** Los lugares de ejemplo con los cambios del cliente y sus agencias de más. */
export function lugaresDemo({ lugares = {}, agencias = [] }: DatosDemo = {}): Lugar[] {
  return [
    ...LUGARES.map((l) => ({ ...l, ...lugares[l.clave] })),
    ...agencias.map(({ clave, name, brand, address, notes, lat, lng }) => ({ clave: clave as ClaveAgencia, id: `ag${clave}`, name, kind: 'agencia' as const, brand, address, notes, lat, lng })),
  ];
}

/**
 * Función que pone el nombre de cada lugar y de cada auto nuevo donde el texto dice {clave} o {modelo de ejemplo}: «Gerente de
 * {honda}», «La {Sienna} llegó». {marca:honda} es la marca que vende ese lugar.
 */
export function ponerNombres(cliente: DatosDemo = {}) {
  const nombres = new Map<string, string>();
  for (const f of CARROS) if (f[0] === 'nuevo') nombres.set(f[2], cliente.autos?.[f[2]]?.model ?? f[2]);
  for (const l of lugaresDemo(cliente)) nombres.set(l.clave, l.name).set(`marca:${l.clave}`, l.brand ?? '');
  return (texto: string) => texto.replace(/\{([^{}]+)\}/g, (todo, clave: string) => nombres.get(clave) ?? todo);
}

function porClave<T extends { clave: string }>(lista: readonly T[]): Record<string, T> {
  return Object.fromEntries(lista.map((x) => [x.clave, x]));
}

// Permisos por puesto (iguales a shared/roles.ts)
const TODOS = [
  'carros.agregar', 'carros.editar', 'carros.eliminar', 'carros.vender', 'carros.mover', 'carros.confirmar_todas',
  'reportes.resolver', 'catalogo.gestionar', 'exportar', 'agencias.gestionar', 'usuarios.agencia', 'usuarios.gestionar', 'costos.ver', 'ventas.reporte', 'caseta.revisar', 'autos.preparar', 'taller.trabajar',
];
const GERENTE = ['carros.agregar', 'carros.editar', 'carros.eliminar', 'carros.vender', 'carros.mover', 'reportes.resolver', 'catalogo.gestionar', 'exportar', 'usuarios.agencia', 'costos.ver', 'ventas.reporte', 'caseta.revisar', 'autos.preparar', 'taller.trabajar'];
const VALUADOR = ['carros.agregar', 'carros.editar', 'carros.mover'];
const MOVER = ['carros.mover', 'caseta.revisar'];
const CASETA = ['caseta.revisar'];
const VENDEDOR = ['carros.vender', 'carros.mover'];

// Personas inventadas (el puesto lleva el nombre del lugar con ponerNombres). ag = agencia principal; mas = otras agencias a su cargo; area = línea (nuevo / seminuevo / null = las dos)
const PERSONAS = [
  { clave: 'admin', id: 'usadmin0', name: 'Administración', email: 'admin@demo.mx', role: 'director', puesto: 'Dirección (administra todo el grupo)', perms: TODOS, ag: 'toyota1', mas: [], area: null, status: 'activo' },
  { clave: 'fer', id: 'usfer000', name: 'Fernanda Ibarra', email: 'fernanda@demo.mx', role: 'gerente_general', puesto: 'Gerente general (todas las agencias)', perms: TODOS, ag: 'toyota1', mas: ['toyota2', 'honda', 'kia', 'semi1', 'semi2', 'patio'], area: null, status: 'activo' },
  { clave: 'ricardo', id: 'usricar0', name: 'Ricardo Navarro', email: 'ricardo@demo.mx', role: 'gerente', puesto: 'Gerente de {toyota1} y {toyota2}', perms: GERENTE, ag: 'toyota1', mas: ['toyota2'], area: null, status: 'activo' },
  { clave: 'monica', id: 'usmonica', name: 'Mónica Arce', email: 'monica@demo.mx', role: 'gerente', puesto: 'Gerente de {honda}', perms: GERENTE, ag: 'honda', mas: [], area: null, status: 'activo' },
  { clave: 'hector', id: 'ushector', name: 'Héctor Lomelí', email: 'hector@demo.mx', role: 'gerente_nuevos', puesto: 'Gerente de nuevos, {toyota1}', perms: GERENTE, ag: 'toyota1', mas: [], area: 'nuevo', status: 'activo' },
  { clave: 'ale', id: 'usale000', name: 'Alejandra Pérez', email: 'alejandra@demo.mx', role: 'gerente_seminuevos', puesto: 'Gerente de seminuevos ({semi1}, {semi2} y patio)', perms: GERENTE, ag: 'semi1', mas: ['semi2', 'patio'], area: 'seminuevo', status: 'activo' },
  { clave: 'ivan', id: 'usivan00', name: 'Iván Ochoa', email: 'ivan@demo.mx', role: 'valuador', puesto: 'Valuador, {semi1}', perms: VALUADOR, ag: 'semi1', mas: [], area: 'seminuevo', status: 'activo' },
  { clave: 'karla', id: 'uskarla0', name: 'Karla Rentería', email: 'karla@demo.mx', role: 'valuador', puesto: 'Valuadora, {toyota2}', perms: VALUADOR, ag: 'toyota2', mas: [], area: null, status: 'activo' },
  { clave: 'luis', id: 'usluis00', name: 'Luis Ramírez', email: 'luis@demo.mx', role: 'vendedor', puesto: 'Asesor de nuevos, {toyota1} (también vende seminuevos)', perms: VENDEDOR, ag: 'toyota1', mas: [], area: 'nuevo', status: 'activo' },
  { clave: 'diana', id: 'usdiana0', name: 'Diana Flores', email: 'diana@demo.mx', role: 'vendedor', puesto: 'Asesora de nuevos, {kia}', perms: VENDEDOR, ag: 'kia', mas: [], area: 'nuevo', status: 'activo' },
  { clave: 'oscar', id: 'usoscar0', name: 'Óscar Medina', email: 'oscar@demo.mx', role: 'vendedor', puesto: 'Asesor, {semi2}', perms: VENDEDOR, ag: 'semi2', mas: [], area: 'seminuevo', status: 'activo' },
  { clave: 'juan', id: 'usjuanc0', name: 'Juan Carlos Ruelas', email: 'juan@demo.mx', role: 'patio', puesto: 'Patio y traslados, {toyota1}', perms: MOVER, ag: 'toyota1', mas: [], area: null, status: 'activo' },
  // Más personal, para que ventas y guardias se vean completas (no aparecen en la lista para entrar)
  { clave: 'daniel', id: 'usdaniel', name: 'Daniel Tovar', email: 'daniel@demo.mx', role: 'vendedor', puesto: 'Asesor, {toyota2}', perms: VENDEDOR, ag: 'toyota2', mas: [], area: null, status: 'activo' },
  { clave: 'paola', id: 'uspaola0', name: 'Paola Rivas', email: 'paola@demo.mx', role: 'vendedor', puesto: 'Asesora, {honda}', perms: VENDEDOR, ag: 'honda', mas: [], area: null, status: 'activo' },
  { clave: 'sofia', id: 'ussofia0', name: 'Sofía Méndez', email: 'sofia@demo.mx', role: 'vendedor', puesto: 'Asesora, {semi1}', perms: VENDEDOR, ag: 'semi1', mas: [], area: 'seminuevo', status: 'activo' },
  { clave: 'hugo', id: 'ushugo00', name: 'Hugo Salcedo', email: 'hugo@demo.mx', role: 'patio', puesto: 'Patio y traslados, {kia}', perms: MOVER, ag: 'kia', mas: [], area: null, status: 'activo' },
  { clave: 'tomas', id: 'ustomas0', name: 'Tomás Rangel', email: 'tomas@demo.mx', role: 'caseta', puesto: 'Caseta, {toyota1}', perms: CASETA, ag: 'toyota1', mas: [], area: null, status: 'activo' },
  { clave: 'beto', id: 'usbeto00', name: 'Roberto Salas', email: 'roberto@demo.mx', role: 'preparador', puesto: 'Lavado y preparación, {semi1}, {semi2} y patio', perms: ['autos.preparar'], ag: 'semi1', mas: ['semi2', 'patio'], area: null, status: 'activo' },
  { clave: 'ramon', id: 'usramon0', name: 'Ramón Cota', email: 'ramon@demo.mx', role: 'taller', puesto: 'Encargado de {hojalateria} y {suspension}', perms: ['taller.trabajar'], ag: 'hojalateria', mas: ['suspension'], area: null, status: 'activo' },
  { clave: 'brenda', id: 'usbrenda', name: 'Brenda Castillo', email: 'brenda@demo.mx', role: 'vendedor', puesto: 'Se registró y espera aprobación', perms: [], ag: 'kia', mas: [], area: null, status: 'pendiente' },
] as const;

type ClaveUsuario = (typeof PERSONAS)[number]['clave'];
const SIN_LISTA: ClaveUsuario[] = ['daniel', 'paola', 'sofia', 'hugo'];
const US = /* @__PURE__ */ porClave(PERSONAS) as Record<ClaveUsuario, (typeof PERSONAS)[number]>;

/** Una persona por cada tipo de panel, para enseñarlos en orden */
const PANELES: Partial<Record<ClaveUsuario, string>> = { luis: 'Vendedor', ivan: 'Valuador', tomas: 'Policía de la entrada', juan: 'Patio y traslados', beto: 'Lavado y preparación', ramon: 'Taller', hector: 'Gerente de nuevos', ale: 'Gerente de seminuevos', fer: 'Gerencia general', admin: 'Administración' };

/** Personas de la demo, con el nombre de sus agencias en el puesto. */
export function personasDemo(cliente: DatosDemo = {}) {
  const poner = ponerNombres(cliente);
  return PERSONAS.filter((p) => !SIN_LISTA.includes(p.clave)).map((p) => ({ clave: p.clave, name: p.name, email: p.email, puesto: poner(p.puesto), status: p.status, panel: PANELES[p.clave], orden: Object.keys(PANELES).indexOf(p.clave) }));
}

// [condición, marca, modelo, versión, año, color, km, transmisión, precio, estado, agencia, placas, notas]
type FilaCarro = [
  'nuevo' | 'seminuevo', string, string, string, number, string, number, string, number,
  'disponible' | 'apartado' | 'vendido' | 'taller', ClaveAgencia, string | null, string | null,
];

// Precios de ejemplo, redondeados: no son precios reales de ninguna agencia.
const CARROS: FilaCarro[] = [
  // Toyota
  ['nuevo', 'Toyota', 'Corolla Cross', 'Híbrido XLE', 2027, 'Blanco', 9, 'CVT', 589900, 'disponible', 'toyota1', null, null],
  ['nuevo', 'Toyota', 'RAV4', 'Híbrida Limited', 2027, 'Gris', 12, 'CVT', 789900, 'disponible', 'toyota1', null, null],
  ['nuevo', 'Toyota', 'Hilux', 'Doble cabina SR', 2027, 'Plata', 14, 'Manual', 589900, 'apartado', 'toyota1', null, 'Flotilla: faltan 2 unidades iguales.'],
  ['nuevo', 'Toyota', 'Yaris Sedán', 'S', 2027, 'Rojo', 6, 'CVT', 339900, 'disponible', 'toyota1', null, null],
  ['nuevo', 'Toyota', 'Corolla', 'SE', 2027, 'Negro', 10, 'CVT', 489900, 'disponible', 'toyota2', null, null],
  ['nuevo', 'Toyota', 'Raize', 'XLE', 2027, 'Azul', 7, 'CVT', 389900, 'disponible', 'toyota2', null, null],
  ['nuevo', 'Toyota', 'Tacoma', 'TRD Off-Road', 2026, 'Gris', 18, 'Automática', 949900, 'disponible', 'toyota2', null, null],
  ['nuevo', 'Toyota', 'Sienna', 'Limited Híbrida', 2026, 'Blanco', 20, 'CVT', 1099900, 'disponible', 'toyota2', null, null],
  ['nuevo', 'Toyota', 'Avanza', 'XLE', 2027, 'Plata', 8, 'Automática', 409900, 'disponible', 'toyota1', null, null],
  ['nuevo', 'Toyota', 'Prius', 'Híbrido', 2027, 'Blanco', 5, 'CVT', 579900, 'disponible', 'toyota1', null, null],
  // Honda
  ['nuevo', 'Honda', 'CR-V', 'Touring Híbrida', 2027, 'Azul', 11, 'CVT', 759900, 'disponible', 'honda', null, null],
  ['nuevo', 'Honda', 'HR-V', 'Touring', 2027, 'Rojo', 8, 'CVT', 529900, 'disponible', 'honda', null, null],
  ['nuevo', 'Honda', 'Civic', 'Sport', 2027, 'Gris', 6, 'CVT', 539900, 'apartado', 'honda', null, null],
  ['nuevo', 'Honda', 'City', 'Prime', 2027, 'Blanco', 9, 'CVT', 379900, 'disponible', 'honda', null, null],
  ['nuevo', 'Honda', 'BR-V', 'Touring', 2027, 'Plata', 12, 'CVT', 469900, 'disponible', 'honda', null, null],
  // Kia
  ['nuevo', 'Kia', 'Sportage', 'SX', 2027, 'Gris', 11, 'Automática', 659900, 'disponible', 'kia', null, null],
  ['nuevo', 'Kia', 'K4', 'GT-Line', 2027, 'Azul', 6, 'CVT', 459900, 'disponible', 'kia', null, null],
  ['nuevo', 'Kia', 'Seltos', 'EX', 2027, 'Blanco', 9, 'CVT', 489900, 'disponible', 'kia', null, null],
  ['nuevo', 'Kia', 'Sonet', 'EX', 2027, 'Rojo', 8, 'CVT', 399900, 'apartado', 'kia', null, null],
  ['nuevo', 'Kia', 'Sorento', 'SX', 2026, 'Negro', 14, 'Automática', 899900, 'disponible', 'kia', null, null],
  // Seminuevos de todas las marcas
  ['seminuevo', 'Toyota', 'Corolla', 'LE', 2022, 'Plata', 25400, 'CVT', 379900, 'disponible', 'semi1', 'JKT-214-B', 'Un solo dueño, servicios en agencia.'],
  ['seminuevo', 'Mazda', '3', 'i Sport Sedán', 2021, 'Rojo', 45200, 'Automática', 329900, 'disponible', 'semi1', 'JLM-617-K', 'Llaves de repuesto en la caja fuerte.'],
  ['seminuevo', 'Nissan', 'Kicks', 'Exclusive', 2022, 'Blanco', 38100, 'CVT', 359900, 'disponible', 'semi1', 'JNK-302-C', 'Tomado a cuenta en {toyota2}.'],
  ['seminuevo', 'Volkswagen', 'Jetta', 'Comfortline', 2020, 'Gris', 61500, 'Automática', 289900, 'apartado', 'semi1', 'JVJ-445-H', null],
  ['seminuevo', 'Ford', 'Ranger', 'XLT', 2021, 'Plata', 72400, 'Manual', 489900, 'disponible', 'semi1', 'JFR-120-L', null],
  ['seminuevo', 'Honda', 'CR-V', 'Turbo Plus', 2020, 'Negro', 68200, 'CVT', 449000, 'disponible', 'semi2', 'JHC-551-D', null],
  ['seminuevo', 'Kia', 'Rio', 'EX', 2021, 'Blanco', 37200, 'Automática', 259900, 'disponible', 'semi2', 'JKR-502-N', null],
  ['seminuevo', 'Hyundai', 'Creta', 'Limited', 2022, 'Azul', 31800, 'Automática', 379900, 'vendido', 'semi2', 'JHY-733-M', 'Vendido; falta entregar factura.'],
  ['seminuevo', 'Chevrolet', 'Aveo', 'LT', 2022, 'Plata', 48200, 'Automática', 219900, 'disponible', 'semi2', 'JCA-908-J', null],
  ['seminuevo', 'Nissan', 'Versa', 'Advance', 2021, 'Rojo', 42300, 'Automática', 249900, 'disponible', 'semi2', 'JNV-776-G', null],
  ['seminuevo', 'Volkswagen', 'Tiguan', 'Comfortline', 2019, 'Blanco', 84100, 'Automática', 399900, 'disponible', 'patio', 'JVT-190-E', 'Pendiente de lavado y fotos.'],
  ['seminuevo', 'Mazda', 'CX-5', 'i Grand Touring', 2020, 'Gris', 56700, 'Automática', 429900, 'taller', 'hojalateria', 'JMC-883-F', 'Reparación de defensa y pintura de salpicadera.'],
  ['seminuevo', 'Toyota', 'RAV4', 'XLE', 2019, 'Azul', 79800, 'Automática', 409000, 'taller', 'suspension', 'JTR-660-P', 'Revisión de suspensión.'],
  ['seminuevo', 'Toyota', 'Hilux', 'Doble cabina', 2021, 'Blanco', 66000, 'Manual', 469900, 'disponible', 'toyota1', 'JTH-415-R', 'Tomada a cuenta de una {RAV4} nueva.'],
  ['seminuevo', 'Honda', 'Civic', 'Turbo', 2021, 'Gris', 40100, 'CVT', 399900, 'disponible', 'honda', 'JHV-228-S', null],
];

/** Seminuevos de ejemplo que siguen en preparación: días desde que llegaron */
const LLEGARON_HACE: Record<string, number> = { Tiguan: 7, 'CX-5': 8, RAV4: 6, Civic: 3 };

const PREFIJO_VIN: Record<string, string> = {
  Toyota: 'JTM', Honda: '3HG', Hyundai: 'KMH', Kia: '3KP', Nissan: '3N1', Volkswagen: '3VW', Mazda: '3MZ', Ford: '3FT', Chevrolet: '3G1',
  BYD: 'LGX', Chirey: 'LVV', GAC: 'LMG', 'Omoda Jaecoo': 'LVU',
};

/** Un VIN inventado pero bien formado: dos autos del mismo modelo comparten los primeros 8 caracteres, como en la vida real. */
function vinDeEjemplo(brand: string, model: string, year: number, i: number): string {
  let h = 7;
  for (const x of `${brand} ${model}`) h = (h * 31 + x.charCodeAt(0)) % 33_554_393;
  const serie = Array.from({ length: 5 }, (_, k) => 'ABCDEFGHJKLMNPRSTVWXYZ0123456789'[(h >> (k * 5)) & 31]).join('');
  const base = `${PREFIJO_VIN[brand] ?? '3VW'}${serie}0${letraDeAno(year)}M${String(200_117 + i * 1_373).slice(-6)}`;
  return `${base.slice(0, 8)}${digitoVin(base)}${base.slice(9)}`;
}

const q = (v: unknown) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Sentencias SQL que borran todo y cargan los datos de ejemplo. */
export async function sentenciasDemo({ ahora, password, hash, cliente = {} }: OpcionesDemo): Promise<string[]> {
  const poner = ponerNombres(cliente);
  const AGENCIAS = lugaresDemo(cliente);
  const AG = porClave(AGENCIAS) as Record<ClaveAgencia, Lugar>;
  const hace = (horas: number) => new Date(ahora - horas * 3_600_000).toISOString();
  let n = 0;
  const id = (pref: string) => `${pref}${(++n).toString(36).padStart(6, '0')}`;

  const sql: string[] = [];
  for (const t of [
    'login_tries', 'access_log', 'month_closes', 'commissions', 'plate_photos', 'car_requests', 'damage_photos', 'damages', 'lead_notes', 'leads', 'searches', 'gate_checks', 'prep_steps', 'settings', 'push_subs', 'notices', 'guards', 'appraisal_photos', 'appraisals', 'quotes', 'appointments', 'deliveries', 'expenses', 'work_orders', 'car_papers',
    'count_items', 'counts', 'photos', 'reports', 'car_events', 'movements', 'promos', 'cars', 'sessions', 'user_events', 'user_agencies', 'agency_events', 'users', 'agencies',
  ]) sql.push(`DELETE FROM ${t};`);

  for (const a of AGENCIAS) {
    sql.push(
      `INSERT INTO agencies (id, name, kind, brand, address, phone, notes, lat, lng, maps_url, active, created_at) VALUES (${[
        a.id, a.name, a.kind, a.brand, a.address, null, a.notes, a.lat, a.lng, null, 1, hace(24 * 400),
      ].map(q).join(', ')});`,
    );
  }
  // Un asesor inventado por cada agencia de más; la gerente general también las tiene a su cargo
  const extras = (cliente.agencias ?? []).map((x) => ({
    clave: `v${x.clave}`, id: `us${x.clave}`, name: x.asesor, email: `${x.clave}@demo.mx`, role: 'vendedor', puesto: '', perms: VENDEDOR, ag: x.clave as ClaveAgencia, mas: [], area: null, status: 'activo',
  }));
  const NOMBRE_ROL: Record<string, string> = {
    director: 'Dirección', gerente_general: 'Gerente general', gerente: 'Gerente de agencia', gerente_nuevos: 'Gerente de nuevos',
    gerente_seminuevos: 'Gerente de seminuevos', valuador: 'Valuador', vendedor: 'Asesor de ventas', patio: 'Patio y traslados', preparador: 'Lavado y preparación', taller: 'Taller', caseta: 'Caseta y vigilancia',
  };
  for (const u of [...PERSONAS, ...extras]) {
    const aprobado = u.status === 'activo' && u.clave !== 'admin';
    // Al gerente general y a los de agencia los aprobó Dirección; a los de seminuevos, su gerente de seminuevos;
    // al gerente de nuevos y a la gente de la primera agencia, su gerente de agencia; al resto, la gerente general.
    const aprobo =
      u.role === 'gerente' || u.role === 'gerente_general' ? US.admin
      : u.clave === 'ivan' || u.clave === 'oscar' || u.clave === 'sofia' ? US.ale
      : u.clave === 'paola' ? US.monica
      : u.clave === 'hector' || u.clave === 'luis' || u.clave === 'juan' || u.clave === 'daniel' || u.clave === 'tomas' ? US.ricardo
      : US.fer;
    const linea = u.area && !u.role.startsWith('gerente') ? ` de ${u.area === 'nuevo' ? 'nuevos' : 'seminuevos'}` : '';
    sql.push(
      `INSERT INTO users (id, name, email, phone, password_hash, status, permissions, agency_id, role, area, created_at, approved_by, approved_at) VALUES (${[
        u.id, u.name, u.email, null, await hash(password), u.status, JSON.stringify(u.perms), AG[u.ag].id, u.role, u.area,
        hace(u.clave === 'brenda' ? 5 : 24 * 395), aprobado ? aprobo.id : null, aprobado ? hace(24 * 394) : null,
      ].map(q).join(', ')});`,
    );
    for (const a of [u.ag, ...u.mas, ...(u.clave === 'fer' ? extras.map((x) => x.ag) : [])]) sql.push(`INSERT INTO user_agencies (user_id, agency_id) VALUES (${q(u.id)}, ${q(AG[a].id)});`);
    if (aprobado) {
      sql.push(
        `INSERT INTO user_events (id, user_id, actor_id, message, created_at) VALUES (${[id('u'), u.id, aprobo.id, `Aprobó la cuenta como ${NOMBRE_ROL[u.role]}${linea}.`, hace(24 * 394)].map(q).join(', ')});`,
      );
    }
  }
  sql.push(
    `INSERT INTO user_events (id, user_id, actor_id, message, created_at) VALUES (${[id('u'), US.ricardo.id, US.admin.id, poner('Lo agregó a {toyota2}.'), hace(24 * 60)].map(q).join(', ')});`,
    `INSERT INTO user_events (id, user_id, actor_id, message, created_at) VALUES (${[id('u'), US.karla.id, US.fer.id, 'Cambió el puesto: Asesor de ventas → Valuador.', hace(24 * 40)].map(q).join(', ')});`,
  );

  const nuevos = CARROS.filter((f) => f[0] === 'nuevo').length;
  const deMas = (cliente.agencias ?? []).flatMap((x) =>
    x.autos.map((c, i): FilaCarro => ['nuevo', x.brand, c.model, c.version, 2027, c.color, 6 + i * 3, c.transmission, c.price, 'disponible', x.clave as ClaveAgencia, null, null]));
  const coches = [...CARROS, ...deMas].map((f, i) => {
    const [condition, , , , year, color, mileage, , , status, ag, plates, nota] = f;
    const [, marcaEjemplo, base, versionEjemplo, , , , transEjemplo, precioEjemplo] = f;
    // Los nuevos de ejemplo se cambian por los que vende el cliente
    const suyo = condition === 'nuevo' && i < nuevos ? cliente.autos?.[base] : undefined;
    const { brand, model, version, transmission, price } = suyo ?? { brand: marcaEjemplo, model: base, version: versionEjemplo, transmission: transEjemplo, price: precioEjemplo };
    const notes = nota && poner(nota);
    const stock = `${condition === 'nuevo' ? 'N' : 'S'}-${String(3100 + i * 17).padStart(5, '0')}`;
    const vin = vinDeEjemplo(brand, model, year, i);
    const texto = normalizar([brand, model, version, year, color, plates, vin, stock, transmission, condition, notes].filter(Boolean).join(' '));
    return {
      id: id('c'), base: i < CARROS.length ? base : null, factor: price / precioEjemplo, texto: suyo?.texto, condition, brand, model, version, year, color, mileage, transmission, price, status, ag, plates, notes, stock, vin,
      agency_id: AG[ag].id as string, transit_id: null as string | null,
      search_text: `${texto} ${texto.replace(/[-.]/g, '')}`,
      // Los que están en preparación llegaron hace poco
      created_at: hace(24 * (condition === 'nuevo' ? 24 - (i % 15) : (LLEGARON_HACE[model] ?? 160 - (i - nuevos) * 7))),
      updated_at: '',
    };
  });
  const porModelo = (modelo: string, cond?: string) => {
    const c = coches.find((x) => x.base === modelo && (!cond || x.condition === cond));
    if (!c) throw new Error(`No hay ${modelo} ${cond ?? ''} en los datos de ejemplo`);
    return c;
  };
  /** Precio de ejemplo (oferta, cotización) en proporción al auto que tomó su lugar */
  const escalar = (precio: number, c: { factor: number }) => (c.factor === 1 ? precio : Math.round((precio * c.factor) / 1000) * 1000 - 100);

  type Ev = { car: string; user: string; type: string; message: string; at: string };
  const eventos: Ev[] = [];
  const ev = (car: (typeof coches)[number], u: ClaveUsuario, type: string, message: string, horas: number) =>
    eventos.push({ car: car.id, user: US[u].id, type, message, at: hace(horas) });

  type Mov = { id: string; car: string; from: string; to: string; driver: string | null; driver_name: string | null; status: string; notes: string | null; by: string; at: string; closed_by: string | null; closed_at: string | null; close_notes: string | null; transfer: number };
  const movs: Mov[] = [];

  function trasladoPasado(c: (typeof coches)[number], de: ClaveAgencia, a: ClaveAgencia, chofer: ClaveUsuario, registra: ClaveUsuario, recibe: ClaveUsuario, horas: number, duracion: number, traspaso = false, notaSinNombres: string | null = null) {
    const nota = notaSinNombres && poner(notaSinNombres);
    movs.push({ id: id('m'), car: c.id, from: AG[de].id, to: AG[a].id, driver: US[chofer].id, driver_name: null, status: 'entregado', notes: nota, by: US[registra].id, at: hace(horas), closed_by: US[recibe].id, closed_at: hace(horas - duracion), close_notes: null, transfer: traspaso ? 1 : 0 });
    ev(c, registra, 'salida', `Registró la salida de ${AG[de].name} hacia ${AG[a].name}${traspaso ? ' como traspaso (al llegar será de esa agencia)' : ''}. Lo lleva ${US[chofer].name}.${nota ? ` Nota: ${nota}` : ''}`, horas);
    ev(c, recibe, 'llegada', `Confirmó que llegó a ${AG[a].name}. Lo trajo ${US[chofer].name}.`, horas - duracion);
    if (traspaso) ev(c, recibe, 'traspaso', `Traspaso: ahora es de ${AG[a].name} (antes de ${AG[de].name}).`, horas - duracion - 0.01);
  }
  function trasladoCancelado(c: (typeof coches)[number], de: ClaveAgencia, a: ClaveAgencia, chofer: ClaveUsuario, registra: ClaveUsuario, horas: number) {
    movs.push({ id: id('m'), car: c.id, from: AG[de].id, to: AG[a].id, driver: US[chofer].id, driver_name: null, status: 'cancelado', notes: 'Para prueba de manejo', by: US[registra].id, at: hace(horas), closed_by: US[registra].id, closed_at: hace(horas - 0.3), close_notes: 'El cliente ya no vino', transfer: 0 });
    ev(c, registra, 'salida', `Registró la salida de ${AG[de].name} hacia ${AG[a].name}. Lo lleva ${US[chofer].name}. Nota: Para prueba de manejo`, horas);
    ev(c, registra, 'cancelado', `Canceló el traslado a ${AG[a].name}. El carro sigue en ${AG[de].name}.`, horas - 0.3);
  }
  function enCamino(c: (typeof coches)[number], a: ClaveAgencia, registra: ClaveUsuario, chofer: ClaveUsuario | null, nombreLibre: string | null, horas: number, notaSinNombres: string | null, traspaso = false) {
    const nota = notaSinNombres && poner(notaSinNombres);
    const m: Mov = { id: id('m'), car: c.id, from: c.agency_id, to: AG[a].id, driver: chofer ? US[chofer].id : null, driver_name: nombreLibre, status: 'transito', notes: nota, by: US[registra].id, at: hace(horas), closed_by: null, closed_at: null, close_notes: null, transfer: traspaso ? 1 : 0 };
    movs.push(m);
    c.transit_id = m.id;
    ev(c, registra, 'salida', `Registró la salida de ${AG[c.ag].name} hacia ${AG[a].name}${traspaso ? ' como traspaso (al llegar será de esa agencia)' : ''}. Lo lleva ${chofer ? US[chofer].name : nombreLibre}.${nota ? ` Nota: ${nota}` : ''}`, horas);
  }

  // Historial de traslados ya cerrados
  const corollaSemi = porModelo('Corolla', 'seminuevo');
  const kicks = porModelo('Kicks');
  const mazda3 = porModelo('3');
  const tiguan = porModelo('Tiguan');
  const cretaSemi = porModelo('Creta', 'seminuevo');
  const raize = porModelo('Raize');
  const rio = porModelo('Rio');
  const aveo = porModelo('Aveo');
  // Tomas a cuenta: el seminuevo nace en la agencia de nuevos y pasa a la red de seminuevos
  trasladoPasado(kicks, 'toyota2', 'semi1', 'karla', 'karla', 'ivan', 24 * 30, 1.2, true, 'Toma a cuenta: pasa a seminuevos.');
  trasladoPasado(cretaSemi, 'kia', 'semi2', 'juan', 'fer', 'oscar', 24 * 21, 1.5, true, 'Toma a cuenta: pasa a seminuevos.');
  // Reacondicionamiento: del lote al patio y de regreso
  trasladoPasado(mazda3, 'semi2', 'patio', 'juan', 'ale', 'ale', 24 * 16, 1.1);
  trasladoPasado(mazda3, 'patio', 'semi1', 'juan', 'ale', 'ivan', 24 * 9, 1.4, true);
  trasladoPasado(tiguan, 'semi2', 'patio', 'juan', 'ale', 'ale', 24 * 6, 1.6, true);
  // Un seminuevo que fue a enseñarse a una agencia de nuevos y regresó (sin traspaso)
  trasladoPasado(corollaSemi, 'semi1', 'toyota1', 'luis', 'ivan', 'ricardo', 24 * 4, 0.9, false, 'Lo quiere ver un cliente de {toyota1}.');
  trasladoPasado(corollaSemi, 'toyota1', 'semi1', 'luis', 'luis', 'ivan', 24 * 2, 0.8);
  // Un nuevo que fue de exhibición a otra Toyota y regresó
  trasladoPasado(raize, 'toyota2', 'toyota1', 'juan', 'karla', 'hector', 24 * 12, 1, false, 'Exhibición del fin de semana.');
  trasladoPasado(raize, 'toyota1', 'toyota2', 'juan', 'hector', 'karla', 24 * 9, 1.1);
  trasladoCancelado(porModelo('Sportage'), 'kia', 'honda', 'diana', 'diana', 30);
  // A los talleres: quien lo deja confirma la entrega
  trasladoPasado(porModelo('CX-5'), 'semi2', 'hojalateria', 'juan', 'juan', 'juan', 22, 1.1);
  trasladoPasado(porModelo('RAV4', 'seminuevo'), 'semi1', 'suspension', 'ivan', 'ivan', 'ivan', 24 * 3, 1.3);

  // Cambios de estado y precio
  const diaMx = (dias: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date(ahora + dias * 86_400_000));
  const corta = (d: string) => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`));
  const apartados: [string, string | undefined, ClaveUsuario, string, number, number, string | null][] = [
    // [modelo, condición, quién lo apartó, cliente, vence en días, hace horas, nota]
    ['Civic', 'nuevo', 'monica', 'Fam. Hernández', 3, 26, 'Dejó enganche; entrega el sábado.'],
    ['Hilux', 'nuevo', 'luis', 'Transportes del Valle (flotilla)', -1, 24 * 4, 'Faltan 2 unidades iguales.'],
    ['Sonet', 'nuevo', 'diana', 'Ana Gutiérrez', 5, 30, null],
    ['Jetta', 'seminuevo', 'luis', 'Luis Ortega', 0, 9, 'Un asesor de nuevos también aparta seminuevos.'],
  ];
  const ventas: { car: (typeof coches)[number]; por: ClaveUsuario; cliente: string; vence: string }[] = [];
  for (const [modelo, cond, por, cliente, vence, horas, nota] of apartados) {
    const car = porModelo(modelo, cond);
    const hasta = diaMx(vence);
    ev(car, por, 'venta', `Lo apartó para ${cliente} hasta el ${corta(hasta)}.${nota ? ` Nota: ${nota}` : ''}`, horas);
    ventas.push({ car, por, cliente, vence: hasta });
  }
  ev(cretaSemi, 'oscar', 'venta', 'Lo apartó para Mariana Soto hasta el ' + corta(diaMx(-2)) + '.', 24 * 5);
  ev(cretaSemi, 'ale', 'venta', 'Lo marcó como vendido a Mariana Soto; lo vendió Óscar Medina. Nota: Falta entregar factura.', 24 * 3);
  ev(porModelo('CX-5'), 'juan', 'estado', 'Cambió el estado: Disponible → En taller.', 22);
  ev(porModelo('RAV4', 'seminuevo'), 'ivan', 'estado', 'Cambió el estado: Disponible → En taller.', 24 * 3);
  ev(mazda3, 'ale', 'precio', 'Cambió el precio: $339,900 → $329,900.', 24 * 5);

  // Traslados en curso
  enCamino(porModelo('Sienna'), 'toyota1', 'karla', 'juan', null, 1.3, 'Un cliente la quiere ver hoy en {toyota1}.');
  enCamino(porModelo('Versa'), 'semi1', 'ale', 'oscar', null, 4.5, null, true);
  enCamino(porModelo('Avanza'), 'toyota2', 'ricardo', null, 'Grúa de traslados', 31, 'Va en grúa con otras unidades.', true);

  // Alta de cada carro (en la agencia de origen de su primer traslado). Los dan de alta valuadores y gerentes.
  for (const c of coches) {
    const primero = movs.filter((m) => m.car === c.id).sort((a, b) => a.at.localeCompare(b.at))[0];
    const origen = (Object.keys(AG) as ClaveAgencia[]).find((k) => AG[k].id === (primero?.from ?? c.agency_id))!;
    const quien: ClaveUsuario =
      origen === 'semi1' || origen === 'semi2' ? 'ivan'
      : origen === 'toyota2' ? 'karla'
      : origen === 'toyota1' ? (c.condition === 'nuevo' ? 'hector' : 'ricardo')
      : origen === 'honda' ? 'monica'
      : 'fer';
    if (AG[origen].kind !== 'agencia') throw new Error(`El carro ${c.model} se daría de alta en ${AG[origen].name}`);
    ev(c, quien, 'creado', `Dio de alta el carro (${c.condition}) en ${AG[origen].name}.`, (ahora - Date.parse(c.created_at)) / 3_600_000);
  }

  // Avisos de ubicación abiertos
  const avisos: { car: (typeof coches)[number]; por: ClaveUsuario; ag: ClaveAgencia | null; notas: string; horas: number }[] = [
    { car: rio, por: 'juan', ag: 'toyota1', notas: 'Está en el patio de {toyota1}, junto a la entrada de servicio.', horas: 3 },
    { car: aveo, por: 'oscar', ag: null, notas: 'Fui por él para una prueba de manejo y no estaba en el lote.', horas: 2 },
  ];
  for (const a of avisos) {
    a.notas = poner(a.notas);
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
    ['Nissan', 'March', 'Sense', 2019, 'Azul', 'semi2', 'ivan', 'ale', 'Se capturó dos veces (duplicado del S-03500).', 24 * 15, 24 * 15 - 2],
    ['Chevrolet', 'Spark', 'LT', 2018, 'Gris', 'toyota2', 'karla', 'fer', 'Se regresó al cliente: no se cerró la toma a cuenta.', 24 * 8, 24 * 6],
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
  // Ofertas y descripciones que ve quien escanea el QR (de ejemplo)
  const enDias = (d: number) => new Date(ahora + d * 86_400_000).toISOString().slice(0, 10);
  const fichas: [string, string | undefined, number | null, string | null, number | null, string | null][] = [
    // [modelo, condición, precio de oferta, promoción, días de vigencia, descripción]
    ['Corolla Cross', 'nuevo', 569900, 'Bono de $20,000', 24, 'SUV híbrida: rinde más en la ciudad y no se conecta a la corriente.'],
    ['Sportage', 'nuevo', null, 'Tasa preferencial en financiamiento', 24, 'SUV con pantalla panorámica, cámara 360° y asistentes de manejo.'],
    ['HR-V', 'nuevo', 509900, 'Bono de $20,000', 24, 'SUV compacta, espaciosa y bien equipada.'],
    ['CR-V', 'nuevo', null, 'Primer servicio sin costo', 30, 'SUV híbrida con gran espacio de carga.'],
    ['Corolla', 'seminuevo', 369900, 'Precio especial', null, 'Un solo dueño, servicios al corriente.'],
    ['3', 'seminuevo', null, null, null, 'Muy buen estado, llantas nuevas.'],
    ['Versa', 'seminuevo', 239900, 'Rebajado', 10, null],
  ];
  for (const [modelo, cond, oferta, promo, dias, desc] of fichas) {
    const c = porModelo(modelo, cond);
    sql.push(
      `UPDATE cars SET sale_price = ${q(oferta && escalar(oferta, c))}, promo_text = ${q(promo)}, promo_until = ${q(dias === null ? null : enDias(dias))}, public_description = ${q(c.texto ?? desc)} WHERE id = ${q(c.id)};`,
    );
  }
  // La Tiguan (en preparación) no se muestra todavía y aún no tiene precio
  sql.push(`UPDATE cars SET published = 0, price = NULL WHERE id IN (${q(tiguan.id)});`);
  for (const a of avisos) {
    sql.push(
      `INSERT INTO reports (id, car_id, agency_id, notes, status, created_by, created_at) VALUES (${[id('r'), a.car.id, a.ag ? AG[a.ag].id : null, a.notas, 'abierto', US[a.por].id, hace(a.horas)].map(q).join(', ')});`,
    );
  }

  for (const v of ventas) {
    sql.push(`UPDATE cars SET reserved_by = ${q(US[v.por].id)}, reserved_for = ${q(v.cliente)}, reserved_until = ${q(v.vence)} WHERE id = ${q(v.car.id)};`);
  }
  sql.push(`UPDATE cars SET sold_by = ${q(US.oscar.id)}, sold_at = ${q(hace(24 * 3))}, reserved_for = 'Mariana Soto' WHERE id = ${q(cretaSemi.id)};`);

  // Historial de los lugares: alta de cada uno y algunos cambios
  const ARTICULO: Record<string, string> = { agencia: 'la agencia', bodega: 'la bodega', taller: 'el taller', otro: 'el lugar' };
  for (const a of AGENCIAS) {
    sql.push(
      `INSERT INTO agency_events (id, agency_id, agency_name, actor_id, message, created_at) VALUES (${[
        id('l'), a.id, a.name, US.admin.id, `Dio de alta ${ARTICULO[a.kind]} ${a.name} y lo puso en el mapa.`, hace(24 * 400),
      ].map(q).join(', ')});`,
    );
  }
  sql.push(
    `INSERT INTO agency_events (id, agency_id, agency_name, actor_id, message, created_at) VALUES (${[
      id('l'), AG.suspension.id, AG.suspension.name, US.fer.id, `Editó ${AG.suspension.name}: notas, movió su ubicación en el mapa.`, hace(24 * 20),
    ].map(q).join(', ')});`,
  );

  // Conteos de patio de ejemplo: la primera agencia hace 2 días (todo cuadró) y el segundo lote de seminuevos hace 9 días (faltó uno).
  // En el primer lote de seminuevos nunca se ha hecho uno: la app se lo recuerda a su gente.
  const conteos: [ClaveAgencia, ClaveUsuario, number, string | null][] = [
    ['toyota1', 'juan', 50, null],
    ['semi2', 'ale', 24 * 9, 'El estacionamiento de atrás estaba cerrado.'],
  ];
  for (const [ag, quien, horas, notas] of conteos) {
    const aqui = coches.filter((c) => c.agency_id === AG[ag].id && !c.transit_id);
    const faltante = ag === 'semi2' ? aqui[aqui.length - 1] : null;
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
  // Papeles, costos, taller, citas, cotizaciones, avalúos, llaves, guardias, avisos y un año de ventas
  sql.push(
    ...sentenciasOperacion({
      ahora, carros: coches, lugar: AG, persona: { ...US, ...porClave(extras) }, id, porModelo, escalar, poner, extras: extras.map((x) => ({ ag: x.ag, asesor: x.clave })),
      chofer: new Map(movs.filter((m) => m.status === 'transito').map((m) => [m.car, { id: m.driver, nombre: m.driver_name }])),
      buscable: (partes) => {
        const t = normalizar(partes.filter(Boolean).join(' '));
        return `${t} ${t.replace(/[-.]/g, '')}`;
      },
    }),
  );
  return sql;
}
