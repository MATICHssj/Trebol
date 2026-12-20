// Ilustraciones de autos (vista lateral) para cuando un auto todavía no tiene fotos, y tipos de carrocería.
import { useId } from 'react';
import { colorHex } from '../util';

export type Carroceria = 'suv' | 'sedan' | 'pickup' | 'hatchback';

export const CARROCERIAS: { valor: Carroceria; nombre: string; plural: string }[] = [
  { valor: 'suv', nombre: 'SUV', plural: 'SUVs' },
  { valor: 'sedan', nombre: 'Sedán', plural: 'Sedanes' },
  { valor: 'pickup', nombre: 'Pickup', plural: 'Pickups' },
  { valor: 'hatchback', nombre: 'Hatchback', plural: 'Hatchbacks' },
];

// Modelos conocidos (Chevrolet y los que más llegan a cuenta). Lo que no esté aquí se trata como sedán.
const MODELOS: Record<string, Carroceria> = {
  tracker: 'suv', groove: 'suv', captiva: 'suv', equinox: 'suv', blazer: 'suv', tahoe: 'suv', suburban: 'suv', trax: 'suv', traverse: 'suv',
  trailblazer: 'suv', 'cr-v': 'suv', 'hr-v': 'suv', rav4: 'suv', tiguan: 'suv', taos: 'suv', 'x-trail': 'suv', kicks: 'suv', tucson: 'suv',
  sportage: 'suv', seltos: 'suv', 'cx-5': 'suv', 'cx-30': 'suv', 'cx-3': 'suv',
  silverado: 'pickup', 's10': 'pickup', 's10 max': 'pickup', montana: 'pickup', colorado: 'pickup', cheyenne: 'pickup', tornado: 'pickup',
  hilux: 'pickup', frontier: 'pickup', np300: 'pickup', ranger: 'pickup', 'l200': 'pickup',
  'corolla cross': 'suv', raize: 'suv', 'br-v': 'suv', 'zr-v': 'suv', pilot: 'suv', highlander: 'suv', sequoia: 'suv', 'bz4x': 'suv',
  creta: 'suv', 'santa fe': 'suv', kona: 'suv', venue: 'suv', palisade: 'suv', sonet: 'suv', sorento: 'suv', telluride: 'suv',
  avanza: 'suv', sienna: 'suv', odyssey: 'suv', carnival: 'suv', tiggo: 'suv', song: 'suv', yuan: 'suv', tang: 'suv',
  tacoma: 'pickup', tundra: 'pickup', shark: 'pickup', 'yaris sedán': 'sedan', 'yaris sedan': 'sedan',
  'grand i10': 'hatchback', fit: 'hatchback', soul: 'hatchback', dolphin: 'hatchback',
  beat: 'hatchback', spark: 'hatchback', march: 'hatchback', polo: 'hatchback', 'gol': 'hatchback', yaris: 'hatchback', swift: 'hatchback',
};

export function carroceria(modelo: string): Carroceria {
  const m = modelo.trim().toLowerCase();
  return MODELOS[m] ?? MODELOS[m.split(' ')[0]] ?? 'sedan';
}

// Formas en vista lateral (frente a la derecha), sobre una caja de 400 × 170; el centro de las ruedas va en y = 128
interface Forma {
  cuerpo: string;
  vidrios: string[];
  ruedas: [number, number];
  radio: number;
  faro: string;
  calavera: string;
  manijas: number;
  /** Altura de la parte baja de la carrocería y radio de los arcos de las ruedas */
  bajo: number;
  arco: number;
  extra?: string;
  moldura?: boolean;
}

const FORMAS: Record<Carroceria, Forma> = {
  sedan: {
    cuerpo:
      'M22 112C22 100 28 94 44 92L120 88C140 70 160 60 190 58L238 58C262 59 278 70 298 86L352 92C370 94 378 102 378 112L378 122C378 126 375 128 371 128L336 128A31 31 0 0 0 274 128L126 128A31 31 0 0 0 64 128L30 128C25 128 22 125 22 120Z',
    vidrios: ['M136 88C151 74 165 66 190 65L206 65L206 88Z', 'M214 65L236 65C254 66 268 75 282 88L214 88Z'],
    ruedas: [95, 305],
    radio: 25,
    faro: 'M361 97l15 2v6l-15-1z',
    calavera: 'M23 96h7v10h-7z',
    manijas: 93,
    bajo: 128,
    arco: 31,
  },
  suv: {
    cuerpo:
      'M40 118L40 62C40 52 45 45 54 41L66 36C70 34.5 74 34 80 34L238 34C252 35 262 41 276 56L294 71L346 79C362 82 370 90 370 102L370 118C370 122 367 124 363 124L328 124A36 36 0 0 0 256 124L146 124A36 36 0 0 0 74 124L46 124C42 124 40 122 40 118Z',
    vidrios: ['M52 70C52 56 57 47 70 42L124 42L124 70Z', 'M132 42L196 42L196 70L132 70Z', 'M204 42L236 42C248 43 256 48 266 60L274 70L204 70Z'],
    ruedas: [110, 292],
    radio: 29,
    faro: 'M349 83l18 3v7l-18-2z',
    calavera: 'M40 56h7v20h-7z',
    manijas: 77,
    bajo: 124,
    arco: 36,
    extra: 'M86 29L230 29M94 29L94 34M222 29L222 34',
    moldura: true,
  },
  pickup: {
    cuerpo:
      'M20 100L20 92C20 88 22 86 26 86L150 86L152 56C153 50 158 46 166 46L236 46C254 47 266 56 280 72L346 80C368 83 380 92 380 106L380 122C380 126 377 128 373 128L340 128A33 33 0 0 0 274 128L132 128A33 33 0 0 0 66 128L26 128C22 128 20 125 20 121Z',
    vidrios: ['M158 54C158 51 160 50 163 50L205 50L205 74L158 74Z', 'M213 50L234 50C250 51 260 60 272 74L213 74Z'],
    ruedas: [99, 307],
    radio: 27,
    faro: 'M362 90l16 3v7l-16-2z',
    calavera: 'M20 92h7v12h-7z',
    manijas: 81,
    bajo: 128,
    arco: 33,
    extra: 'M150 88L150 122',
    moldura: true,
  },
  hatchback: {
    cuerpo:
      'M40 110C40 96 46 84 60 78L88 62C98 55 108 52 124 52L222 52C246 53 262 64 282 82L336 90C356 93 364 101 364 112L364 122C364 126 361 128 357 128L326 128A30 30 0 0 0 266 128L140 128A30 30 0 0 0 80 128L46 128C42 128 40 125 40 121Z',
    vidrios: ['M94 76C101 65 110 59 126 59L176 59L176 80L90 80Z', 'M184 59L220 59C240 60 254 68 270 80L184 80Z'],
    ruedas: [110, 296],
    radio: 24,
    faro: 'M348 96l15 2v6l-15-1z',
    calavera: 'M40 90h7v12h-7z',
    manijas: 87,
    bajo: 128,
    arco: 30,
  },
};

/** true si el color es oscuro (para darle contorno sobre fondo oscuro o elegir otro auto para la portada). */
export function esOscuro(hex: string): boolean {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return false;
  const [r, g, b] = m.slice(1).map((x) => parseInt(x, 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 70;
}

// Colores que en el dibujo necesitan contorno para verse sobre fondo claro
const CLAROS = new Set(['#f1f3f5', '#f8fafc', '#ffffff', '#e5e7eb', '#d1d5db', '#cbd5e1', '#c3c8cf', '#d9c7a3']);

function Rueda({ x, r, rin }: { x: number; r: number; rin: string }) {
  return (
    <g transform={`translate(${x} 128)`}>
      <circle r={r} fill="#0f172a" />
      <circle r={r * 0.62} fill="#cbd5e1" />
      <circle r={r * 0.62} fill={`url(#${rin})`} opacity=".9" />
      {[0, 72, 144, 216, 288].map((a) => (
        <rect key={a} x={-1.6} y={-r * 0.58} width={3.2} height={r * 0.5} rx={1.6} fill="#64748b" transform={`rotate(${a})`} />
      ))}
      <circle r={r * 0.16} fill="#475569" />
    </g>
  );
}

/** Auto dibujado del color y tipo de carrocería indicados. `fondo`: estudio claro, oscuro o sin fondo. */
export function AutoIlustrado({
  modelo,
  color,
  fondo = 'claro',
  className = '',
}: {
  modelo: string;
  color: string | null;
  fondo?: 'claro' | 'oscuro' | 'ninguno';
  className?: string;
}) {
  const id = useId().replace(/:/g, '');
  const tipo = carroceria(modelo);
  const f = FORMAS[tipo];
  const pintura = colorHex(color);
  const claro = CLAROS.has(pintura.toLowerCase());
  const oscuroSobreOscuro = fondo !== 'claro' && esOscuro(pintura);
  const piso = 128 + f.radio;
  const [r1, r2] = f.ruedas;
  return (
    <svg viewBox="0 0 400 170" className={className} role="img" aria-label={`Ilustración de ${modelo}`}>
      <defs>
        <radialGradient id={`estudio${id}`} cx="50%" cy="58%" r="70%">
          <stop offset="0" stopColor={fondo === 'oscuro' ? '#334155' : '#ffffff'} />
          <stop offset="1" stopColor={fondo === 'oscuro' ? '#0b1220' : '#e2e8f0'} />
        </radialGradient>
        <linearGradient id={`brillo${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity=".45" />
          <stop offset=".45" stopColor="#ffffff" stopOpacity=".05" />
          <stop offset="1" stopColor="#000000" stopOpacity=".28" />
        </linearGradient>
        <linearGradient id={`vidrio${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#64748b" />
          <stop offset="1" stopColor="#0f172a" />
        </linearGradient>
        <radialGradient id={`sombra${id}`} cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#000" stopOpacity={fondo === 'oscuro' ? '.6' : '.3'} />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`rin${id}`} cx="35%" cy="30%" r="80%">
          <stop offset="0" stopColor="#f8fafc" />
          <stop offset="1" stopColor="#94a3b8" />
        </radialGradient>
        <clipPath id={`forma${id}`}>
          <path d={f.cuerpo} />
        </clipPath>
      </defs>
      {fondo !== 'ninguno' && <rect width="400" height="170" fill={`url(#estudio${id})`} />}
      {fondo !== 'ninguno' && <rect y={piso} width="400" height={170 - piso} fill={fondo === 'oscuro' ? '#ffffff' : '#0f172a'} opacity=".04" />}
      <ellipse cx="205" cy={piso - 1} rx="180" ry="9" fill={`url(#sombra${id})`} />
      {/* huecos de las ruedas */}
      {f.ruedas.map((x) => (
        <path key={x} d={`M${x - f.arco} ${f.bajo}A${f.arco} ${f.arco} 0 0 1 ${x + f.arco} ${f.bajo}Z`} fill="#0b1220" />
      ))}
      <g>
        <path
          d={f.cuerpo}
          fill={pintura}
          stroke={claro || oscuroSobreOscuro ? '#94a3b8' : '#0f172a'}
          strokeOpacity={claro ? 1 : oscuroSobreOscuro ? 0.7 : 0.25}
          strokeWidth="1.2"
        />
        <path d={f.cuerpo} fill={`url(#brillo${id})`} />
        <g clipPath={`url(#forma${id})`}>
          {/* línea de cintura, reflejo y moldura inferior */}
          <path d={`M0 ${f.manijas + 10}H400`} stroke="#ffffff" strokeOpacity=".28" strokeWidth="2" />
          <path d={`M0 ${f.manijas + 22}H400`} stroke="#000000" strokeOpacity=".12" strokeWidth="1.5" />
          {f.moldura && <rect x="0" y="116" width="400" height="14" fill="#0f172a" opacity=".55" />}
        </g>
        {f.vidrios.map((v) => (
          <path key={v} d={v} fill={`url(#vidrio${id})`} />
        ))}
        {f.extra && <path d={f.extra} stroke={oscuroSobreOscuro ? '#94a3b8' : '#1e293b'} strokeOpacity=".7" strokeWidth="3" strokeLinecap="round" fill="none" />}
        <path d={f.faro} fill="#fef9c3" opacity=".95" />
        <path d={f.calavera} fill="#dc2626" opacity=".9" />
        <rect x={(r1 + r2) / 2 - 22} y={f.manijas} width="12" height="3" rx="1.5" fill="#0f172a" opacity=".35" />
        <rect x={(r1 + r2) / 2 + 30} y={f.manijas} width="12" height="3" rx="1.5" fill="#0f172a" opacity=".35" />
      </g>
      <Rueda x={r1} r={f.radio} rin={`rin${id}`} />
      <Rueda x={r2} r={f.radio} rin={`rin${id}`} />
    </svg>
  );
}

/** Silueta pequeña de una carrocería (para los botones de «Explora por tipo»). */
export function SiluetaCarroceria({ tipo, className = '' }: { tipo: Carroceria; className?: string }) {
  const f = FORMAS[tipo];
  return (
    <svg viewBox="10 24 380 140" className={className} aria-hidden>
      <path d={f.cuerpo} fill="currentColor" />
      {f.vidrios.map((v) => (
        <path key={v} d={v} fill="#ffffff" opacity=".35" />
      ))}
      {f.ruedas.map((x) => (
        <g key={x}>
          <circle cx={x} cy={128} r={f.radio} fill="currentColor" />
          <circle cx={x} cy={128} r={f.radio * 0.55} fill="#ffffff" opacity=".5" />
        </g>
      ))}
    </svg>
  );
}
