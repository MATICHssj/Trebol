import {
  ArrowRightLeft,
  BadgePercent,
  CarFront,
  Check,
  CircleAlert,
  FileSpreadsheet,
  Handshake,
  MapPinned,
  History,
  ListChecks,
  LoaderCircle,
  MapPin,
  Pencil,
  Search,
  Star,
  Trash2,
  Truck,
  Undo2,
  UserCog,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { EntradaRegistro } from '../../shared/tipos';
import { api } from '../api';
import { Cargando, EnlaceLugar, EnlacePersona, Encabezado, InsigniaCondicion, MensajeError, Vacio } from '../componentes/ui';
import { useAgencias, useDirectorio } from '../datos';
import { nombreTipoRegistro } from '../nombresRegistro';
import { useSesion } from '../sesion';
import { useDatos, useDebounce } from '../util';

const ICONO: Record<string, ReactNode> = {
  creado: <CarFront className="size-4" />,
  eliminado: <Trash2 className="size-4" />,
  restaurado: <Undo2 className="size-4" />,
  salida: <Truck className="size-4" />,
  llegada: <Check className="size-4" />,
  cancelado: <Undo2 className="size-4" />,
  traspaso: <ArrowRightLeft className="size-4" />,
  editado: <Pencil className="size-4" />,
  estado: <Star className="size-4" />,
  ubicacion: <MapPin className="size-4" />,
  catalogo: <BadgePercent className="size-4" />,
  reporte: <CircleAlert className="size-4" />,
  conteo: <ListChecks className="size-4" />,
  venta: <Handshake className="size-4" />,
  lugar: <MapPinned className="size-4" />,
  personal: <UserCog className="size-4" />,
};
const COLOR: Record<string, string> = {
  creado: 'bg-exito-100 text-exito-800',
  eliminado: 'bg-red-100 text-red-700',
  restaurado: 'bg-exito-100 text-exito-800',
  salida: 'bg-violet-100 text-violet-700',
  llegada: 'bg-exito-100 text-exito-700',
  cancelado: 'bg-amber-100 text-amber-700',
  traspaso: 'bg-violet-100 text-violet-700',
  reporte: 'bg-orange-100 text-orange-700',
  ubicacion: 'bg-orange-100 text-orange-700',
  catalogo: 'bg-oro-100 text-oro-700',
  conteo: 'bg-sky-100 text-sky-700',
  venta: 'bg-amber-100 text-amber-800',
  entrega: 'bg-exito-100 text-exito-700',
  taller: 'bg-orange-100 text-orange-700',
  papeles: 'bg-slate-200 text-slate-700',
  gasto: 'bg-slate-200 text-slate-700',
  cita: 'bg-sky-100 text-sky-700',
  cotizacion: 'bg-marca-100 text-marca-700',
  llaves: 'bg-oro-100 text-oro-700',
  preparacion: 'bg-violet-100 text-violet-700',
  caseta: 'bg-red-100 text-red-700',
  dano: 'bg-red-100 text-red-700',
  solicitud: 'bg-violet-100 text-violet-700',
  lugar: 'bg-sky-100 text-sky-800',
  personal: 'bg-marca-100 text-marca-800',
};

const TIPOS = [
  { valor: '', nombre: 'Todo' },
  { valor: 'altas', nombre: 'Altas' },
  { valor: 'bajas', nombre: 'Bajas' },
  { valor: 'traslados', nombre: 'Traslados' },
  { valor: 'ventas', nombre: 'Apartados y ventas' },
  { valor: 'operacion', nombre: 'Taller, papeles y citas' },
  { valor: 'cambios', nombre: 'Cambios' },
  { valor: 'catalogo', nombre: 'Ficha del QR' },
  { valor: 'avisos', nombre: 'Avisos' },
  { valor: 'conteos', nombre: 'Conteos' },
  { valor: 'lugares', nombre: 'Agencias y lugares' },
  { valor: 'personal', nombre: 'Personal', soloAdmin: true },
];

const DIA = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' });
const NOMBRE_DIA = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', weekday: 'long', day: 'numeric', month: 'long' });
const HORA = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', hour: 'numeric', minute: '2-digit' });
const hoyMx = () => DIA.format(new Date());
const haceDias = (n: number) => DIA.format(new Date(Date.now() - n * 86_400_000));

function nombreDelDia(clave: string) {
  if (clave === hoyMx()) return 'Hoy';
  if (clave === haceDias(1)) return 'Ayer';
  const t = NOMBRE_DIA.format(new Date(`${clave}T18:00:00Z`));
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const PERIODOS = [
  { valor: '', nombre: 'Siempre' },
  { valor: 'hoy', nombre: 'Hoy' },
  { valor: '7', nombre: '7 días' },
  { valor: '30', nombre: '30 días' },
];

/** Convierte los filtros de la pantalla en los que entiende el servidor. */
function filtrosServidor(p: URLSearchParams): URLSearchParams {
  const s = new URLSearchParams();
  for (const k of ['tipo', 'agencia', 'persona', 'linea', 'q', 'carro']) {
    const v = p.get(k);
    if (v) s.set(k, v);
  }
  const periodo = p.get('periodo');
  if (periodo === 'hoy') s.set('desde', hoyMx());
  else if (periodo) s.set('desde', haceDias(Number(periodo) - 1));
  if (p.get('desde')) s.set('desde', p.get('desde')!);
  if (p.get('hasta')) s.set('hasta', p.get('hasta')!);
  return s;
}

/** Una línea del registro. conFecha: muestra el día además de la hora (cuando la lista no va agrupada por día). */
export function EntradaRegistroFila({ e, conFecha }: { e: EntradaRegistro; conFecha?: boolean }) {
  const mensaje = e.message.charAt(0).toLowerCase() + e.message.slice(1);
  return (
    <li className="flex gap-3 px-3.5 py-3">
      <span className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-full ${COLOR[e.tipo] ?? 'bg-slate-100 text-slate-600'}`} title={nombreTipoRegistro(e.tipo)}>
        {ICONO[e.tipo] ?? <History className="size-4" />}
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="text-slate-800">
          <EnlacePersona id={e.user_id} nombre={e.user_name} className="font-semibold text-slate-900" /> {mensaje}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
          {e.car_id && (
            <Link to={`/carros/${e.car_id}`} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-700 hover:bg-slate-200">
              <CarFront className="size-3.5" /> {e.car_label}
              {e.quitado ? <span className="font-normal text-red-600">(quitado)</span> : null}
            </Link>
          )}
          {e.condition && <InsigniaCondicion condicion={e.condition} />}
          {e.persona_id && (
            <span>
              Sobre <EnlacePersona id={e.persona_id} nombre={e.persona_name} className="font-semibold text-slate-700" />
            </span>
          )}
          {e.fuente === 'conteo' && (
            <Link to={`/conteo/ver/${e.id}`} className="font-semibold text-marca-700 hover:underline">
              Ver el conteo
            </Link>
          )}
          {e.fuente === 'lugar' && e.agency_id && (
            <EnlaceLugar id={e.agency_id} nombre={e.agency_name} className="font-semibold text-slate-700" />
          )}
          {e.agency_name && e.fuente === 'carro' && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3" /> {e.agency_name}
            </span>
          )}
          <span>{nombreTipoRegistro(e.tipo)}</span>
          <span className="ml-auto tabular-nums">
            {conFecha ? `${nombreDelDia(DIA.format(new Date(e.created_at)))}, ` : ''}
            {HORA.format(new Date(e.created_at))}
          </span>
        </div>
      </div>
    </li>
  );
}

export function Registro() {
  const { puede, yo } = useSesion();
  const agencias = useAgencias().filter((a) => a.kind === 'agencia' || a.kind === 'bodega');
  const personas = useDirectorio();
  const [params, setParams] = useSearchParams();
  const [texto, setTexto] = useState(params.get('q') ?? '');
  const textoDiferido = useDebounce(texto, 350);
  const admin = puede('usuarios.gestionar') || puede('usuarios.agencia');

  const poner = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    if (k === 'periodo') {
      p.delete('desde');
      p.delete('hasta');
    }
    setParams(p, { replace: true });
  };
  useEffect(() => {
    if ((params.get('q') ?? '') !== textoDiferido) poner('q', textoDiferido.trim());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [textoDiferido]);

  const filtros = filtrosServidor(params).toString();
  const { datos, error, cargando } = useDatos(() => api<{ entradas: EntradaRegistro[]; hay_mas: boolean }>(`/registro?${filtros}`), [filtros]);
  const [mas, setMas] = useState<{ entradas: EntradaRegistro[]; hay_mas: boolean } | null>(null);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [exportando, setExportando] = useState(false);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);
  useEffect(() => setMas(null), [filtros]);

  const entradas = useMemo(() => [...(datos?.entradas ?? []), ...(mas?.entradas ?? [])], [datos, mas]);
  const hayMas = mas ? mas.hay_mas : !!datos?.hay_mas;

  async function cargarMas() {
    const ultima = entradas[entradas.length - 1];
    if (!ultima) return;
    setCargandoMas(true);
    try {
      const p = new URLSearchParams(filtros);
      p.set('antes', ultima.created_at);
      const r = await api<{ entradas: EntradaRegistro[]; hay_mas: boolean }>(`/registro?${p}`);
      setMas({ entradas: [...(mas?.entradas ?? []), ...r.entradas], hay_mas: r.hay_mas });
    } catch (e) {
      setErrorAccion((e as Error).message);
    } finally {
      setCargandoMas(false);
    }
  }

  async function exportar() {
    setExportando(true);
    setErrorAccion(null);
    try {
      const { exportarRegistro } = await import('../exportar');
      const ag = agencias.find((a) => a.id === params.get('agencia'))?.name;
      await exportarRegistro(new URLSearchParams(filtros), (ag ?? 'grupo').toLowerCase().replace(/\s+/g, '-'));
    } catch (e) {
      setErrorAccion((e as Error).message);
    } finally {
      setExportando(false);
    }
  }

  // Agrupado por día
  const dias = useMemo(() => {
    const m = new Map<string, EntradaRegistro[]>();
    for (const e of entradas) {
      const k = DIA.format(new Date(e.created_at));
      m.set(k, [...(m.get(k) ?? []), e]);
    }
    return [...m.entries()];
  }, [entradas]);

  const tipo = params.get('tipo') ?? '';
  const periodo = params.get('periodo') ?? '';
  const hayFiltros = [...params.keys()].length > 0;
  const chip = (activo: boolean) =>
    `h-9 shrink-0 rounded-full px-3 text-sm font-medium ring-1 ring-inset transition ${
      activo ? 'bg-marca-800 text-white ring-marca-800' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'
    }`;

  return (
    <div className="space-y-4">
      <Encabezado
        titulo="Registro de actividad"
        subtitulo="Todo lo que pasa con los carros, los conteos de patio y el personal: quién, qué, dónde y cuándo."
        acciones={
          puede('exportar') && (
            <button className="btn-secundario" onClick={exportar} disabled={exportando || !entradas.length}>
              {exportando ? <LoaderCircle className="size-4 animate-spin" /> : <FileSpreadsheet className="size-4 text-exito-700" />}
              <span className="hidden sm:inline">Exportar a Excel</span>
              <span className="sm:hidden">Excel</span>
            </button>
          )
        }
      />

      <div className="tarjeta space-y-2.5 p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <input
            className="entrada h-11 pr-9 pl-9"
            type="search"
            placeholder="Buscar: placas, modelo, motivo, nota…"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            aria-label="Buscar en el registro"
          />
          {texto && (
            <button className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-slate-400 hover:bg-slate-100" onClick={() => setTexto('')} aria-label="Borrar búsqueda">
              <X className="size-4" />
            </button>
          )}
        </div>
        <div className="-mx-3 flex gap-1.5 overflow-x-auto px-3 [scrollbar-width:none]" role="tablist" aria-label="Qué pasó">
          {TIPOS.filter((t) => !t.soloAdmin || admin).map((t) => (
            <button key={t.valor} role="tab" aria-selected={tipo === t.valor} onClick={() => poner('tipo', t.valor)} className={chip(tipo === t.valor)}>
              {t.nombre}
            </button>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <select className="entrada h-10 py-0 text-sm" value={params.get('agencia') ?? ''} onChange={(e) => poner('agencia', e.target.value)} aria-label="Agencia">
            <option value="">Todas las agencias</option>
            {agencias.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
                {yo?.agencias.includes(a.id) ? ' (mía)' : ''}
              </option>
            ))}
          </select>
          <select className="entrada h-10 py-0 text-sm" value={params.get('persona') ?? ''} onChange={(e) => poner('persona', e.target.value)} aria-label="Persona">
            <option value="">Todas las personas</option>
            {yo && <option value={yo.id}>Yo ({yo.name})</option>}
            {personas
              .filter((p) => p.id !== yo?.id)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
          <select className="entrada h-10 py-0 text-sm" value={params.get('linea') ?? ''} onChange={(e) => poner('linea', e.target.value)} aria-label="Nuevos o seminuevos">
            <option value="">Nuevos y seminuevos</option>
            <option value="nuevo">Solo nuevos</option>
            <option value="seminuevo">Solo seminuevos</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {PERIODOS.map((p) => (
            <button key={p.valor} onClick={() => poner('periodo', p.valor)} className={chip(periodo === p.valor && !params.get('desde'))}>
              {p.nombre}
            </button>
          ))}
          <label className="flex items-center gap-1.5 text-sm text-slate-600">
            <span className="sr-only">Desde</span>
            <input type="date" className="entrada h-9 w-auto py-0 text-sm" value={params.get('desde') ?? ''} max={hoyMx()} onChange={(e) => poner('desde', e.target.value)} aria-label="Desde" />
          </label>
          <span className="text-sm text-slate-400">a</span>
          <input type="date" className="entrada h-9 w-auto py-0 text-sm" value={params.get('hasta') ?? ''} max={hoyMx()} onChange={(e) => poner('hasta', e.target.value)} aria-label="Hasta" />
          {hayFiltros && (
            <button
              className="ml-auto text-sm font-semibold text-marca-700 hover:underline"
              onClick={() => {
                setTexto('');
                setParams({}, { replace: true });
              }}
            >
              Quitar filtros
            </button>
          )}
        </div>
      </div>

      {(error || errorAccion) && <MensajeError texto={(error || errorAccion)!} />}
      {cargando && !datos ? (
        <Cargando />
      ) : !entradas.length ? (
        <Vacio icono={<History className="size-7" />} titulo="No hay nada con esos filtros" texto="Prueba con otro periodo o quita algún filtro." />
      ) : (
        <div className="space-y-4">
          {dias.map(([dia, lista]) => (
            <section key={dia}>
              <h2 className="sticky top-14 z-10 mb-1.5 flex items-center gap-2 bg-fondo/95 px-1 py-1 text-sm font-bold text-slate-700 backdrop-blur md:top-0">
                {nombreDelDia(dia)}
                <span className="rounded-full bg-slate-200 px-2 text-xs font-bold text-slate-600 tabular-nums">{lista.length}</span>
              </h2>
              <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
                {lista.map((e) => (
                  <EntradaRegistroFila key={`${e.fuente}-${e.id}`} e={e} />
                ))}
              </ul>
            </section>
          ))}
          {hayMas && (
            <button className="btn-secundario w-full" onClick={cargarMas} disabled={cargandoMas}>
              {cargandoMas && <LoaderCircle className="size-4 animate-spin" />} Ver más antiguos
            </button>
          )}
        </div>
      )}
    </div>
  );
}
