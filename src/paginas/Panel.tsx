import { ChartColumn, ChevronRight, ClipboardList, FileSpreadsheet, History, ListChecks, LoaderCircle, Lock, MapPinOff, MapPinned, MoonStar, ShieldCheck, UserCheck, Users, Settings2, TrendingUp } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { api } from '../api';
import { Cargando, Encabezado, MensajeError } from '../componentes/ui';
import { useSesion } from '../sesion';
import { diasDesde, enlaceLugar, hace, useDatos } from '../util';
import { InsigniaRol } from './Usuarios';

interface DatosPanel {
  alcance: { todas: boolean; puesto: string; linea: string | null; agencias: string[] };
  cifras: Record<string, number>;
  equipo: {
    id: string;
    name: string;
    phone: string | null;
    status: string;
    role: string;
    puesto: string;
    area: string | null;
    agencias: string[];
    agencias_nombres: string | null;
    a_cargo: boolean;
    motivo_no: string | null;
    last_login_at: string | null;
    ultima_actividad: string | null;
    act: { altas: number; traslados: number; ventas: number; conteos: number; avisos: number };
  }[];
  lugares: { id: string; name: string; kind: string; active: number; lat: number | null; carros: number; personas: number; ultimo_conteo: string | null; avisos: number }[];
}

function Cifra({ n, nombre, a, color = 'text-slate-900' }: { n: number | undefined; nombre: string; a: string; color?: string }) {
  return (
    <Link to={a} className="rounded-2xl bg-white p-3 ring-1 ring-slate-200 transition hover:shadow-sm">
      <div className={`text-2xl font-extrabold tabular-nums ${color}`}>{n ?? 0}</div>
      <div className="text-xs font-medium text-slate-500">{nombre}</div>
    </Link>
  );
}

function Acceso({ a, icono, titulo, texto, onClick }: { a?: string; icono: ReactNode; titulo: string; texto: string; onClick?: () => void }) {
  const contenido = (
    <>
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-marca-50 text-marca-700">{icono}</span>
      <span className="min-w-0 flex-1">
        <b className="block text-[15px] text-slate-900">{titulo}</b>
        <span className="block text-[13px] text-slate-600">{texto}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-slate-400" />
    </>
  );
  const clase = 'flex min-w-0 items-center gap-3 rounded-2xl bg-white p-3.5 text-left ring-1 ring-slate-200 transition hover:shadow-sm';
  return a ? (
    <Link to={a} className={clase}>
      {contenido}
    </Link>
  ) : (
    <button onClick={onClick} className={clase}>
      {contenido}
    </button>
  );
}

/** Panel de administración: alcance, pendientes, equipo con su actividad, agencias y accesos a todo lo que administra. */
export function Panel() {
  const { yo, puede, usa } = useSesion();
  const { datos: d, error, cargando, recargar } = useDatos(() => api<DatosPanel>('/panel'), [], 60_000);
  const [filtroAg, setFiltroAg] = useState('');
  const [soloMios, setSoloMios] = useState(false);
  const [exportando, setExportando] = useState(false);
  const [errorExportar, setErrorExportar] = useState<string | null>(null);

  if (cargando && !d) return <Cargando />;
  if (error && !d) return <MensajeError texto={error} reintentar={() => recargar()} />;
  if (!d || !yo) return null;

  async function exportar() {
    setExportando(true);
    setErrorExportar(null);
    try {
      const { exportarExcel } = await import('../exportar');
      await exportarExcel();
    } catch (e) {
      setErrorExportar((e as Error).message);
    } finally {
      setExportando(false);
    }
  }

  const k = d.cifras;
  const alcance = d.alcance.todas
    ? 'todo el grupo'
    : d.alcance.agencias.length
      ? d.alcance.agencias.join(', ')
      : 'ninguna agencia todavía';
  const equipo = d.equipo.filter((e) => (!filtroAg || e.agencias.includes(filtroAg)) && (!soloMios || e.a_cargo));
  const agenciasEquipo = d.lugares.filter((l) => l.active && (l.kind === 'agencia' || l.kind === 'bodega'));

  return (
    <div className="space-y-6">
      <Encabezado
        titulo="Panel de administración"
        subtitulo={
          <>
            Eres <b className="text-slate-700">{d.alcance.puesto}</b>
            {d.alcance.linea ? ` (${d.alcance.linea.toLowerCase()})` : ''} y administras {alcance}. Puedes cambiar a quien tenga un puesto más bajo que el tuyo
            {d.alcance.linea ? ` y sea de ${d.alcance.linea.toLowerCase()}` : ''}.
          </>
        }
      />

      {/* Cifras */}
      <section className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
        <Cifra n={k.a_cargo} nombre="Personas a tu cargo" a="/personal" />
        <Cifra n={k.por_aprobar} nombre="Cuentas por aprobar" a="/personal" color={k.por_aprobar ? 'text-amber-700' : 'text-slate-900'} />
        <Cifra n={k.carros} nombre="Carros en inventario" a="/buscar" />
        <Cifra n={k.apartados} nombre="Apartados" a="/buscar?estado=apartado" color="text-amber-700" />
        <Cifra n={k.vendidos_mes} nombre="Vendidos este mes" a="/buscar?estado=vendido" color="text-exito-700" />
        <Cifra n={k.avisos} nombre="Ubicaciones en duda" a="/buscar?agencia=revisar" color={k.avisos ? 'text-orange-700' : 'text-slate-900'} />
        <Cifra n={k.demorados} nombre="Traslados demorados" a="/movimientos?estado=transito" color={k.demorados ? 'text-red-700' : 'text-slate-900'} />
        <Cifra n={d.lugares.filter((l) => l.active).length} nombre="Lugares" a="/ubicaciones" />
      </section>

      {/* Accesos */}
      <section>
        <h2 className="mb-2 font-bold text-slate-900">Administrar</h2>
        <div className="grid gap-2 md:grid-cols-2">
          <Acceso a="/personal" icono={<Users className="size-5" />} titulo="Personal y puestos" texto="Aprobar cuentas, dar puestos, línea, agencias y permisos." />
          <Acceso a="/permisos" icono={<ShieldCheck className="size-5" />} titulo="¿Quién puede hacer qué?" texto="Lo que puede cada puesto, las reglas y quién tiene permisos especiales." />
          <Acceso
            a="/ubicaciones"
            icono={<MapPinned className="size-5" />}
            titulo="Agencias, bodegas y talleres"
            texto={puede('agencias.gestionar') ? 'Agregar, ponerlas en el mapa, editar, desactivar o eliminar.' : 'Ver en el mapa y cómo llegar.'}
          />
          <Acceso a="/actividad" icono={<History className="size-5" />} titulo="Registro de actividad" texto="Quién hizo qué, dónde y cuándo; con filtros y Excel." />
          <Acceso a="/altas-bajas" icono={<ClipboardList className="size-5" />} titulo="Altas y bajas" texto="Quién da de alta y quién quita carros, y por qué." />
          <Acceso a="/conteo/mia" icono={<ListChecks className="size-5" />} titulo="Conteo de patio" texto="Pasar lista y ver los conteos de cada agencia." />
          {usa('ventas') && puede('ventas.reporte') && <Acceso a="/ventas" icono={<ChartColumn className="size-5" />} titulo="Reporte de ventas" texto="Por mes, agencia y asesor, con la ganancia y los días que tardan." />}
          {usa('resultados') && <Acceso a="/resultados" icono={<TrendingUp className="size-5" />} titulo="Resultados" texto="Cuánto se usa la app, metas y tiempo que ahorra." />}
          {puede('usuarios.gestionar') && <Acceso a="/configuracion" icono={<Settings2 className="size-5" />} titulo="Configuración" texto="Prender o apagar partes de la app y ajustar sus números." />}
          {usa('guardias') && <Acceso a="/guardias" icono={<MoonStar className="size-5" />} titulo="Guardias" texto="Quién abre, quién cierra y quién se queda el fin de semana." />}
          {puede('exportar') && (
            <Acceso
              onClick={exportar}
              icono={exportando ? <LoaderCircle className="size-5 animate-spin" /> : <FileSpreadsheet className="size-5" />}
              titulo="Exportar a Excel"
              texto="Inventario completo y bitácora de traslados."
            />
          )}
        </div>
        {errorExportar && (
          <div className="mt-2">
            <MensajeError texto={errorExportar} />
          </div>
        )}
      </section>

      {/* Equipo */}
      <section>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-slate-900">Tu equipo · últimos 30 días</h2>
          <div className="flex flex-wrap items-center gap-2">
            <select className="entrada h-9 w-auto py-0 text-sm" value={filtroAg} onChange={(e) => setFiltroAg(e.target.value)} aria-label="Agencia">
              <option value="">Todas las agencias</option>
              {agenciasEquipo.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" className="size-4 accent-marca-700" checked={soloMios} onChange={(e) => setSoloMios(e.target.checked)} /> Solo a mi cargo
            </label>
          </div>
        </div>
        <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
          {equipo.map((e) => (
            <li key={e.id}>
              <Link to={`/personas/${e.id}`} className="flex items-center gap-3 px-3.5 py-3 hover:bg-slate-50">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="truncate font-semibold text-slate-900">{e.name}</span>
                    {e.id === yo.id && <span className="text-xs text-slate-500">(tú)</span>}
                    <InsigniaRol rol={e.role} linea={e.area} />
                    {e.status === 'pendiente' && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">Por aprobar</span>}
                  </div>
                  <div className="truncate text-xs text-slate-500">
                    {e.agencias_nombres ?? 'Sin agencia'} ·{' '}
                    {e.ultima_actividad ? `activo ${hace(e.ultima_actividad)}` : e.last_login_at ? `entró ${hace(e.last_login_at)}` : 'sin actividad reciente'}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1 text-[11px] font-semibold">
                    {[
                      [e.act.ventas, 'ventas', 'bg-exito-100 text-exito-800'],
                      [e.act.altas, 'altas', 'bg-marca-100 text-marca-800'],
                      [e.act.traslados, 'traslados', 'bg-violet-100 text-violet-800'],
                      [e.act.conteos, 'conteos', 'bg-sky-100 text-sky-800'],
                      [e.act.avisos, 'avisos', 'bg-orange-100 text-orange-800'],
                    ]
                      .filter(([n]) => (n as number) > 0)
                      .map(([n, t, c]) => (
                        <span key={t as string} className={`rounded-full px-2 py-0.5 tabular-nums ${c}`}>
                          {n} {t}
                        </span>
                      ))}
                  </div>
                </div>
                {!e.a_cargo && e.id !== yo.id && (
                  <span title={e.motivo_no ?? ''}>
                    <Lock className="size-4 shrink-0 text-slate-300" aria-label="No está a tu cargo" />
                  </span>
                )}
                <ChevronRight className="size-4 shrink-0 text-slate-400" />
              </Link>
            </li>
          ))}
          {!equipo.length && <li className="p-4 text-sm text-slate-500">No hay nadie con esos filtros.</li>}
        </ul>
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
          <Lock className="size-3.5" /> = lo ves, pero no está a tu cargo (puesto igual o más alto, u otra línea).
        </p>
      </section>

      {/* Lugares */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-bold text-slate-900">Agencias y lugares</h2>
          {puede('agencias.gestionar') && (
            <Link to="/ubicaciones/nueva" className="text-sm font-semibold text-marca-700 hover:underline">
              Agregar lugar
            </Link>
          )}
        </div>
        <div className="grid gap-2 md:grid-cols-2">
          {d.lugares.map((l) => {
            const dias = l.ultimo_conteo ? diasDesde(l.ultimo_conteo) : null;
            const sinConteo = (l.kind === 'agencia' || l.kind === 'bodega') && l.carros > 0 && (dias === null || dias >= 7);
            return (
              <div key={l.id} className={`min-w-0 rounded-2xl bg-white p-3.5 ring-1 ring-slate-200 ${l.active ? '' : 'opacity-60'}`}>
                <div className="flex items-start justify-between gap-2">
                  <Link to={enlaceLugar(l)} className="min-w-0">
                    <b className="block truncate text-slate-900 hover:underline">{l.name}</b>
                    <span className="text-xs text-slate-500 capitalize">{l.active ? l.kind : `${l.kind} · desactivado`}</span>
                  </Link>
                  {puede('agencias.gestionar') && (
                    <Link to={`/ubicaciones/${l.id}/editar`} className="shrink-0 text-sm font-semibold text-marca-700 hover:underline">
                      Editar
                    </Link>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">{l.carros} carros</span>
                  {(l.kind === 'agencia' || l.kind === 'bodega') && <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">{l.personas} personas</span>}
                  {l.avisos > 0 && <span className="rounded-full bg-orange-100 px-2 py-0.5 font-semibold text-orange-800">{l.avisos} en duda</span>}
                  {sinConteo && (
                    <Link to={`/conteo/${l.id}`} className="rounded-full bg-sky-100 px-2 py-0.5 font-semibold text-sky-800">
                      {dias === null ? 'Sin conteo de patio' : `Conteo hace ${dias} días`}
                    </Link>
                  )}
                  {l.lat === null && (
                    <Link to={puede('agencias.gestionar') ? `/ubicaciones/${l.id}/editar` : '/ubicaciones'} className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">
                      <MapPinOff className="size-3" /> Sin ubicación en el mapa
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {k.por_aprobar > 0 && (
        <Link to="/personal" className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
          <UserCheck className="size-5 shrink-0" />
          <span className="flex-1">
            <b>{k.por_aprobar}</b> {k.por_aprobar === 1 ? 'persona espera' : 'personas esperan'} que apruebes su cuenta.
          </span>
          <ChevronRight className="size-4" />
        </Link>
      )}
    </div>
  );
}
