import { ArrowRight, CircleAlert, Clock, FileSpreadsheet, LoaderCircle, Truck, UserCheck } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import type { Agencia, Resumen as TResumen } from '../../shared/tipos';
import { IconoUbicacion, MapaUbicaciones } from '../componentes/Ubicaciones';
import { api } from '../api';
import { Cargando, Encabezado, MensajeError } from '../componentes/ui';
import { useSesion } from '../sesion';
import { HORAS_DEMORA } from '../../shared/reglas';
import { enlaceLugar, hace, horasDesde, useDatos } from '../util';

function Cifra({ valor, nombre, color, a }: { valor: number; nombre: string; color: string; a: string }) {
  return (
    <Link to={a} className="tarjeta block p-3.5 transition hover:border-slate-300 hover:shadow-md">
      <div className={`text-2xl font-extrabold tabular-nums ${color}`}>{valor}</div>
      <div className="text-xs font-medium text-slate-500">{nombre}</div>
    </Link>
  );
}

function Seccion({ titulo, children, extra }: { titulo: string; children: ReactNode; extra?: ReactNode }) {
  return (
    <section className="tarjeta overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <h2 className="font-semibold text-slate-900">{titulo}</h2>
        {extra}
      </div>
      {children}
    </section>
  );
}

/** Resumen de todo el grupo. Dentro de Inicio se muestra sin encabezado y filtrado a nuevos o seminuevos. */
export function Resumen({ tipo = '', incrustado = false }: { tipo?: '' | 'nuevo' | 'seminuevo'; incrustado?: boolean }) {
  const { puede } = useSesion();
  const { datos: r, error, cargando, recargar } = useDatos(() => api<TResumen>(`/resumen${tipo ? `?tipo=${tipo}` : ''}`), [tipo], 30_000);
  const qt = tipo ? `&tipo=${tipo}` : '';
  const [exportando, setExportando] = useState(false);
  const [errorExportar, setErrorExportar] = useState<string | null>(null);
  const navegar = useNavigate();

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

  if (cargando && !r) return <Cargando />;
  if (error && !r) return <MensajeError texto={error} reintentar={() => recargar()} />;
  if (!r) return null;

  const enInventario = r.total - (r.por_estado.vendido ?? 0);

  return (
    <div className="space-y-4">
      <Encabezado
        titulo={incrustado ? (tipo === 'nuevo' ? 'Nuevos del grupo' : tipo === 'seminuevo' ? 'Seminuevos del grupo' : 'Todo el grupo') : 'Resumen'}
        subtitulo="Cómo está el inventario en todas las agencias, en este momento."
        acciones={
          puede('exportar') && (
            <button className="btn-secundario" onClick={exportar} disabled={exportando}>
              {exportando ? <LoaderCircle className="size-4 animate-spin" /> : <FileSpreadsheet className="size-4 text-trebol-700" />}
              <span className="hidden sm:inline">Exportar a Excel</span>
              <span className="sm:hidden">Excel</span>
            </button>
          )
        }
      />
      {errorExportar && <MensajeError texto={errorExportar} />}

      {r.usuarios_pendientes > 0 && (
        <Link to="/personal" className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
          <UserCheck className="size-5 shrink-0" />
          <span className="flex-1">
            <b>{r.usuarios_pendientes}</b> {r.usuarios_pendientes === 1 ? 'persona espera' : 'personas esperan'} aprobación para entrar.
          </span>
          <ArrowRight className="size-4" />
        </Link>
      )}

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        <Cifra valor={enInventario} nombre="En inventario" color="text-slate-900" a={`/buscar${tipo ? `?tipo=${tipo}` : ''}`} />
        <Cifra valor={r.por_estado.disponible ?? 0} nombre="Disponibles" color="text-trebol-700" a={`/buscar?estado=disponible${qt}`} />
        <Cifra valor={r.por_estado.apartado ?? 0} nombre="Apartados" color="text-amber-700" a={`/buscar?estado=apartado${qt}`} />
        <Cifra valor={r.por_estado.taller ?? 0} nombre="En taller" color="text-orange-700" a={`/buscar?estado=taller${qt}`} />
        <Cifra valor={r.en_transito} nombre="En camino" color="text-violet-700" a={`/buscar?agencia=transito&estado=todos${qt}`} />
        <Cifra valor={r.por_estado.vendido ?? 0} nombre="Vendidos" color="text-slate-500" a={`/buscar?estado=vendido${qt}`} />
      </div>

      {/* Días en inventario: cuánto tiempo llevan los carros desde que se dieron de alta */}
      <section className="tarjeta p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="font-semibold text-slate-900">Días en inventario</h2>
          <Link to={`/buscar?agrupar=antiguedad${qt}`} className="text-sm font-semibold text-marca-700 hover:underline">
            Ver por antigüedad
          </Link>
        </div>
        {(() => {
          const a = r.antiguedad;
          const total = a.hasta30 + a.de31a60 + a.de61a90 + a.mas90 || 1;
          const tramos = [
            { n: a.hasta30, t: 'Hasta 30 días', c: 'bg-trebol-500', enlace: `/buscar?agrupar=antiguedad${qt}` },
            { n: a.de31a60, t: '31 a 60', c: 'bg-sky-500', enlace: `/buscar?agrupar=antiguedad&dias=31${qt}` },
            { n: a.de61a90, t: '61 a 90', c: 'bg-amber-500', enlace: `/buscar?agrupar=antiguedad&dias=61${qt}` },
            { n: a.mas90, t: 'Más de 90', c: 'bg-red-500', enlace: `/buscar?agrupar=antiguedad&dias=90${qt}` },
          ];
          return (
            <>
              <div className="flex h-3 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                {tramos.map((x) => (x.n ? <div key={x.t} className={x.c} style={{ width: `${(x.n / total) * 100}%` }} /> : null))}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {tramos.map((x) => (
                  <Link key={x.t} to={x.enlace} className="flex items-center gap-2 rounded-xl p-2 hover:bg-slate-50">
                    <span className={`size-2.5 shrink-0 rounded-full ${x.c}`} />
                    <span className="text-sm text-slate-600">
                      <b className="text-base text-slate-900 tabular-nums">{x.n}</b> {x.t}
                    </span>
                  </Link>
                ))}
              </div>
              {a.mas90 > 0 && (
                <p className="mt-2 text-xs text-slate-500">Los de más de 90 días conviene ofertarlos o moverlos a otra agencia donde se vendan mejor.</p>
              )}
            </>
          );
        })()}
      </section>

      {r.reportes.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-orange-200 bg-orange-50">
          <div className="flex items-center gap-2 px-4 pt-3 pb-2 text-sm font-semibold text-orange-900">
            <CircleAlert className="size-4" /> Ubicaciones en duda ({r.reportes.length})
            <span className="font-normal text-orange-800/80">· alguien avisó que el carro no está donde dice la app</span>
          </div>
          <ul className="divide-y divide-orange-200/70 border-t border-orange-200 bg-white/60">
            {r.reportes.map((a) => (
              <li key={a.id}>
                <Link to={`/carros/${a.car_id}`} className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-white">
                  <div className="min-w-0 flex-1">
                    <span className="font-medium text-slate-900">{a.car_label}</span>
                    <span className="text-slate-600">
                      {' '}
                      · la app dice {a.car_en_transito ? 'que va en camino' : (a.car_agency_name ?? '—')};{' '}
                      {a.agency_name ? (
                        <>
                          {a.created_by_name ?? 'alguien'} lo vio en <b className="text-orange-900">{a.agency_name}</b>
                        </>
                      ) : (
                        <>{a.created_by_name ?? 'alguien'} no lo encuentra</>
                      )}
                    </span>
                  </div>
                  <span className="shrink-0 text-xs text-slate-500">{hace(a.created_at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Seccion titulo="Mapa del grupo" extra={<Link to="/ubicaciones" className="text-sm font-semibold text-marca-700 hover:underline">Ver lugares →</Link>}>
        <div className="p-2">
          <MapaUbicaciones
            ubicaciones={r.por_agencia.map(
              (a) => ({ ...a, carros: a.total, disponibles: a.disponible, en_taller: a.taller, active: 1 }) as unknown as Agencia,
            )}
            alElegir={(id) => navegar(enlaceLugar(r.por_agencia.find((a) => a.id === id) ?? { id, kind: 'otro' }, tipo))}
            className="h-72 rounded-xl md:h-80"
          />
        </div>
      </Seccion>

      <div className="grid gap-4 lg:grid-cols-2">
        <Seccion titulo="Por lugar">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="px-4 py-2 font-medium">Lugar</th>
                  <th className="px-2 py-2 text-right font-medium" title="Carros físicamente en la agencia (sin vendidos)">Hay</th>
                  <th className="px-2 py-2 text-right font-medium">Disp.</th>
                  <th className="px-2 py-2 text-right font-medium">Apart.</th>
                  <th className="px-2 py-2 text-right font-medium">Taller</th>
                  <th className="px-4 py-2 text-right font-medium">Llegando</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {r.por_agencia.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <Link to={enlaceLugar(a, tipo)} className="inline-flex items-center gap-1.5 font-medium text-slate-900 hover:underline">
                        <span className={a.kind === 'taller' ? 'text-orange-600' : a.kind === 'agencia' ? 'text-marca-700' : 'text-slate-500'}>
                          <IconoUbicacion tipo={a.kind} className="size-4" />
                        </span>
                        {a.name}
                      </Link>
                    </td>
                    <td className="px-2 text-right font-bold tabular-nums">{a.total}</td>
                    <td className="px-2 text-right tabular-nums text-trebol-700">{a.disponible || '·'}</td>
                    <td className="px-2 text-right tabular-nums text-amber-700">{a.apartado || '·'}</td>
                    <td className="px-2 text-right tabular-nums text-orange-700">{a.taller || '·'}</td>
                    <td className="px-4 text-right tabular-nums text-violet-700">{a.llegando ? `+${a.llegando}` : '·'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Seccion>

        <Seccion titulo="En camino ahora" extra={<Truck className="size-4 text-violet-600" />}>
          {r.transitos.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-500">Ningún carro va en camino.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {r.transitos.map((t) => {
                const tarde = horasDesde(t.started_at) > HORAS_DEMORA;
                return (
                  <li key={t.id}>
                    <Link to={`/carros/${t.car_id}`} className="block px-4 py-3 hover:bg-slate-50">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium text-slate-900">{t.car_label}</span>
                        <span className={`flex shrink-0 items-center gap-1 text-xs ${tarde ? 'font-semibold text-amber-700' : 'text-slate-500'}`}>
                          <Clock className="size-3.5" /> {hace(t.started_at)}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-sm text-slate-600">
                        {t.from_agency_name ?? '—'} → <b className="font-semibold text-violet-800">{t.to_agency_name}</b> · {t.driver_name ?? 'sin chofer'}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Seccion>
      </div>

      <Seccion titulo="Actividad reciente">
        <ul className="divide-y divide-slate-100">
          {r.actividad.map((e) => (
            <li key={e.id}>
              <Link to={`/carros/${e.car_id}`} className="flex gap-3 px-4 py-3 text-sm hover:bg-slate-50">
                <div className="min-w-0 flex-1">
                  <p className="text-slate-800">
                    <b className="font-semibold">{e.user_name ?? 'Alguien'}</b> · <span className="font-medium text-slate-900">{e.car_label}</span>
                  </p>
                  <p className="line-clamp-2 text-slate-600">{e.message}</p>
                </div>
                <span className="shrink-0 text-xs text-slate-500">{hace(e.created_at)}</span>
              </Link>
            </li>
          ))}
          {r.actividad.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-500">Sin actividad todavía.</li>}
        </ul>
      </Seccion>
    </div>
  );
}
