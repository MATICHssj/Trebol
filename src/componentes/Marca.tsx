// Identidad visual del grupo: trébol de cuatro corazones, azul de agencia y verde trébol.
// En la demostración de Grupo Dalton el emblema es una estrella de cuatro puntas genérica (no el logo del grupo).
import { ES_DALTON, GRUPO } from '../grupo';

/** Trazo de un corazón con la punta en (0,0), apuntando hacia el centro del trébol. */
const CORAZON = 'M0 0 C -14 -11 -22 -21 -15 -30 C -9 -37 -2 -34 0 -28 C 2 -34 9 -37 15 -30 C 22 -21 14 -11 0 0 Z';

/** Las cuatro hojas del trébol, centradas en (0,0), dentro de un cuadro de ~80 unidades. */
export function HojasTrebol({ color = 'currentColor' }: { color?: string }) {
  return (
    <g fill={color}>
      {[45, 135, 225, 315].map((a) => (
        <path key={a} d={CORAZON} transform={`rotate(${a}) translate(0 -3)`} />
      ))}
    </g>
  );
}

const ESTRELLA = 'M0 -34 L8 -8 L34 0 L8 8 L0 34 L-8 8 L-34 0 L-8 -8 Z';

/** Emblema del grupo, centrado en (0,0) dentro de un cuadro de ~80 unidades: el trébol, o la estrella de la demo de Dalton. */
export function Emblema({ color = 'currentColor' }: { color?: string }) {
  if (ES_DALTON) {
    return (
      <g fill={color}>
        <path d={ESTRELLA} />
        <path d={ESTRELLA} transform="rotate(45) scale(.6)" opacity=".55" />
      </g>
    );
  }
  return <HojasTrebol color={color} />;
}

/** El emblema como texto SVG (para los pines del mapa, que Leaflet pinta como HTML). */
export function emblemaSvg(color: string): string {
  if (ES_DALTON) {
    return `<svg viewBox="-40 -40 80 80" aria-hidden="true"><g fill="${color}"><path d="${ESTRELLA}"/><path d="${ESTRELLA}" transform="rotate(45) scale(.6)" opacity=".55"/></g></svg>`;
  }
  return `<svg viewBox="-40 -40 80 80" aria-hidden="true"><g fill="${color}">${[45, 135, 225, 315]
    .map((a) => `<path d="${CORAZON}" transform="rotate(${a}) translate(0 -3)"/>`)
    .join('')}</g></svg>`;
}

/** Ícono de la app: el emblema en blanco sobre azul. */
export function IconoGrupo({ className = 'size-10', fondo = '#174ea6', hojas = '#ffffff' }: { className?: string; fondo?: string; hojas?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <rect width="100" height="100" rx="24" fill={fondo} />
      <g transform="translate(50 50) scale(1.02)">
        <Emblema color={hojas} />
      </g>
    </svg>
  );
}

export function Logo({
  chico,
  claro,
  nombre = GRUPO.nombre,
  lema = GRUPO.lema,
}: {
  chico?: boolean;
  claro?: boolean;
  nombre?: string;
  lema?: string;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <IconoGrupo className={chico ? 'size-8' : 'size-10'} fondo={claro ? '#ffffff' : '#174ea6'} hojas={claro ? '#22a052' : '#ffffff'} />
      <div className="leading-tight">
        <div className={`font-extrabold tracking-tight ${claro ? 'text-white' : 'text-marca-900'} ${chico ? 'text-base' : 'text-lg'}`}>{nombre}</div>
        <div className={`text-[11px] font-medium ${claro ? 'text-white/70' : 'text-slate-500'}`}>{lema}</div>
      </div>
    </div>
  );
}

function Auto({ x, color, flip }: { x: number; color: string; flip?: boolean }) {
  return (
    <g transform={`translate(${x} 214) ${flip ? 'scale(-1 1)' : ''}`}>
      <ellipse cx="0" cy="30" rx="62" ry="6" fill="#0d3068" opacity=".18" />
      <path
        d="M-58 18c0-9 5-14 14-15l21-4 18-15c5-4 10-5 16-5h30c7 0 12 2 16 6l15 14 16 3c9 2 13 6 13 15v6c0 3-2 5-5 5h-11a15 15 0 0 0-30 0h-48a15 15 0 0 0-30 0h-10c-3 0-5-2-5-5z"
        fill={color}
      />
      <path d="M-8 -12c3-3 6-4 10-4h12v16h-35zM20 -16h13c4 0 7 2 9 4l11 12h-33z" fill="#e8f1ff" opacity=".9" />
      <circle cx="-30" cy="28" r="11" fill="#1e293b" />
      <circle cx="-30" cy="28" r="4.5" fill="#cbd5e1" />
      <circle cx="54" cy="28" r="11" fill="#1e293b" />
      <circle cx="54" cy="28" r="4.5" fill="#cbd5e1" />
    </g>
  );
}

/** Ilustración: fachada de agencia con autos al frente. */
export function IlustracionAgencia({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 480 260" className={className} role="img" aria-label={`Agencia de autos de ${GRUPO.nombre}`}>
      <defs>
        <linearGradient id="cielo" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2f74e0" />
          <stop offset="1" stopColor="#174ea6" />
        </linearGradient>
        <linearGradient id="vidrio" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#d9e8ff" />
          <stop offset="1" stopColor="#84b4fb" />
        </linearGradient>
      </defs>
      <rect width="480" height="260" fill="url(#cielo)" />
      <g opacity=".08" transform="translate(410 40) scale(1.6)">
        <Emblema color="#fff" />
      </g>
      {/* edificio */}
      <rect x="70" y="70" width="340" height="150" rx="6" fill="#f8fafc" />
      <rect x="70" y="70" width="340" height="34" rx="6" fill="#12408a" />
      <rect x="70" y="96" width="340" height="8" fill="#0d3068" opacity=".35" />
      <g transform="translate(112 87) scale(.33)">
        <Emblema color="#ffffff" />
      </g>
      <text x="132" y="93" fill="#ffffff" fontFamily="Inter, system-ui, sans-serif" fontWeight="800" fontSize="15" letterSpacing=".5">
        {GRUPO.nombre.toUpperCase()}
      </text>
      <text x="398" y="93" textAnchor="end" fill="#b5d2ff" fontFamily="Inter, system-ui, sans-serif" fontWeight="600" fontSize="10">
        Nuevos · Seminuevos
      </text>
      {/* ventanales */}
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={86 + i * 64} y="116" width="56" height="92" rx="3" fill="url(#vidrio)" />
      ))}
      <rect x="214" y="146" width="52" height="62" fill="#0d3068" opacity=".85" />
      {/* piso */}
      <rect x="0" y="220" width="480" height="40" fill="#0d3068" />
      <rect x="0" y="220" width="480" height="3" fill="#22a052" />
      <Auto x={140} color="#22a052" />
      <Auto x={330} color="#f8fafc" flip />
    </svg>
  );
}

/** Camioneta de perfil para la portada (ilustración propia). */
export function CamionetaHero({ className = '' }: { className?: string }) {
  const rin = (cx: number) => (
    <g transform={`translate(${cx} 152)`}>
      <circle r="35" fill="#0b1220" />
      <circle r="24" fill="#c7d2e0" />
      <circle r="24" fill="url(#rin)" />
      {[0, 72, 144, 216, 288].map((a) => (
        <rect key={a} x="-3" y="-22" width="6" height="18" rx="2" fill="#7c8aa0" transform={`rotate(${a})`} />
      ))}
      <circle r="6" fill="#3b4658" />
    </g>
  );
  return (
    <svg viewBox="0 0 580 210" className={className} role="img" aria-label="Camioneta">
      <defs>
        <linearGradient id="carroceria" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f8fafc" />
          <stop offset=".55" stopColor="#dbe3ee" />
          <stop offset="1" stopColor="#9aa9bf" />
        </linearGradient>
        <linearGradient id="vidrio2" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1e293b" />
          <stop offset="1" stopColor="#3b5a86" />
        </linearGradient>
        <radialGradient id="rin" cx=".35" cy=".35" r=".8">
          <stop offset="0" stopColor="#ffffff" stopOpacity=".9" />
          <stop offset="1" stopColor="#8a99ad" stopOpacity=".2" />
        </radialGradient>
      </defs>
      <ellipse cx="290" cy="188" rx="270" ry="12" fill="#020617" opacity=".35" />
      <path
        d="M30 150 L30 118 Q32 100 50 96 L120 88 C150 60 172 52 212 50 L360 50 C396 52 420 62 446 84 L502 96 Q536 102 541 118 L543 140 Q543 152 531 152 L470 152 A40 40 0 0 0 390 152 L175 152 A40 40 0 0 0 95 152 L42 152 Q30 152 30 140 Z"
        fill="url(#carroceria)"
      />
      <path d="M140 90 C164 66 182 60 214 58 L298 58 L298 90 Z" fill="url(#vidrio2)" />
      <path d="M308 58 L356 58 C386 60 406 70 426 88 L308 90 Z" fill="url(#vidrio2)" />
      <path d="M58 112 L528 106" stroke="#ffffff" strokeWidth="3" opacity=".7" />
      <path d="M60 126 L520 122" stroke="#64748b" strokeWidth="1.5" opacity=".35" />
      <path d="M512 102 L538 108 L536 118 L514 114 Z" fill="#fde68a" />
      <path d="M31 104 L46 101 L46 114 L31 116 Z" fill="#dc2626" />
      <rect x="250" y="104" width="22" height="4" rx="2" fill="#94a3b8" />
      <rect x="360" y="102" width="22" height="4" rx="2" fill="#94a3b8" />
      {rin(135)}
      {rin(430)}
    </svg>
  );
}

/** Fachada de agencia para usar de fondo detrás de un texto (tonos claros y translúcidos). */
export function FachadaFondo({ className = '' }: { className?: string }) {
  const ventanas = Array.from({ length: 9 }, (_, i) => i);
  return (
    <svg viewBox="0 0 1200 320" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden>
      <defs>
        <linearGradient id="fachada-vidrio" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity=".22" />
          <stop offset="1" stopColor="#ffffff" stopOpacity=".06" />
        </linearGradient>
        <linearGradient id="fachada-desvanecer" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#0a2250" stopOpacity=".95" />
          <stop offset=".45" stopColor="#0a2250" stopOpacity=".35" />
          <stop offset="1" stopColor="#0a2250" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* edificio */}
      <rect x="80" y="70" width="1040" height="220" rx="8" fill="#ffffff" opacity=".09" />
      <rect x="80" y="70" width="1040" height="52" rx="8" fill="#ffffff" opacity=".14" />
      <g transform="translate(600 96) scale(.42)" opacity=".75" className="max-md:hidden">
        <Emblema color="#ffffff" />
      </g>
      <text className="max-md:hidden" x="636" y="104" fill="#ffffff" opacity=".7" fontFamily="Inter, system-ui, sans-serif" fontWeight="800" fontSize="22" letterSpacing="2">
        {GRUPO.nombre.toUpperCase()}
      </text>
      {/* ventanales */}
      {ventanas.map((i) => (
        <rect key={i} x={110 + i * 112} y="140" width="96" height="140" rx="4" fill="url(#fachada-vidrio)" />
      ))}
      <rect x="558" y="190" width="84" height="90" fill="#ffffff" opacity=".16" />
      {/* columnas y techo */}
      <rect x="60" y="58" width="1080" height="12" rx="6" fill="#ffffff" opacity=".18" />
      <rect x="60" y="286" width="1080" height="6" fill="#e0b04a" opacity=".55" />
      {/* banderines */}
      {[40, 1150].map((x) => (
        <g key={x} opacity=".35">
          <rect x={x} y="40" width="4" height="252" fill="#ffffff" />
          <rect x={x + 4} y="48" width="26" height="70" rx="3" fill="#22a052" />
        </g>
      ))}
      {/* piso */}
      <rect x="0" y="292" width="1200" height="28" fill="#ffffff" opacity=".05" />
      {/* desvanecido para que el texto se lea */}
      <rect x="0" y="0" width="1200" height="320" fill="url(#fachada-desvanecer)" />
    </svg>
  );
}
