// Identidad visual del grupo: trébol de cuatro corazones, azul de agencia y verde trébol.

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

/** Ícono de la app: trébol blanco sobre azul. */
export function IconoTrebol({ className = 'size-10', fondo = '#174ea6', hojas = '#ffffff' }: { className?: string; fondo?: string; hojas?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <rect width="100" height="100" rx="24" fill={fondo} />
      <g transform="translate(50 50) scale(1.02)">
        <HojasTrebol color={hojas} />
      </g>
    </svg>
  );
}

export function Logo({ chico, claro, lema = 'Inventario de nuevos y seminuevos' }: { chico?: boolean; claro?: boolean; lema?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <IconoTrebol className={chico ? 'size-8' : 'size-10'} fondo={claro ? '#ffffff' : '#174ea6'} hojas={claro ? '#22a052' : '#ffffff'} />
      <div className="leading-tight">
        <div className={`font-extrabold tracking-tight ${claro ? 'text-white' : 'text-marca-900'} ${chico ? 'text-base' : 'text-lg'}`}>Grupo Trébol</div>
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
    <svg viewBox="0 0 480 260" className={className} role="img" aria-label="Agencia de autos con trébol en la fachada">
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
        <HojasTrebol color="#fff" />
      </g>
      {/* edificio */}
      <rect x="70" y="70" width="340" height="150" rx="6" fill="#f8fafc" />
      <rect x="70" y="70" width="340" height="34" rx="6" fill="#12408a" />
      <rect x="70" y="96" width="340" height="8" fill="#0d3068" opacity=".35" />
      <g transform="translate(112 87) scale(.33)">
        <HojasTrebol color="#ffffff" />
      </g>
      <text x="132" y="93" fill="#ffffff" fontFamily="Inter, system-ui, sans-serif" fontWeight="800" fontSize="15" letterSpacing=".5">
        GRUPO TRÉBOL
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
