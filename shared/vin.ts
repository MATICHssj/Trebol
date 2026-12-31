// El número de serie (VIN) y las placas: limpiarlos, revisarlos y sacar del VIN lo que trae escrito. Sin imports, para usarlo también desde Node.
//
// Un VIN tiene 17 caracteres y nunca lleva I, O ni Q. Los 3 primeros dicen quién lo fabricó, el 9 es un dígito para detectar
// errores (solo es obligatorio en Norteamérica) y el 10 suele ser el año modelo.

/** Fabricantes que se venden en México. Los que comparten marcas (por ejemplo 1C4) se dejan fuera para no adivinar. */
const FABRICANTES: Record<string, string> = {
  Audi: 'WAU WA1 WUA TRU',
  BMW: 'WBA WBS WBX WBY 5UX 5YM 3MW',
  BYD: 'LGX LC0',
  Chevrolet: '3G1 1G1 2G1 3GN 1GN 2GN 3GC 1GC 8AG 9BG KL1 KL7 KL8 LSG LZW MA6',
  Chirey: 'LVV',
  Fiat: 'ZFA 9BD',
  Ford: '1FA 1FM 1FT 1FD 2FM 3FA 3FM 3FT 8AF 9BF MAJ NM0 WF0',
  GAC: 'LMG',
  GMC: '1GT 2GT 3GT 1GK 2GK 3GK',
  Honda: '1HG 2HG 3HG 2HK 3CZ JHM JHL 5FN 5J6 19X 93H MAK MRH',
  Hyundai: 'KMH KM8 5NP 5NM MAL',
  Kia: '3KP KNA KNC KND 5XX MZB U5Y',
  Mazda: '3MZ 3MV 3MD JM1 JM3 7MM',
  'Mercedes-Benz': 'WDB WDC WDD W1K W1N 4JG 55S',
  MG: 'LSJ',
  Mitsubishi: 'JA3 JA4 MMB ML3 MK2',
  Nissan: '3N1 3N6 3N8 1N4 1N6 5N1 JN1 JN8 94D',
  Peugeot: 'VF3 VR3 936',
  RAM: '3C6',
  Renault: 'VF1 93Y 8A1 9FB',
  SEAT: 'VSS',
  Subaru: 'JF1 JF2 4S3 4S4',
  Suzuki: 'JS2 JS3 TSM MA3 MBH MHY',
  Tesla: '5YJ 7SA LRW',
  Toyota: 'JTD JTE JTM JTN 2T1 2T3 4T1 4T3 5TD 5TF 5YF 7MU 3TM 3TY 3MY MR0 MR2 MHF MBJ 9BR',
  Volkswagen: '3VW 3VV 1VW 1V2 WVW WVG WV1 WV2 9BW 8AW MEX',
  Volvo: 'YV1 YV4 LVY',
};
const MARCA = new Map(Object.entries(FABRICANTES).flatMap(([marca, claves]) => claves.split(' ').map((k) => [k, marca] as const)));

const FORMA = /^[A-HJ-NPR-Z0-9]{17}$/;

/** Lo que se guarda como VIN: mayúsculas, sin espacios ni guiones. */
export const limpiarVin = (v: string | null | undefined) => (v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const esVin = (v: string) => FORMA.test(v);

/** Las placas para comparar: «abc-123-d», «ABC 123 D» y «ABC123D» son las mismas. */
export const clavePlacas = (v: string | null | undefined) => (v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Saca el VIN de lo que leyó la cámara: algunos códigos de barras traen una «I» al principio o más datos alrededor. */
export function vinDeTexto(texto: string): string | null {
  const t = texto.toUpperCase();
  const solo = limpiarVin(t);
  if (esVin(solo)) return solo;
  if (solo.length === 18 && solo[0] === 'I' && esVin(solo.slice(1))) return solo.slice(1);
  return t.split(/[^A-Z0-9]+/).find(esVin) ?? null;
}

const LETRAS = 'ABCDEFGHJKLMNPRSTUVWXYZ';
const VALORES = [1, 2, 3, 4, 5, 6, 7, 8, 1, 2, 3, 4, 5, 7, 9, 2, 3, 4, 5, 6, 7, 8, 9];
const PESOS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
/** El dígito que debe ir en el lugar 9. */
export function digitoVin(vin: string): string {
  const r = [...vin].reduce((s, x, i) => s + (/\d/.test(x) ? Number(x) : VALORES[LETRAS.indexOf(x)]) * PESOS[i], 0) % 11;
  return r === 10 ? 'X' : String(r);
}

const ANOS = 'ABCDEFGHJKLMNPRSTVWXY123456789';
export const letraDeAno = (ano: number) => ANOS[(ano - 1980) % 30];

export interface DatosVin {
  brand: string | null;
  year: number | null;
  /** Por qué conviene revisarlo; null si se ve bien */
  aviso: string | null;
}

/** Lo que dice el VIN por sí solo. La marca y el año son una ayuda: se confirman viendo el auto. */
export function leerVin(vin: string, hoy = new Date().getFullYear()): DatosVin {
  if (!esVin(vin)) {
    const aviso = /[IOQ]/.test(vin) ? 'Un VIN no lleva las letras I, O ni Q: revisa si es 1 o 0.' : `Un VIN tiene 17 caracteres; este tiene ${vin.length}.`;
    return { brand: null, year: null, aviso };
  }
  const i = ANOS.indexOf(vin[9]);
  let year: number | null = null;
  // La letra se repite cada 30 años: se toma la más reciente posible
  if (i >= 0) for (let a = 1980 + i; a <= hoy + 1; a += 30) year = a;
  const mal = /[1-5]/.test(vin[0]) && digitoVin(vin) !== vin[8];
  return { brand: MARCA.get(vin.slice(0, 3)) ?? null, year, aviso: mal ? 'El VIN no cuadra: revisa que no haya una letra o un número cambiado.' : null };
}

/** Lo que responde la búsqueda por VIN o placas. */
export interface RespuestaCodigo {
  /** Qué se buscó */
  tipo: 'vin' | 'placas' | 'otro';
  codigo: string;
  /** El auto que ya está en el inventario con ese VIN o esas placas */
  carro: { id: string; label: string; color: string | null; agency_name: string | null; plates: string | null; vin: string | null } | null;
  /** Ya estuvo en el inventario y salió */
  antes: boolean;
  /** Para llenar el alta (solo si no está) */
  datos: {
    brand: string | null;
    model: string | null;
    version: string | null;
    transmission: string | null;
    year: number | null;
    aviso: string | null;
    motor: string | null;
    carroceria: string | null;
    /** De dónde salió el modelo: de un auto igual que ya se registró o del catálogo público */
    fuente: 'inventario' | 'catalogo' | null;
    /** Si no se supo el modelo: los de esa marca, los más probables primero */
    opciones: string[];
  } | null;
}
