import { ArrowLeft, CircleAlert, LoaderCircle, MapPin, Truck, Wrench, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import type { Carro, EstadoCarro } from '../../shared/tipos';
import { urlFoto } from '../api';
import { colorHex, diasDesde, enlaceLugar, hace, nombreEstado, rangoAntiguedad } from '../util';

export function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-slate-500">
      <LoaderCircle className="size-5 animate-spin" />
      <span className="text-sm">{texto}</span>
    </div>
  );
}

export function MensajeError({ texto, reintentar }: { texto: string; reintentar?: () => void }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800" role="alert">
      <CircleAlert className="mt-0.5 size-4 shrink-0" />
      <div className="flex-1">{texto}</div>
      {reintentar && (
        <button className="font-semibold underline" onClick={reintentar}>
          Reintentar
        </button>
      )}
    </div>
  );
}

export function Vacio({ icono, titulo, texto, children }: { icono: ReactNode; titulo: string; texto?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-3 grid size-14 place-items-center rounded-2xl bg-slate-100 text-slate-400">{icono}</div>
      <p className="font-semibold text-slate-800">{titulo}</p>
      {texto && <p className="mt-1 max-w-sm text-sm text-slate-500">{texto}</p>}
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}

export function Encabezado({ titulo, subtitulo, atras, acciones }: { titulo: string; subtitulo?: ReactNode; atras?: boolean; acciones?: ReactNode }) {
  const navegar = useNavigate();
  return (
    <div className="no-imprimir mb-4 flex items-start gap-2">
      {atras && (
        <button
          onClick={() => (window.history.length > 1 ? navegar(-1) : navegar('/'))}
          className="-ml-2 grid size-10 shrink-0 place-items-center rounded-full text-slate-600 hover:bg-slate-200/60"
          aria-label="Regresar"
        >
          <ArrowLeft className="size-5" />
        </button>
      )}
      <div className="min-w-0 flex-1 pt-1">
        <h1 className="text-xl font-bold leading-tight tracking-tight text-slate-900 md:text-2xl">{titulo}</h1>
        {subtitulo && <div className="mt-0.5 text-sm text-slate-500">{subtitulo}</div>}
      </div>
      {acciones && <div className="flex shrink-0 gap-2">{acciones}</div>}
    </div>
  );
}

export function Modal({ titulo, abierto, cerrar, children }: { titulo: string; abierto: boolean; cerrar: () => void; children: ReactNode }) {
  useEffect(() => {
    if (!abierto) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && cerrar();
    document.addEventListener('keydown', esc);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', esc);
      document.body.style.overflow = '';
    };
  }, [abierto, cerrar]);
  if (!abierto) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={titulo}>
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" onClick={cerrar} />
      <div className="relative max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 pb-8 shadow-xl sm:max-w-lg sm:rounded-3xl sm:pb-5">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="text-lg font-bold text-slate-900">{titulo}</h2>
          <button onClick={cerrar} className="-mr-2 grid size-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100" aria-label="Cerrar">
            <X className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const ESTILO_ESTADO: Record<EstadoCarro, string> = {
  disponible: 'bg-exito-50 text-exito-700 ring-exito-200',
  apartado: 'bg-amber-50 text-amber-800 ring-amber-200',
  vendido: 'bg-slate-100 text-slate-600 ring-slate-200',
  taller: 'bg-orange-50 text-orange-800 ring-orange-200',
};

export function InsigniaEstado({ estado, grande }: { estado: EstadoCarro; grande?: boolean }) {
  return (
    <span className={`inline-flex items-center rounded-full font-semibold ring-1 ring-inset ${ESTILO_ESTADO[estado]} ${grande ? 'px-3 py-1 text-sm' : 'px-2 py-0.5 text-xs'}`}>
      {nombreEstado(estado)}
    </span>
  );
}

/** Línea compacta de ubicación: agencia o "en camino". */
export function Ubicacion({ carro }: { carro: Carro }) {
  if (carro.transito) {
    return (
      <span className="inline-flex min-w-0 items-center gap-1.5 text-sm font-medium text-violet-800">
        <Truck className="size-4 shrink-0" />
        <span className="truncate">Hacia {carro.transito.to_agency_name}</span>
      </span>
    );
  }
  const taller = carro.agency_kind === 'taller';
  return (
    <span className={`inline-flex min-w-0 items-center gap-1.5 text-sm font-medium ${taller ? 'text-orange-800' : 'text-slate-700'}`}>
      {taller ? <Wrench className="size-4 shrink-0" /> : <MapPin className="size-4 shrink-0 text-marca-600" />}
      <span className="truncate">{carro.agency_name ?? 'Sin agencia'}</span>
    </span>
  );
}

/** Foto del carro o una silueta del color del carro. */
export function FotoCarro({ fotoId, color, className = '' }: { fotoId: string | null; color: string | null; className?: string }) {
  if (fotoId) {
    return <img src={urlFoto(fotoId, true)} alt="" loading="lazy" className={`object-cover ${className}`} />;
  }
  const c = colorHex(color);
  return (
    <div className={`grid place-items-center bg-gradient-to-br from-slate-100 to-slate-200 ${className}`}>
      <svg viewBox="0 0 120 60" className="w-3/4 max-w-[180px] drop-shadow-sm" aria-hidden>
        <path
          d="M8 40c0-6 3-9 9-10l14-3 13-11c3-2 6-3 10-3h22c5 0 8 1 11 4l11 10 11 2c6 1 9 4 9 10v4c0 2-1 3-3 3h-8a11 11 0 0 0-22 0H40a11 11 0 0 0-22 0h-7c-2 0-3-1-3-3z"
          fill={c}
          stroke="#334155"
          strokeOpacity=".35"
          strokeWidth="1.2"
        />
        <path d="M47 18c2-2 4-2 7-2h9v11H38zM68 16h10c3 0 5 1 7 3l8 8H68z" fill="#cfe3f3" opacity=".85" />
        <circle cx="29" cy="47" r="8" fill="#1f2937" />
        <circle cx="29" cy="47" r="3.5" fill="#cbd5e1" />
        <circle cx="91" cy="47" r="8" fill="#1f2937" />
        <circle cx="91" cy="47" r="3.5" fill="#cbd5e1" />
      </svg>
    </div>
  );
}

export function TiempoTransito({ desde }: { desde: string }) {
  return <span>{hace(desde)}</span>;
}

export function Campo({ etiqueta, children, ayuda }: { etiqueta: string; children: ReactNode; ayuda?: string }) {
  return (
    <label className="block">
      <span className="etiqueta">{etiqueta}</span>
      {children}
      {ayuda && <span className="mt-1 block text-xs text-slate-500">{ayuda}</span>}
    </label>
  );
}

/** Diálogo de confirmación propio (los avisos del navegador no funcionan en todos lados). */
export function useConfirmar() {
  const [p, setP] = useState<{ titulo: string; texto: string; boton: string; peligro: boolean; resolver: (ok: boolean) => void } | null>(null);
  const preguntar = (titulo: string, texto: string, boton = 'Sí', peligro = false) =>
    new Promise<boolean>((resolver) => setP({ titulo, texto, boton, peligro, resolver }));
  const responder = (ok: boolean) => {
    p?.resolver(ok);
    setP(null);
  };
  const dialogo = p && (
    <Modal titulo={p.titulo} abierto cerrar={() => responder(false)}>
      <p className="text-sm text-slate-600">{p.texto}</p>
      <div className="mt-5 flex gap-2">
        <button className="btn-secundario flex-1" onClick={() => responder(false)}>
          Volver
        </button>
        <button className={`${p.peligro ? 'btn bg-red-600 text-white hover:bg-red-700' : 'btn-primario'} flex-1`} onClick={() => responder(true)}>
          {p.boton}
        </button>
      </div>
    </Modal>
  );
  return { preguntar, dialogo };
}

const ESTILO_CONDICION = {
  nuevo: 'bg-marca-700 text-white',
  seminuevo: 'bg-slate-700 text-white',
};

export function InsigniaCondicion({ condicion }: { condicion: 'nuevo' | 'seminuevo' }) {
  return (
    <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wide uppercase ${ESTILO_CONDICION[condicion]}`}>
      {condicion === 'nuevo' ? 'Nuevo' : 'Seminuevo'}
    </span>
  );
}

/** Nombre de una persona que abre su ficha (qué ha hecho, cómo contactarla). */
export function EnlacePersona({ id, nombre, className = '' }: { id: string | null | undefined; nombre: string | null | undefined; className?: string }) {
  const texto = nombre ?? 'Alguien';
  if (!id) return <span className={className}>{texto}</span>;
  return (
    <Link to={`/personas/${id}`} className={`underline decoration-slate-300 underline-offset-2 hover:decoration-current ${className}`} onClick={(e) => e.stopPropagation()}>
      {texto}
    </Link>
  );
}

/** Nombre de un lugar que abre su panel (agencia o bodega) o la lista de sus carros (taller u otro). */
export function EnlaceLugar({ id, kind, nombre, className = '' }: { id: string | null | undefined; kind?: string | null; nombre: string | null | undefined; className?: string }) {
  const texto = nombre ?? '—';
  if (!id) return <span className={className}>{texto}</span>;
  return (
    <Link to={enlaceLugar({ id, kind: kind ?? 'agencia' })} className={`underline decoration-slate-300 underline-offset-2 hover:decoration-current ${className}`} onClick={(e) => e.stopPropagation()}>
      {texto}
    </Link>
  );
}

/** Días en inventario desde el alta, con color según la antigüedad. Solo se muestra a partir de cierto número de días. */
export function InsigniaDias({ desde, minimo = 0 }: { desde: string; minimo?: number }) {
  const d = diasDesde(desde);
  if (d < minimo) return null;
  const r = rangoAntiguedad(d);
  return (
    <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${r.color}`} title={`${d} días en inventario`}>
      {d} {d === 1 ? 'día' : 'días'}
    </span>
  );
}
