import { CircleDollarSign, Settings2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { nombreEtapa, RANGOS, type AjustesRotacion } from '../../shared/control';
import type { Condicion } from '../../shared/tipos';
import { api } from '../api';
import { Cargando, Encabezado, InsigniaCondicion, MensajeError, Vacio } from '../componentes/ui';
import { useAgencias } from '../datos';
import { useSesion } from '../sesion';
import { precio, useDatos } from '../util';
import { precioCorto } from './Ventas';

interface Auto {
  id: string;
  label: string;
  version: string | null;
  color: string | null;
  condition: Condicion;
  agency_name: string | null;
  price: number | null;
  cost: number | null;
  dias: number;
  rango: string;
  por_dia: number;
  acumulado: number;
  margen: number | null;
  etapa: string | null;
}

/** Lo que cuesta cada auto parado y qué hacer con él según cuánto lleva. */
export function Rotacion() {
  const { yo } = useSesion();
  const todas = !!yo?.permissions.includes('usuarios.gestionar');
  const agencias = useAgencias().filter((a) => (a.kind === 'agencia' || a.kind === 'bodega') && (todas || yo?.agencias.includes(a.id)));
  const [agencia, setAgencia] = useState('');
  const [linea, setLinea] = useState('');
  const [rango, setRango] = useState('');
  const { datos: d, error, cargando, recargar } = useDatos(
    () => api<{ ajustes: AjustesRotacion; puede_ajustar: boolean; autos: Auto[] }>(`/rotacion?x=1${agencia ? `&agencia=${agencia}` : ''}${linea ? `&linea=${linea}` : ''}`),
    [agencia, linea],
  );
  const autos = d?.autos ?? [];
  const lista = autos.filter((a) => !rango || a.rango === rango);
  const suma = (l: Auto[], f: (a: Auto) => number) => l.reduce((s, a) => s + f(a), 0);
  const mayor = Math.max(1, ...RANGOS.map((r) => autos.filter((a) => a.rango === r.clave).length));
  const accion = RANGOS.find((r) => r.clave === rango);
  // Un caso real de la lista, para explicar la cuenta: el que más lleva y sí tiene su costo
  const ejemplo = lista.find((a) => a.cost && a.acumulado > 0 && a.por_dia > (d?.ajustes.fijo ?? 0));
  const [ver, setVer] = useState(40);
  const sinCosto = autos.filter((a) => a.cost === null).length;
  return (
    <div className="space-y-4">
      <Encabezado
        titulo="Autos parados"
        subtitulo="Cuánto lleva cada auto sin venderse, cuánto cuesta esperar y qué hacer."
        acciones={
          d?.puede_ajustar && (
            <Link to="/configuracion" className="btn-secundario px-3" aria-label="Cambiar la tasa y los gastos">
              <Settings2 className="size-4" /> <span className="hidden sm:inline">Tasa y gastos</span>
            </Link>
          )
        }
      />
      <div className="flex flex-wrap gap-2">
        {agencias.length > 1 && (
          <select className="entrada w-auto flex-1 sm:flex-none" aria-label="Agencia" value={agencia} onChange={(e) => setAgencia(e.target.value)}>
            <option value="">{todas ? 'Todas las agencias' : 'Mis agencias'}</option>
            {agencias.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        )}
        {!yo?.area && (
          <select className="entrada w-auto flex-1 sm:flex-none" aria-label="Nuevos o seminuevos" value={linea} onChange={(e) => setLinea(e.target.value)}>
            <option value="">Nuevos y seminuevos</option>
            <option value="nuevo">Solo nuevos</option>
            <option value="seminuevo">Solo seminuevos</option>
          </select>
        )}
      </div>
      {error && <MensajeError texto={error} reintentar={() => recargar()} />}
      {cargando && !d ? (
        <Cargando />
      ) : !d ? null : !autos.length ? (
        <Vacio icono={<CircleDollarSign className="size-7" />} titulo="No hay autos por vender aquí" />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <Cifra n={String(autos.length)} t="autos por vender" />
            <Cifra n={precioCorto(suma(autos, (a) => a.por_dia))} t="cuestan juntos cada día" />
            <Cifra n={precioCorto(suma(autos, (a) => a.acumulado))} t="han costado desde que llegaron" />
          </div>
          <section className="tarjeta p-4">
            <h2 className="font-semibold text-slate-900">¿Cuánto llevan sin venderse?</h2>
            <p className="mb-3 text-sm text-slate-600">Cada barra cuenta los autos que llevan esos días en la agencia, desde que se dieron de alta. Lo ideal es que las de abajo sean cortas.</p>
            <ul className="space-y-1">
              {RANGOS.map((r) => {
                const n = autos.filter((a) => a.rango === r.clave).length;
                return (
                  <li key={r.clave}>
                    <button
                      aria-pressed={rango === r.clave}
                      onClick={() => setRango(rango === r.clave ? '' : r.clave)}
                      className={`flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-slate-50 ${rango === r.clave ? 'bg-marca-50' : ''}`}
                    >
                      <span className="w-32 shrink-0 text-slate-700">{r.nombre}</span>
                      <span className="flex min-w-0 flex-1 items-center gap-2">
                        <span className={`block h-4 rounded-r ${!rango || rango === r.clave ? 'bg-marca-600' : 'bg-marca-300'}`} style={{ width: `calc((100% - 4.5rem) * ${n / mayor})`, minWidth: n ? 3 : 0 }} />
                        <b className="text-slate-900 tabular-nums">{n} {n === 1 ? 'auto' : 'autos'}</b>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-sm text-slate-600">{accion ? <><b className="text-slate-900">Qué hacer:</b> {accion.accion}</> : 'Toca un renglón para ver esos autos y qué conviene hacer.'}</p>
          </section>
          {ejemplo && (
            <section className="tarjeta p-4 text-sm text-slate-700">
              <h2 className="mb-1 text-base font-semibold text-slate-900">¿De dónde sale el costo?</h2>
              <p className="mb-2">Mientras un auto no se vende, el dinero que costó paga intereses, y además hay gastos como lavarlo, asegurarlo y guardarlo. Por ejemplo, {ejemplo.label}:</p>
              <dl className="max-w-md divide-y divide-slate-100">
                <Renglon t={`Intereses: costó ${precio(ejemplo.cost)}, al ${d.ajustes.tasa} % al año`} n={`${precio(ejemplo.por_dia - d.ajustes.fijo)} al día`} />
                <Renglon t="Gastos fijos" n={`${precio(d.ajustes.fijo)} al día`} />
                <Renglon t="Cuesta" n={`${precio(ejemplo.por_dia)} al día`} />
                <Renglon t={`Lleva ${ejemplo.dias} ${ejemplo.dias === 1 ? 'día' : 'días'}, así que ha costado`} n={precio(ejemplo.acumulado)!} fuerte />
              </dl>
              <p className="mt-2 text-[13px] text-slate-600">
                Es un cálculo, no un cobro. {d.puede_ajustar ? 'La tasa y los gastos se cambian en «Tasa y gastos».' : 'La tasa y los gastos los pone Dirección.'}
                {d.ajustes.gracia ? ` Los nuevos no pagan intereses los primeros ${d.ajustes.gracia} días.` : ''}
                {sinCosto ? ` A ${sinCosto} ${sinCosto === 1 ? 'auto le' : 'autos les'} falta anotar cuánto costaron.` : ''}
              </p>
            </section>
          )}
          <h2 className="pt-1 font-semibold text-slate-900">{accion ? `${accion.nombre}: ${lista.length}` : 'Auto por auto, primero los que llevan más tiempo'}</h2>
          <ul className="grid gap-2 lg:grid-cols-2">
            {lista.slice(0, ver).map((a) => (
              <li key={a.id}>
                <Link to={`/carros/${a.id}`} className="tarjeta block p-3 hover:shadow-md">
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0">
                      <b className="block truncate text-slate-900">{a.label}</b>
                      <span className="flex items-center gap-1.5 text-xs text-slate-600">
                        <InsigniaCondicion condicion={a.condition} /> <span className="truncate">{a.agency_name}</span>
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <b className="block text-slate-900 tabular-nums">{a.dias} {a.dias === 1 ? 'día' : 'días'}</b>
                      {a.etapa && <span className="text-xs text-slate-600">en {nombreEtapa(a.etapa).toLowerCase()}</span>}
                    </span>
                  </span>
                  <span className="mt-2 grid grid-cols-3 gap-2 text-xs text-slate-600">
                    <Dato t="Cuesta al día" n={precio(a.por_dia)!} />
                    <Dato t="Ha costado" n={precio(a.acumulado)!} />
                    <Dato t="Ganarías hoy" n={a.margen === null ? '—' : precio(a.margen)!} rojo={a.margen !== null && a.margen < 0} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {lista.length > ver && (
            <button className="btn-secundario w-full" onClick={() => setVer(ver + 40)}>
              Ver más ({lista.length - ver})
            </button>
          )}
          <p className="text-[13px] text-slate-600">«Ganarías hoy» es el precio menos lo que costó, sus gastos y lo que lleva parado. Es antes de impuestos y comisiones.</p>
        </>
      )}
    </div>
  );
}
const Cifra = ({ n, t }: { n: string; t: string }) => (
  <div className="tarjeta p-3">
    <b className="block text-2xl text-slate-900">{n}</b>
    <span className="text-xs text-slate-600">{t}</span>
  </div>
);
const Dato = ({ t, n, rojo }: { t: string; n: string; rojo?: boolean }) => (
  <span>
    {t}
    <b className={`block text-sm tabular-nums ${rojo ? 'text-red-700' : 'text-slate-900'}`}>{n}</b>
  </span>
);
const Renglon = ({ t, n, fuerte }: { t: string; n: string; fuerte?: boolean }) => (
  <div className={`flex justify-between gap-4 py-1.5 ${fuerte ? 'font-bold text-slate-900' : ''}`}>
    <dt>{t}</dt>
    <dd className="shrink-0 text-slate-900 tabular-nums">{n}</dd>
  </div>
);
