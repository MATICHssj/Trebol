// Datos de ejemplo de la operación diaria (papeles, costos, taller, citas, cotizaciones, avalúos, llaves, guardias, avisos y un año de
// ventas). Los agrega shared/demo.ts al inventario de ejemplo. Personas, clientes, teléfonos y precios son inventados.
import { FIRMA_EJEMPLO } from './demo-firma.ts';
import { FOTO_EJEMPLO } from './demo-foto.ts';
import { calcularCredito, CREDITO_INICIAL, GUARDIAS, papelesDe } from './operacion.ts';

export interface CarroDemo {
  id: string;
  factor: number;
  condition: string;
  brand: string;
  model: string;
  version: string;
  year: number;
  color: string;
  transmission: string;
  price: number;
  status: string;
  ag: string;
  transit_id: string | null;
  agency_id: string;
  created_at: string;
}
interface Contexto {
  ahora: number;
  carros: CarroDemo[];
  /** id de cada lugar y de cada persona por su clave */
  lugar: Record<string, { id: string; name: string }>;
  persona: Record<string, { id: string; name: string }>;
  /** Quién lleva cada carro en camino */
  chofer: Map<string, { id: string | null; nombre: string | null }>;
  id: (prefijo: string) => string;
  porModelo: (modelo: string, condicion?: string) => CarroDemo;
  /** Precio de ejemplo en proporción al auto que tomó su lugar */
  escalar: (precio: number, c: CarroDemo) => number;
  /** Pone en un texto el nombre de lugares y autos: ver ponerNombres */
  poner: (texto: string) => string;
  /** Agencias que sumó el cliente, con quién vende en cada una */
  extras: { ag: string; asesor: string }[];
  buscable: (partes: (string | number | null)[]) => string;
}

const q = (v: unknown) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const insertar = (tabla: string, fila: Record<string, unknown>) => `INSERT INTO ${tabla} (${Object.keys(fila).join(', ')}) VALUES (${Object.values(fila).map(q).join(', ')});`;
const cien = (n: number) => Math.round(n / 100) * 100;

export function sentenciasOperacion({ ahora, carros, lugar, persona, chofer, id, porModelo, escalar, poner: nombrar, extras, buscable }: Contexto): string[] {
  const sql: string[] = [];
  const poner = (tabla: string, fila: Record<string, unknown>) => sql.push(insertar(tabla, fila));
  const hace = (horas: number) => new Date(ahora - horas * 3_600_000).toISOString();
  // Azar siempre igual, para que la demostración no cambie de un día a otro
  let semilla = 20260;
  const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
  const entre = (a: number, b: number) => a + Math.floor(azar() * (b - a + 1));

  const fDia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' });
  const hoy = fDia.format(new Date(ahora));
  const sumar = (dia: string, n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const dia = (n: number) => sumar(hoy, n);
  /** Momento de un día a cierta hora de México */
  const a = (d: string, hora: string) => new Date(`${d}T${hora}:00-06:00`).toISOString();
  const corta = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
  const u = (clave: string) => persona[clave].id;
  const evento = (car: string, quien: string | null, type: string, message: string, at: string) => poner('car_events', { id: id('e'), car_id: car, user_id: quien && u(quien), type, message, created_at: at });
  const nombre = (c: { brand: string; model: string; year: number }) => `${c.brand} ${c.model} ${c.year}`;
  const cambiar = (c: string, x: Record<string, unknown>) => sql.push(`UPDATE cars SET ${Object.entries(x).map(([k, v]) => `${k} = ${q(v)}`).join(', ')} WHERE id = ${q(c)};`);
  const EDITA: Record<string, string> = { toyota1: 'ricardo', toyota2: 'karla', honda: 'monica', kia: 'fer', semi1: 'ivan', semi2: 'ale', patio: 'ale', hojalateria: 'ale', suspension: 'ivan', ...Object.fromEntries(extras.map((x) => [x.ag, 'fer'])) };

  // ------------------------------------------------------------------ Costos, papeles, lugar y llaves del inventario
  const especiales: Record<string, Record<string, [string, number | null, string | null]>> = {
    // modelo: { papel: [estado, vence en días, nota] }
    Kicks: { verificacion: ['si', 12, null] },
    Ranger: { tenencia: ['si', -5, null], llave2: ['falta', null, 'El dueño anterior la busca.'] },
    Rio: { verificacion: ['si', 26, null] },
    Tiguan: { factura: ['tramite', null, 'La entrega el banco esta semana.'], circulacion: ['si', 410, null] },
    Aveo: { llave2: ['falta', null, null] },
    Hilux: { circulacion: ['tramite', null, 'Cambio de propietario.'] },
  };
  const cajones = new Map<string, number>();
  for (const c of carros) {
    const nuevo = c.condition === 'nuevo';
    // Nada de este auto es de antes de que llegara
    const desdeQueLlego = (dias: number) => Math.min(dias, Math.floor((ahora - Date.parse(c.created_at)) / 86_400_000));
    const costo = cien(c.price * (nuevo ? 0.91 + azar() * 0.03 : 0.8 + azar() * 0.06));
    cambiar(c.id, { cost: costo });
    for (const p of papelesDe(c.condition)) {
      const e = !nuevo ? especiales[c.model]?.[p.clave] : undefined;
      const vence = e ? e[1] : p.vence ? entre(70, 330) : null;
      poner('car_papers', { car_id: c.id, kind: p.clave, status: e?.[0] ?? 'si', expires_on: vence === null ? null : dia(vence), note: e?.[2] ?? null, updated_by: u(EDITA[c.ag]), updated_at: hace(24 * desdeQueLlego(entre(3, 20))) });
    }
    if (!nuevo) {
      const gastos: [string, string, number][] = [
        ['limpieza', 'Lavado y detallado', entre(9, 18) * 100],
        ['tramites', 'Cambio de propietario', entre(18, 32) * 100],
        ...(azar() > 0.45 ? ([['llantas', 'Dos llantas y balatas', entre(42, 78) * 100]] as [string, string, number][]) : []),
      ];
      for (const [kind, description, amount] of gastos) {
        const d = desdeQueLlego(entre(4, 25));
        poner('expenses', { id: id('g'), car_id: c.id, kind, description, amount, spent_on: dia(-d), order_id: null, created_by: u(c.ag === 'toyota1' ? 'ricardo' : c.ag === 'honda' ? 'monica' : 'ale'), created_at: hace(24 * d) });
      }
    }
    const lleva = chofer.get(c.id);
    if (c.transit_id) {
      cambiar(c.id, { key_holder_id: lleva?.id ?? null, key_place: lleva?.nombre ?? null, key_at: hace(2) });
    } else {
      const n = (cajones.get(c.ag) ?? 0) + 1;
      cajones.set(c.ag, n);
      const taller = c.ag === 'hojalateria' || c.ag === 'suspension';
      cambiar(c.id, {
        spot: taller ? null : nuevo && n <= 2 ? `Piso de ventas ${n}` : `Fila ${String.fromCharCode(65 + Math.floor(n / 5))}, cajón ${(n % 5) + 1}`,
        key_place: taller ? 'Recepción del taller' : `Tablero de llaves, gancho ${n}`,
        key_at: hace(24 * desdeQueLlego(entre(1, 9))),
      });
    }
  }
  // Llaves que alguien trae consigo
  const conLlave: [string, string | undefined, string, number][] = [
    ['CR-V', 'seminuevo', 'oscar', 3],
    ['3', undefined, 'sofia', 1.5],
    ['Corolla Cross', undefined, 'luis', 0.8],
    ['Tacoma', undefined, 'daniel', 27],
  ];
  for (const [modelo, cond, quien, horas] of conLlave) {
    const c = porModelo(modelo, cond);
    cambiar(c.id, { key_holder_id: u(quien), key_place: null, key_at: hace(horas) });
    evento(c.id, quien, 'llaves', 'Tomó las llaves.', hace(horas));
  }

  // ------------------------------------------------------------------ Órdenes de taller
  const orden = (c: CarroDemo, taller: string | null, externo: string | null, tareas: string[], quien: string, abrio: number, promete: number, estimado: number, fin?: { hace: number; costo: number; por: string }) => {
    const oid = id('o');
    // Lo que lleva «*» ya se hizo
    const cosas = tareas.map((x) => ({ n: x.replace('*', ''), ...(fin || x.startsWith('*') ? { by: 'Ramón Cota', at: hace(fin?.hace ?? 4) } : {}) }));
    const work = cosas.length === 1 ? `${cosas[0].n}.` : `${cosas.map((x) => x.n).join('; ')}.`;
    const donde = taller ? lugar[taller].name : externo!;
    poner('work_orders', {
      id: oid, car_id: c.id, agency_id: taller ? lugar[taller].id : null, shop_name: externo, work, tasks: JSON.stringify(cosas), estimate: estimado, final_cost: fin?.costo ?? null, promised_on: dia(promete),
      status: fin ? 'terminada' : 'abierta', created_by: u(quien), created_at: hace(abrio), closed_by: fin ? u(fin.por) : null, closed_at: fin ? hace(fin.hace) : null, close_notes: null,
    });
    evento(c.id, quien, 'taller', `Abrió una orden en ${donde}: ${work} Prometido para el ${corta(dia(promete))}.`, hace(abrio));
    if (fin) {
      evento(c.id, fin.por, 'taller', 'El taller terminó el trabajo.', hace(fin.hace));
      poner('expenses', { id: id('g'), car_id: c.id, kind: 'taller', description: `${work.replace(/\.$/, '')} (${donde})`, amount: fin.costo, spent_on: dia(-Math.round(fin.hace / 24)), order_id: oid, created_by: u(fin.por), created_at: hace(fin.hace) });
    }
  };
  orden(porModelo('CX-5'), 'hojalateria', null, ['*Reparar la defensa', 'Pintar la salpicadera', 'Pulir y lavar'], 'ale', 20, 3, 14500);
  orden(porModelo('RAV4', 'seminuevo'), 'suspension', null, ['*Cambiar amortiguadores delanteros', 'Alinear y balancear', 'Probarlo en la calle'], 'ivan', 24 * 3, -1, 9800);
  orden(porModelo('Tiguan'), null, 'Detallado a domicilio', ['Pulido', 'Lavado de interiores', 'Fotos'], 'ale', 24 * 2, 1, 3200);
  orden(porModelo('3'), 'hojalateria', null, ['Pintar una puerta', 'Pulir'], 'ale', 24 * 15, -10, 6500, { hace: 24 * 10, costo: 6900, por: 'ale' });
  orden(porModelo('Kicks'), null, 'Servicio de la agencia', ['Servicio mayor', 'Cambiar balatas'], 'karla', 24 * 34, -31, 7200, { hace: 24 * 31, costo: 7200, por: 'karla' });
  orden(porModelo('Ranger'), 'suspension', null, ['Revisar el ruido de la dirección', 'Cambiar rótulas'], 'ale', 3, 4, 5400);

  // ------------------------------------------------------------------ Citas y pruebas de manejo
  let tel = 100;
  const telefono = () => `55 0000 0${++tel}`;
  const cita = (
    kind: 'visita' | 'prueba', c: CarroDemo | null, ag: string, asesor: string, cliente: string, inicia: string, notes: string | null,
    x: { status?: string; sale?: string; regresa?: string; result?: string } = {},
  ) =>
    poner('appointments', {
      id: id('t'), kind, car_id: c?.id ?? null, agency_id: lugar[ag].id, client_name: cliente, client_phone: telefono(), seller_id: u(asesor), starts_at: inicia, notes,
      status: x.status ?? 'agendada', license_ok: x.sale ? 1 : 0, out_at: x.sale ?? null, back_at: x.regresa ?? null, result: x.result ?? null, created_by: u(asesor), created_at: hace(40), updated_at: hace(1),
    });
  // Afuera en este momento: una recién salida y otra que ya se tardó
  const enPrueba: [string, string, string, string, number][] = [
    ['RAV4', 'toyota1', 'luis', 'Roberto Salas', 25],
    ['HR-V', 'honda', 'paola', 'Claudia Rentería', 85],
  ];
  for (const [modelo, ag, asesor, cliente, min] of enPrueba) {
    const c = porModelo(modelo, 'nuevo');
    cita('prueba', c, ag, asesor, cliente, hace(min / 60), null, { status: 'en_prueba', sale: hace(min / 60) });
    cambiar(c.id, { key_holder_id: u(asesor), key_place: null, key_at: hace(min / 60) });
    evento(c.id, asesor, 'cita', `Salió a prueba de manejo con ${persona[asesor].name}. Revisó la licencia del cliente.`, hace(min / 60));
  }
  // La siguiente, dentro de poco: su asesor recibe el recordatorio
  const cuarto = 15 * 60_000;
  const pronto = new Date(Math.ceil((ahora + 30 * 60_000) / cuarto) * cuarto).toISOString();
  cita('prueba', porModelo('Corolla Cross'), 'toyota1', 'luis', 'Patricia Lozano', pronto, 'Le interesa a crédito, trae su Sentra a cuenta.');
  cita('visita', porModelo('Jetta'), 'semi1', 'sofia', 'Rodrigo Peña', a(dia(0), '18:00'), 'También quiere ver el Mazda.');
  cita('visita', porModelo('Sportage'), 'kia', 'diana', 'Jorge Cárdenas', a(dia(1), '11:30'), null);
  cita('visita', porModelo('Corolla', 'seminuevo'), 'semi1', 'sofia', 'Teresa Molina', a(dia(1), '12:00'), 'Quiere ver facturas y servicios.');
  cita('prueba', porModelo('CR-V', 'nuevo'), 'honda', 'paola', 'Familia Aceves', a(dia(1), '17:00'), null);
  cita('visita', null, 'toyota1', 'luis', 'Transportes del Valle (flotilla)', a(dia(2), '10:00'), nombrar('Revisar las 2 {Hilux} que faltan.'));
  cita('prueba', porModelo('Raize'), 'toyota2', 'daniel', 'Ernesto Villa', a(dia(2), '16:30'), null);
  cita('visita', porModelo('Ranger'), 'semi1', 'sofia', 'Constructora Robles', a(dia(3), '13:00'), null);
  // Las que ya pasaron
  const pasadas: [string, string | undefined, string, string, string, number, string, string, string | null][] = [
    ['K4', undefined, 'kia', 'diana', 'Gabriela Nuño', 1, '12:30', 'hecha', 'Le gustó; pidió cotización a 48 meses.'],
    ['Civic', 'seminuevo', 'honda', 'paola', 'Raúl Espinoza', 1, '17:30', 'no_vino', null],
    ['Yaris Sedán', undefined, 'toyota1', 'luis', 'Mariela Cano', 2, '11:00', 'hecha', 'Va a consultarlo con su familia.'],
    ['Corolla', 'nuevo', 'toyota2', 'daniel', 'Óscar Benavides', 3, '13:00', 'hecha', nombrar('Prefiere la {Corolla Cross}.')],
    ['CR-V', 'seminuevo', 'semi2', 'oscar', 'Silvia Ponce', 4, '16:00', 'hecha', null],
    ['Seltos', undefined, 'kia', 'diana', 'Martín Quiroz', 6, '10:30', 'cancelada', null],
  ];
  for (const [modelo, cond, ag, asesor, cliente, dias, hora, status, result] of pasadas) {
    const inicia = a(dia(-dias), hora);
    const fin = new Date(Date.parse(inicia) + 32 * 60_000).toISOString();
    cita('prueba', porModelo(modelo, cond), ag, asesor, cliente, inicia, null, { status, result: result ?? undefined, ...(status === 'hecha' ? { sale: inicia, regresa: fin } : {}) });
  }

  // ------------------------------------------------------------------ Cotizaciones
  const cotizaciones: [string, string | undefined, string, string, number, number, number, number][] = [
    // [modelo, condición, asesor, cliente, precio, enganche %, plazo, hace horas]
    ['Corolla Cross', undefined, 'luis', 'Patricia Lozano', 569900, 25, 48, 5],
    ['K4', undefined, 'diana', 'Gabriela Nuño', 459900, 20, 48, 22],
    ['CR-V', 'nuevo', 'paola', 'Familia Aceves', 759900, 35, 36, 30],
    ['Corolla', 'seminuevo', 'sofia', 'Teresa Molina', 369900, 30, 24, 49],
    ['Aveo', undefined, 'oscar', 'Silvia Ponce', 219900, 100, 0, 90],
    ['Sorento', undefined, 'diana', 'Notaría Paredes', 899900, 40, 24, 24 * 12],
  ];
  for (const [modelo, cond, quien, cliente, lista, pct, plazo, horas] of cotizaciones) {
    const c = porModelo(modelo, cond);
    const precio = escalar(lista, c);
    const { tasa, comision, vigencia } = CREDITO_INICIAL;
    const enganche = cien((precio * pct) / 100);
    const r = calcularCredito({ precio, enganche, plazo, tasa, comision });
    const at = hace(horas);
    poner('quotes', {
      id: id('q'), car_id: c.id, client_name: cliente, client_phone: telefono(), price: precio, down: r.enganche, months: plazo, rate: tasa, fee_pct: comision, monthly: r.mensualidad,
      valid_until: sumar(fDia.format(new Date(at)), vigencia), created_by: u(quien), created_at: at,
    });
    evento(c.id, quien, 'cotizacion', plazo ? `Hizo una cotización a ${plazo} meses.` : 'Hizo una cotización de contado.', at);
  }

  // ------------------------------------------------------------------ Avalúos de autos a cuenta
  const puntos = (x: Record<string, [string, string?]>) =>
    JSON.stringify(Object.fromEntries(['motor', 'transmision', 'frenos', 'llantas', 'carroceria', 'interior', 'electrico', 'papeles'].map((k) => [k, { v: x[k]?.[0] ?? 'bien', ...(x[k]?.[1] ? { n: x[k][1] } : {}) }])));
  const avaluo = (x: Record<string, unknown>) =>
    poner('appraisals', { id: id('v'), client_phone: telefono(), points: '{}', notes: null, repairs: null, offer: null, vin: null, offered_by: null, offered_at: null, closed_by: null, closed_at: null, close_notes: null, car_id: null, updated_at: x.created_at, ...x });
  avaluo({ agency_id: lugar.toyota1.id, client_name: 'Patricia Lozano', brand: 'Nissan', model: 'Sentra', version: 'Advance', year: 2019, color: 'Gris', mileage: 71200, transmission: 'CVT', plates: 'JDE-331-T', status: 'revision', created_by: u('luis'), created_at: hace(4) });
  avaluo({ agency_id: lugar.semi1.id, client_name: 'Teresa Molina', brand: 'Volkswagen', model: 'Vento', version: 'Comfortline', year: 2018, color: 'Blanco', mileage: 93400, transmission: 'Manual', plates: 'JVW-704-A', status: 'revision', created_by: u('sofia'), created_at: hace(26) });
  avaluo({
    agency_id: lugar.toyota2.id, client_name: 'Óscar Benavides', brand: 'Mazda', model: 'CX-30', version: 'i Sport', year: 2021, color: 'Rojo', mileage: 48900, transmission: 'Automática', plates: 'JMZ-118-V', status: 'ofrecido',
    points: puntos({ llantas: ['regular', 'Les queda la mitad'], carroceria: ['regular', 'Raspón en la puerta trasera'] }), notes: 'Servicios en agencia hasta los 40 mil.', repairs: 8500, offer: 318000,
    created_by: u('daniel'), created_at: hace(30), offered_by: u('karla'), offered_at: hace(7), updated_at: hace(7),
  });
  const kicks = porModelo('Kicks');
  avaluo({
    agency_id: lugar.toyota2.id, client_name: 'Lorena Duarte', brand: 'Nissan', model: 'Kicks', version: 'Exclusive', year: 2022, color: 'Blanco', mileage: 38100, transmission: 'CVT', plates: 'JNK-302-C', status: 'aceptado',
    points: puntos({ frenos: ['regular', 'Balatas delanteras'] }), repairs: 7000, offer: 295000, created_by: u('daniel'), created_at: hace(24 * 36), offered_by: u('karla'), offered_at: hace(24 * 36 - 3), closed_by: u('daniel'), closed_at: hace(24 * 35), updated_at: hace(24 * 35), car_id: kicks.id,
  });
  avaluo({
    agency_id: lugar.semi1.id, client_name: 'Humberto Leal', brand: 'Chevrolet', model: 'Trax', version: 'LT', year: 2017, color: 'Negro', mileage: 118600, transmission: 'Automática', plates: 'JCT-560-K', status: 'rechazado',
    points: puntos({ motor: ['mal', 'Fuga de aceite'], transmision: ['regular'], papeles: ['regular', 'Debe una tenencia'] }), repairs: 26000, offer: 121000, created_by: u('sofia'), created_at: hace(24 * 9), offered_by: u('ivan'), offered_at: hace(24 * 9 - 2), closed_by: u('sofia'), closed_at: hace(24 * 8), close_notes: 'Quería 150 mil.', updated_at: hace(24 * 8),
  });

  // ------------------------------------------------------------------ Un año de ventas ya entregadas
  const VENDE: Record<string, string[]> = { toyota1: ['luis', 'luis', 'hector', 'sofia'], toyota2: ['daniel', 'daniel', 'ricardo'], honda: ['paola', 'paola', 'monica'], kia: ['diana'], semi1: ['sofia', 'sofia', 'luis'], semi2: ['oscar'], ...Object.fromEntries(extras.map((x) => [x.ag, [x.asesor]])) };
  const CLIENTES = ['Adriana Solís', 'Benjamín Rosas', 'Carmen Aguirre', 'David Palacios', 'Elena Figueroa', 'Fabián Cortés', 'Graciela Nava', 'Hernán Bravo', 'Irene Zamora', 'Joaquín Tello', 'Leticia Vera', 'Manuel Arriaga', 'Nora Celis', 'Pablo Miranda', 'Rebeca Luna', 'Saúl Ibáñez', 'Tania Orozco', 'Víctor Manzo', 'Ximena Rubio', 'Yolanda Prieto'];
  const PATIOS = ['toyota1', 'toyota2', 'honda', 'kia', 'semi1', 'semi2', ...extras.map((x) => x.ag)];
  const plantillas = carros.filter((c) => PATIOS.includes(c.ag) && c.version);
  const POR_MES = [6, 7, 7, 6, 8, 9, 8, 10, 9, 11, 10, 15]; // del más viejo al actual
  const [anio, mes] = hoy.split('-').map(Number);
  // El mes actual se reparte parejo, para que cada panel tenga algo que enseñar
  const TURNO = ['toyota1', 'semi1', 'kia', 'semi2', 'toyota2', 'honda', ...extras.map((x) => x.ag)];
  let serie = 1200;
  let cliente = 0;
  POR_MES.forEach((cuantas, i) => {
    const inicio = new Date(Date.UTC(anio, mes - 1 - (11 - i), 1));
    const dias = i === 11 ? Math.max(1, Number(hoy.slice(8)) - 1) : new Date(Date.UTC(anio, mes - (11 - i), 0)).getUTCDate();
    // También al empezar el mes hay ventas que enseñar
    const n = i === 11 ? Math.max(TURNO.length + 2, Math.round((cuantas * dias) / 30)) : cuantas;
    for (let k = 0; k < n; k++) {
      // La última del mes: Sofía, de seminuevos, vende un nuevo
      const cruzada = i === 11 && k === n - 1;
      const suyos = plantillas.filter((x) => i === 11 && x.ag === (cruzada ? 'toyota1' : TURNO[k % TURNO.length]));
      const deLinea = suyos.filter((x) => x.condition === (x.ag.startsWith('semi') ? 'seminuevo' : 'nuevo'));
      const opciones = deLinea.length ? deLinea : suyos.length ? suyos : plantillas;
      const c = opciones[entre(0, opciones.length - 1)];
      const nuevo = c.condition === 'nuevo';
      const dVenta = new Date(inicio.getTime() + Math.floor(((k + azar()) / n) * dias) * 86_400_000).toISOString().slice(0, 10);
      const aLas = a(dVenta, `${entre(11, 18)}:${entre(10, 55)}`);
      const venta = i === 11 && Date.parse(aLas) > ahora - 3 * 3_600_000 ? new Date(ahora - (n - k + 3) * 20 * 60_000).toISOString() : aLas;
      const tardo = nuevo ? entre(9, 48) : entre(18, 85);
      const alta = new Date(Date.parse(venta) - tardo * 86_400_000).toISOString();
      const entregaMs = Math.min(Date.parse(venta) + entre(1, 6) * 86_400_000, ahora - 2 * 3_600_000);
      const entrega = new Date(Math.max(entregaMs, Date.parse(venta) + 3_600_000)).toISOString();
      const lista = cien(c.price * (0.94 + azar() * 0.08));
      const vendidoEn = cien(lista * (0.965 + azar() * 0.035));
      const costo = cien(lista * (nuevo ? 0.9 + azar() * 0.035 : 0.79 + azar() * 0.09));
      const quien = cruzada ? 'sofia' : VENDE[c.ag][i === 11 ? Math.floor(k / TURNO.length) % VENDE[c.ag].length : entre(0, VENDE[c.ag].length - 1)];
      const para = CLIENTES[cliente++ % CLIENTES.length];
      const year = c.year - (i < 5 && nuevo ? 1 : 0);
      const stock = `${nuevo ? 'N' : 'S'}-${String((serie += 7)).padStart(5, '0')}`;
      const cid = id('c');
      poner('cars', {
        id: cid, stock_number: stock, brand: c.brand, model: c.model, version: c.version, year, color: c.color, mileage: nuevo ? 10 : entre(24, 92) * 1000 + entre(0, 9) * 100, transmission: c.transmission, price: lista,
        status: 'vendido', condition: c.condition, agency_id: lugar[c.ag].id, home_agency_id: lugar[c.ag].id, search_text: buscable([c.brand, c.model, c.version, year, c.color, stock, c.condition]), created_by: u(EDITA[c.ag]),
        created_at: alta, updated_at: entrega, reserved_for: para, sold_by: u(quien), sold_at: venta, sold_price: vendidoEn, delivered_at: entrega, cost: costo,
      });
      evento(cid, EDITA[c.ag], 'creado', `Dio de alta el carro (${c.condition}) en ${lugar[c.ag].name}.`, alta);
      evento(cid, quien, 'venta', `Lo marcó como vendido a ${para}.`, venta);
      evento(cid, quien, 'entrega', `Entregó el carro a ${para}, con su firma de recibido.`, entrega);
      const listo = { by: persona[quien].name, at: entrega };
      poner('deliveries', { car_id: cid, scheduled_on: fDia.format(new Date(entrega)), items: JSON.stringify({ pago: listo, factura: listo, placas: listo, lavado: listo, llaves: listo }), signature: null, signed_name: para, signed_at: entrega, delivered_at: entrega, delivered_by: u(quien), updated_at: entrega });
      // Cuánto tardó cada etapa de su preparación
      if (!nuevo && i >= 8) {
        let t = Date.parse(alta);
        for (const [stage, horas] of [['recepcion', entre(8, 30)], ['mecanica', entre(26, 80)], ['estetica', entre(30, 110)], ['detallado', entre(8, 28)], ['fotos', entre(6, 40)]] as [string, number][]) {
          const sale = Math.min(t + horas * 3_600_000, Date.parse(venta) - 3_600_000);
          poner('prep_steps', { id: id('p'), car_id: cid, stage, entered_at: new Date(t).toISOString(), entered_by: u('ale'), left_at: new Date(sale).toISOString(), left_by: u('ale'), notes: null });
          t = sale;
        }
        cambiar(cid, { ready_at: new Date(t).toISOString() });
      }
      if (!nuevo) poner('expenses', { id: id('g'), car_id: cid, kind: 'taller', description: 'Puesta a punto', amount: entre(28, 145) * 100, spent_on: fDia.format(new Date(Date.parse(alta) + 5 * 86_400_000)), order_id: null, created_by: u('ale'), created_at: new Date(Date.parse(alta) + 5 * 86_400_000).toISOString() });
    }
  });

  // Vendido y por entregar
  const creta = porModelo('Creta');
  const listo = (quien: string, horas: number) => ({ by: persona[quien].name, at: hace(horas) });
  cambiar(creta.id, { sold_price: 372000 });
  poner('deliveries', { car_id: creta.id, scheduled_on: dia(0), items: JSON.stringify({ pago: listo('oscar', 50), placas: listo('oscar', 27), lavado: listo('oscar', 3) }), signature: null, signed_name: null, signed_at: null, delivered_at: null, delivered_by: null, updated_at: hace(3) });
  evento(creta.id, 'oscar', 'entrega', `Quedó de entregarse el ${corta(dia(0))}.`, hace(49));

  // ------------------------------------------------------------------ Guardias: cuatro semanas atrás, esta y la que sigue
  const TURNA: Record<string, string[]> = { toyota1: ['luis', 'hector', 'juan'], toyota2: ['daniel', 'karla'], honda: ['paola', 'monica'], kia: ['diana', 'hugo'], semi1: ['sofia', 'ivan'], semi2: ['oscar'] };
  const NOTA: Record<string, string> = { juan: 'Cierra el patio y activa la alarma.', hugo: 'Cierra el patio y activa la alarma.' };
  const deSemana = (new Date(`${hoy}T12:00:00Z`).getUTCDay() + 6) % 7;
  const lunes = sumar(hoy, -deSemana);
  const JEFE: Record<string, string> = { toyota1: 'ricardo', toyota2: 'ricardo', honda: 'monica', kia: 'fer', semi1: 'ale', semi2: 'ale' };
  let pedida: { dia: string; id: string } | null = null;
  for (const [ag, gente] of Object.entries(TURNA)) {
    let turno = 0;
    for (let s = -4; s <= 1; s++) {
      for (let d = 0; d < 7; d++) {
        // Con una sola persona no se cubre todo: lunes, miércoles, viernes y sábado
        if (gente.length === 1 && ![0, 2, 4, 5].includes(d)) continue;
        const cuando = sumar(lunes, s * 7 + d);
        const quien = gente[turno++ % gente.length];
        const g = GUARDIAS.find((x) => x.clave === (d >= 5 ? 'finde' : 'cierre'))!;
        const gid = id('h');
        poner('guards', { id: gid, agency_id: lugar[ag].id, user_id: u(quien), day: cuando, kind: g.clave, starts: g.inicia, ends: g.termina, note: NOTA[quien] ?? null, swap_to: null, created_by: u(JEFE[ag]), created_at: hace(24 * (7 - 7 * s)) });
        // Héctor le pide a Luis que le cubra la próxima que le toca
        if (ag === 'toyota1' && quien === 'hector' && cuando > hoy && !pedida) pedida = { dia: cuando, id: gid };
      }
    }
  }
  const largo = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });
  const enLetra = (d: string) => largo.format(new Date(`${d}T12:00:00Z`)).replace(',', '');

  // ------------------------------------------------------------------ Avisos que ya recibió cada quien
  const aviso = (para: string, kind: string, title: string, body: string | null, link: string, horas: number, leido = false) =>
    poner('notices', { id: id('n'), user_id: u(para), kind, title, body, link, dedupe: null, created_at: hace(horas), read_at: leido ? hace(horas - 0.4) : null });
  if (pedida) {
    sql.push(`UPDATE guards SET swap_to = ${q(u('luis'))} WHERE id = ${q((pedida as { id: string }).id)};`);
    const d = (pedida as { dia: string }).dia;
    aviso('luis', 'guardia', `${persona.hector.name} te pide que cubras su guardia del ${enLetra(d)}`, `${lugar.toyota1.name}. Entra para aceptarla o decir que no puedes.`, `/guardias?dia=${d}`, 0.6);
  }
  const sienna = porModelo('Sienna');
  aviso('ricardo', 'salida', `Va para ${lugar.toyota1.name} el ${nombre(sienna)}`, `Salió de ${lugar.toyota2.name} y lo lleva ${persona.juan.name}. Confirma cuando llegue.`, `/carros/${sienna.id}`, 1.3);
  for (const x of ['admin', 'fer']) aviso(x, 'cuentas', `${persona.brenda.name} pide que aprueben su cuenta`, 'Revisa que trabaje contigo antes de aprobarla.', '/personal', 5);
  aviso('ricardo', 'avaluo', 'Hay un auto por valuar: Nissan Sentra 2019', `Lo pidió ${persona.luis.name} para Patricia Lozano.`, '/avaluos', 4);
  aviso('ivan', 'avaluo', 'Hay un auto por valuar: Volkswagen Vento 2018', `Lo pidió ${persona.sofia.name} para Teresa Molina.`, '/avaluos', 26, true);
  aviso('daniel', 'avaluo', 'Ya hay oferta por el Mazda CX-30 2021 de Óscar Benavides', '$318,000. Pregúntale al cliente y registra su respuesta.', '/avaluos', 7);
  aviso('ale', 'venta', `Se vendió el ${nombre(creta)}`, `Lo vendió ${persona.oscar.name}. Falta prepararlo para entregarlo.`, `/carros/${creta.id}`, 72, true);
  const rio = porModelo('Rio');
  // ------------------------------------------------------------------ Preparación de los que llegaron hace poco
  const prepara = (c: CarroDemo, pasos: [string, number, string?][], quien: string) =>
    pasos.forEach(([stage, dias, notes], k) => {
      const sale = pasos[k + 1]?.[1];
      poner('prep_steps', {
        id: id('p'), car_id: c.id, stage, entered_at: hace(24 * dias), entered_by: u(quien), left_at: sale === undefined ? null : hace(24 * sale), left_by: sale === undefined ? null : u(quien), notes: notes ?? null,
      });
    });
  prepara(porModelo('CX-5'), [['recepcion', 8], ['mecanica', 6.5], ['estetica', 0.9]], 'ale');
  prepara(porModelo('RAV4', 'seminuevo'), [['recepcion', 6], ['mecanica', 3]], 'ivan');
  prepara(porModelo('Tiguan'), [['recepcion', 6], ['mecanica', 5], ['detallado', 2]], 'ale');
  prepara(porModelo('Civic', 'seminuevo'), [['recepcion', 3], ['fotos', 0.4]], 'monica');

  // ------------------------------------------------------------------ Caseta: ocho semanas, cada vez con menos salidas sin registro
  const CASETAS: [string, string][] = [['toyota1', 'tomas'], ['honda', 'monica'], ['kia', 'hugo']];
  const SIN_REGISTRO = [5, 4, 4, 3, 2, 2, 1, 1]; // de la semana más vieja a la actual
  for (let s = 0; s < 8; s++) {
    for (let k = 0; k < 11; k++) {
      const [ag, quien] = CASETAS[k % 3];
      const aqui = carros.filter((c) => c.ag === ag && !c.transit_id);
      const mal = k < SIN_REGISTRO[s];
      const detuvo = mal && k % 2 === 0;
      poner('gate_checks', {
        id: id('b'), car_id: aqui[entre(0, aqui.length - 1)].id, agency_id: lugar[ag].id, user_id: u(quien), authorized: mal ? 0 : 1, reason: mal ? 'sin_registro' : k % 4 === 3 ? 'prueba' : 'traslado',
        outcome: mal && detuvo ? 'detenido' : 'salio', movement_id: null, notes: mal && !detuvo ? 'El gerente de turno, por teléfono' : null,
        // Las de la última semana ya van firmadas
        signature: s === 7 && !(mal && detuvo) ? FIRMA_EJEMPLO : null, taken_by: mal && detuvo ? null : persona[k % 4 === 3 ? 'luis' : 'juan'].name, created_at: hace(24 * ((7 - s) * 7 + 0.4 + (k * 6) / 11)),
      });
    }
  }
  // Lo que se tardaban en encontrar un auto antes de la app, y ahora (cifras de ejemplo)
  [14, 9, 22, 7, 18, 11, 26, 8, 13, 16].forEach((min, k) =>
    poner('searches', { id: id('z'), agency_id: lugar.toyota1.id, user_id: u(k % 2 ? 'luis' : 'juan'), with_app: 0, seconds: min * 60 + k * 3, found: min > 25 ? 0 : 1, notes: null, created_at: hace(24 * (62 + k)) }));
  [95, 60, 140, 45, 80, 110, 70, 55, 90, 65, 120, 50].forEach((seconds, k) =>
    poner('searches', { id: id('z'), agency_id: lugar.toyota1.id, user_id: u(k % 2 ? 'juan' : 'luis'), with_app: 1, seconds, found: 1, notes: null, created_at: hace(24 * (k + 1)) }));
  // Comisiones de ejemplo: cada gerente pone las suyas en el reporte de ventas
  for (const k of Object.keys(VENDE)) {
    if (!k.startsWith('semi')) poner('commissions', { agency_id: lugar[k].id, condition: 'nuevo', seller_id: '', kind: 'precio', value: 1, bonus_cars: 4, bonus_amount: 5000, updated_by: u('fer'), updated_at: hace(24 * 20) });
    poner('commissions', { agency_id: lugar[k].id, condition: 'seminuevo', seller_id: '', kind: 'ganancia', value: 12, bonus_cars: null, bonus_amount: null, updated_by: u('fer'), updated_at: hace(24 * 20) });
  }
  poner('commissions', { agency_id: lugar.toyota1.id, condition: 'nuevo', seller_id: u('luis'), kind: 'precio', value: 1.2, bonus_cars: 4, bonus_amount: 5000, updated_by: u('hector'), updated_at: hace(24 * 12) });
  poner('settings', { key: 'valor', value: JSON.stringify({ busquedas_dia: 20, costo_hora: 80 }), updated_by: u('fer'), updated_at: hace(24 * 5) });

  // ------------------------------------------------------------------ Seguimiento de clientes
  const seguir = (
    [asesor, ag, client_name, tel, source, stage, sigue, dias]: [string, string, string, string, string, string, number, number],
    x: { want?: string; want_kind?: string; year_min?: number; budget?: number; car?: CarroDemo; razon?: string; sinAviso?: boolean },
    notas: [string, number][],
  ) => {
    const lead = id('l');
    const cerrado = stage === 'ganado' || stage === 'perdido';
    poner('leads', {
      id: lead, agency_id: lugar[ag].id, seller_id: u(asesor), client_name, client_phone: tel, phone_key: tel.replace(/\D/g, '').slice(-10), source, stage, car_id: x.car?.id ?? null, want: x.want ?? null,
      want_key: x.want?.toLowerCase() ?? null, want_kind: x.want_kind ?? null, year_min: x.year_min ?? null, budget: x.budget ?? null, next_on: cerrado ? null : dia(sigue), lost_reason: x.razon ?? null,
      privacy_at: x.sinAviso ? null : hace(24 * dias), created_by: u(asesor), created_at: hace(24 * dias), updated_at: hace(24 * notas[0][1]), closed_at: cerrado ? hace(24 * notas[0][1]) : null,
    });
    for (const [message, d] of notas) poner('lead_notes', { id: id('m'), lead_id: lead, user_id: u(asesor), message, created_at: hace(24 * d) });
  };
  seguir(['luis', 'toyota1', 'Gabriela Santos', '55 0000 2101', 'redes', 'contactado', 0, 4], { want: 'Toyota Corolla', want_kind: 'seminuevo', year_min: 2020, budget: 400000 }, [
    ['Pasó a «Contactado». Le urge antes de fin de mes. Lo quiere para su hija.', 2],
    ['Empezó el seguimiento.', 4],
  ]);
  seguir(['luis', 'toyota1', 'Ernesto Villa', '55 0000 2102', 'piso', 'negociando', -1, 9], { car: porModelo('Corolla Cross') }, [
    ['Pasó a «Negociando». Pide que le mejoren el enganche.', 3],
    ['Vino con su esposa y les gustó.', 6],
    ['Empezó el seguimiento.', 9],
  ]);
  seguir(['luis', 'toyota1', 'Mariana Cota', '55 0000 2103', 'telefono', 'nuevo', 1, 0.2], { want: 'Suzuki Swift', want_kind: 'seminuevo', year_min: 2019, budget: 260000, sinAviso: true }, [['Empezó el seguimiento.', 0.2]]);
  seguir(['daniel', 'toyota2', 'Rubén Aldana', '55 0000 2104', 'portal', 'contactado', -4, 8], { want: `${porModelo('Hilux', 'nuevo').brand} ${porModelo('Hilux', 'nuevo').model}` }, [['Pasó a «Contactado». Pidió que le llamen el lunes.', 6], ['Empezó el seguimiento.', 8]]);
  seguir(['oscar', 'semi2', 'Claudia Nieto', '55 0000 2105', 'whatsapp', 'contactado', 2, 5], { want: 'Nissan Versa', budget: 260000 }, [['Pasó a «Contactado». Manda sus papeles para el crédito.', 1], ['Empezó el seguimiento.', 5]]);
  seguir(['luis', 'toyota1', 'Jorge Ibáñez', '55 0000 2106', 'recomendado', 'ganado', 0, 20], { want: 'Toyota Corolla' }, [['Compró. Quedó muy contento.', 6], ['Empezó el seguimiento.', 20]]);
  seguir(['daniel', 'toyota2', 'Silvia Prado', '55 0000 2107', 'redes', 'perdido', 0, 18], { want: `${porModelo('RAV4', 'nuevo').brand} ${porModelo('RAV4', 'nuevo').model}`, razon: 'No le dieron crédito' }, [['No compró: No le dieron crédito.', 8], ['Empezó el seguimiento.', 18]]);
  seguir(['luis', 'toyota1', 'Fernando Ochoa', '55 0000 2108', 'whatsapp', 'cita', 0, 6], { car: porModelo('Prius') }, [['Pasó a «Con cita». Quiere venir en la tarde.', 1], ['Empezó el seguimiento.', 6]]);
  seguir(['luis', 'toyota1', 'Lucía Barrera', '55 0000 2109', 'portal', 'contactado', -2, 7], { car: porModelo('Yaris Sedán') }, [['Pasó a «Contactado». Pidió precio de contado.', 5], ['Empezó el seguimiento.', 7]]);
  seguir(['luis', 'toyota1', 'Andrés Molina', '55 0000 2110', 'cliente', 'negociando', 1, 12], { car: porModelo('Avanza') }, [['Pasó a «Negociando». Compara con otra agencia.', 1], ['Empezó el seguimiento.', 12]]);
  seguir(['sofia', 'semi1', 'Teresa Molina', '55 0000 2111', 'piso', 'cita', 0, 5], { car: porModelo('Corolla', 'seminuevo') }, [['Pasó a «Con cita».', 2], ['Empezó el seguimiento.', 5]]);
  seguir(['sofia', 'semi1', 'Rodrigo Peña', '55 0000 2112', 'redes', 'contactado', -3, 9], { want: 'Mazda 3', want_kind: 'seminuevo', budget: 340000 }, [['Pasó a «Contactado». No contestó la segunda vez.', 6], ['Empezó el seguimiento.', 9]]);
  seguir(['sofia', 'semi1', 'Constructora Robles', '55 0000 2113', 'recomendado', 'negociando', 0, 11], { car: porModelo('Ranger') }, [['Pasó a «Negociando». Quieren factura a la empresa.', 1], ['Empezó el seguimiento.', 11]]);
  seguir(['oscar', 'semi2', 'Silvia Ponce', '55 0000 2114', 'piso', 'negociando', -1, 6], { car: porModelo('Aveo') }, [['Pasó a «Negociando».', 3], ['Empezó el seguimiento.', 6]]);
  seguir(['diana', 'kia', 'Gabriela Nuño', '55 0000 2115', 'piso', 'negociando', 0, 4], { car: porModelo('K4') }, [['Pasó a «Negociando». Pidió cotización a 48 meses.', 1], ['Empezó el seguimiento.', 4]]);
  // Un cliente que escaneó un auto en la agencia y pidió una cita: falta confirmarla con él
  const escaneado = porModelo('Yaris Sedán');
  const deQR = id('l');
  poner('leads', {
    id: deQR, agency_id: lugar.toyota1.id, seller_id: u('luis'), client_name: 'Brenda Lozano', client_phone: '55 0000 2116', phone_key: '5500002116', source: 'qr', stage: 'nuevo', car_id: escaneado.id,
    next_on: dia(0), privacy_at: hace(0.6), created_by: u('luis'), created_at: hace(0.6), updated_at: hace(0.6),
  });
  poner('lead_notes', { id: id('m'), lead_id: deQR, user_id: null, message: `Brenda Lozano escaneó el QR del ${nombre(escaneado)} y pidió una cita. «¿Aceptan mi auto a cuenta?»`, created_at: hace(0.6) });
  poner('appointments', {
    id: id('t'), kind: 'visita', car_id: escaneado.id, agency_id: lugar.toyota1.id, client_name: 'Brenda Lozano', client_phone: '55 0000 2116', seller_id: u('luis'), starts_at: `${dia(1)}T18:00:00.000Z`,
    notes: 'La pidió el cliente al escanear el auto. «¿Aceptan mi auto a cuenta?»', status: 'agendada', license_ok: 0, created_by: u('luis'), created_at: hace(0.6), updated_at: hace(0.6), to_confirm: 1,
  });
  evento(escaneado.id, null, 'cita', 'Un cliente escaneó el QR y pidió una cita.', hace(0.6));
  aviso('luis', 'cita', 'Brenda Lozano pidió una cita', `Escaneó el QR del ${nombre(escaneado)}. Falta confirmarla.`, `/citas?dia=${dia(1)}`, 0.6);
  // Metas de ejemplo: las pone cada gerente
  const METAS: Record<string, number> = { luis: 4, daniel: 4, paola: 4, diana: 3, sofia: 3, oscar: 3 };
  for (const [quien, n] of Object.entries(METAS)) sql.push(`UPDATE users SET sales_goal = ${n} WHERE id = ${q(u(quien))};`);
  poner('settings', { key: 'privacidad', value: JSON.stringify({ responsable: 'Grupo de ejemplo, S.A. de C.V.', domicilio: 'Domicilio de ejemplo, Ciudad de México', contacto: 'privacidad@example.com' }), updated_by: u('fer'), updated_at: hace(24 * 5) });

  // ------------------------------------------------------------------ Golpes, y autos que se piden entre agencias
  const danar = (c: CarroDemo, quien: string, zone: string, kind: string, severity: string, notes: string | null, context: string | null, horas: number, texto: string) => {
    poner('damages', { id: id('d'), car_id: c.id, agency_id: c.agency_id, zone, kind, severity, notes, context, found_by: u(quien), found_at: hace(horas) });
    evento(c.id, quien, 'dano', `Anotó un daño: ${texto}.`, hace(horas));
  };
  danar(rio, 'ale', 'derecho', 'rayon', 'leve', 'Puerta de atrás, unos 15 cm.', `Último traslado: ${persona.oscar.name}, de ${lugar.semi1.name} a ${lugar.semi2.name} (llegó hace 2 días).`, 40, 'rayón, lado del copiloto (leve)');
  danar(porModelo('RAV4', 'seminuevo'), 'ivan', 'rines', 'golpe', 'media', 'Rin delantero rozado con la banqueta.', null, 24 * 4, 'golpe, rines o llantas (se nota)');
  danar(porModelo('Prius'), 'juan', 'frente', 'cristal', 'grave', 'Faro estrellado.', `Última prueba de manejo: con ${persona.luis.name} (regresó hace 5 h).`, 4, 'cristal o faro, frente (grave)');
  const pedido = porModelo('Corolla', 'seminuevo');
  if (pedido.ag !== 'toyota1' && !pedido.transit_id) {
    poner('car_requests', { id: id('s'), car_id: pedido.id, from_agency_id: pedido.agency_id, to_agency_id: lugar.toyota1.id, needed_on: dia(2), notes: 'Lo viene a ver un cliente.', status: 'pendiente', created_by: u('luis'), created_at: hace(2) });
    evento(pedido.id, 'luis', 'solicitud', `Lo pidió para ${lugar.toyota1.name}.`, hace(2));
    aviso('ale', 'solicitud', `${lugar.toyota1.name} pide el ${nombre(pedido)}`, `Lo pide ${persona.luis.name}. Lo viene a ver un cliente. Di si lo pueden mandar.`, '/solicitudes', 2);
  }

  aviso('ale', 'aviso', `Ubicación en duda: ${nombre(rio)}`, `${persona.juan.name} avisó que lo vio en ${lugar.toyota1.name}.`, `/carros/${rio.id}`, 3);
  // Fotos de autos entregados hace meses: ya cumplieron su plazo. La imagen es la misma y muy chica; el tamaño anotado es el de una foto real
  sql.push(
    `INSERT INTO photos (id, car_id, mime, data, size, created_at, mini, mini_size)
     SELECT 'f' || c.id || n.column1, c.id, 'image/jpeg', X'${FOTO_EJEMPLO}', 214000 + (c.rowid * 7919 + n.column1 * 9173) % 80000, c.created_at, X'${FOTO_EJEMPLO}', 31000 + (c.rowid * 131 + n.column1 * 977) % 9000
       FROM cars c, (VALUES (1), (2), (3), (4), (5), (6), (7), (8)) n WHERE c.delivered_at < '${hace(24 * 91)}' AND c.delivered_at > '${hace(24 * 190)}';`,
    "UPDATE cars SET cover_photo_id = 'f' || id || '1' WHERE id IN (SELECT car_id FROM photos);",
  );

  // Quién entró y desde dónde. Solo de personas que no salen en la lista para entrar
  const equipos: [string, string, number, number][] = [
    ['ricardo', 'Chrome en Windows', 3, 150], ['monica', 'Safari en iPhone', 1, 90], ['karla', 'Chrome en Android', 5, 210], ['daniel', 'Chrome en Android', 2, 60],
    ['paola', 'Safari en iPhone', 9, 130], ['sofia', 'Chrome en Windows', 26, 320], ['hugo', 'Samsung Internet en Android', 49, 400],
  ];
  equipos.forEach(([quien, device, visto, desde], i) => {
    poner('sessions', { token_hash: `ejemplo-${i}`, user_id: u(quien), created_at: hace(desde), expires_at: hace(-24 * 20), id: id('s'), device, last_seen_at: hace(visto) });
    poner('access_log', { id: id('x'), user_id: u(quien), kind: 'entro', detail: 'Entró a la app.', device, created_at: hace(desde) });
  });
  poner('access_log', { id: id('x'), user_id: u('hugo'), kind: 'fallo', detail: 'Contraseña equivocada.', device: 'Chrome en Windows', created_at: hace(30) });
  poner('access_log', { id: id('x'), user_id: u('monica'), kind: 'equipo', detail: 'Entró desde un equipo nuevo.', device: 'Safari en iPhone', created_at: hace(20) });

  return sql;
}
