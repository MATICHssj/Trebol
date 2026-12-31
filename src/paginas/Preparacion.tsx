import { ArrowRight, CheckCheck, Settings2, Sparkles, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { tipoMesa } from '../../shared/mesa';
import { ETAPAS, metaPreparacion, nombreEtapa, type AjustesPreparacion } from '../../shared/control';
import { api } from '../api';
import { diaCorto, Opciones, PieFormulario, useEnviar } from '../apoyo';
import { Campo, Cargando, Encabezado, FotoCarro, MensajeError, Modal, Vacio } from '../componentes/ui';
import { useAgencias } from '../datos';
import { useSesion } from '../sesion';
import { useDatos } from '../util';

export interface AutoPreparacion {
  id: string;
  label: string;
  version: string | null;
  color: string | null;
  stock_number: string | null;
  cover_photo_id: string | null;
  agency_name: string | null;
  home_agency_name: string | null;
  stage: string;
  entered_at: string;
  entered_by_name: string | null;
  empezo: string | null;
  taller_promete: string | null;
}
interface Datos {
  ajustes: AjustesPreparacion;
  puede: boolean;
  puede_ajustar: boolean;
  autos: AutoPreparacion[];
  promedios: { stage: string; n: number; dias: number }[];
  listos_90: number;
  listos_7: number;
  dias_promedio: number | null;
}
const dias = (desde: string) => Math.max(0, (Date.now() - Date.parse(desde)) / 86_400_000);
export const enDias = (n: number) => (n < 1 ? `${Math.max(1, Math.round(n * 24))} h` : `${n.toFixed(1).replace('.0', '')} ${Math.round(n * 10) === 10 ? 'día' : 'días'}`);

/** Etapas de cada seminuevo desde que llega hasta que está listo para venderse. */
export function Preparacion() {
  const { yo } = useSesion();
  const agencias = useAgencias().filter((a) => a.kind === 'agencia' || a.kind === 'bodega');
  const [agencia, setAgencia] = useState(yo && tipoMesa(yo) === 'ventas' ? (yo.agency_id ?? '') : '');
  const [mover, setMover] = useState<AutoPreparacion | null>(null);
  const { datos: d, error, cargando, recargar } = useDatos(() => api<Datos>(`/preparacion${agencia ? `?agencia=${agencia}` : ''}`), [agencia], 30_000);
  const promedio = (k: string) => d?.promedios.find((x) => x.stage === k)?.dias ?? null;
  // La etapa que más se pasa de lo planeado
  const peor = d ? [...ETAPAS].map((e) => ({ ...e, extra: (promedio(e.clave) ?? 0) - d.ajustes.dias[e.clave] })).sort((a, b) => b.extra - a.extra)[0] : null;
  const tarde = d?.autos.filter((x) => dias(x.entered_at) > d.ajustes.dias[x.stage]).length ?? 0;
  if (!yo) return null;
  return (
    <div>
      <Encabezado
        titulo="Preparación"
        subtitulo="Qué le falta a cada seminuevo para poder venderse."
        acciones={
          d?.puede_ajustar && (
            <Link to="/configuracion" className="btn-secundario px-3" aria-label="Cambiar los días de cada etapa">
              <Settings2 className="size-4" /> <span className="hidden sm:inline">Días por etapa</span>
            </Link>
          )
        }
      />
      <select className="entrada mb-4 sm:w-auto" aria-label="Agencia" value={agencia} onChange={(e) => setAgencia(e.target.value)}>
        <option value="">Todas las agencias</option>
        {agencias.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
      {error && <MensajeError texto={error} reintentar={() => recargar()} />}
      {cargando && !d ? (
        <Cargando />
      ) : (
        d && (
          <>
            <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
              <Cifra n={String(d.autos.length)} t="en preparación" />
              <Cifra n={String(tarde)} t="pasados de tiempo" alerta={tarde > 0} />
              <Cifra n={d.dias_promedio === null ? '—' : d.dias_promedio.toFixed(1)} t={`días para dejarlos listos; la meta son ${metaPreparacion(d.ajustes)}`} alerta={d.dias_promedio !== null && d.dias_promedio > metaPreparacion(d.ajustes)} />
              <Cifra n={String(d.listos_7)} t="listos esta semana" />
            </div>
            {peor && peor.extra > 0.2 && (
              <p className="mb-4 flex items-start gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-950 ring-1 ring-amber-200">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-700" />
                <span>
                  Donde más se atoran es en <b>{peor.nombre}</b>: tarda {enDias(promedio(peor.clave)!)} y la meta es {enDias(d.ajustes.dias[peor.clave])} (últimos 90 días).
                </span>
              </p>
            )}
            {!d.autos.length ? (
              <Vacio icono={<Sparkles className="size-7" />} titulo="No hay autos en preparación" texto="Un seminuevo entra aquí al darlo de alta. A uno que ya estaba lo mandas desde su ficha." />
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {ETAPAS.map((e) => {
                  const aqui = d.autos.filter((x) => x.stage === e.clave);
                  return (
                    <section key={e.clave} className="rounded-2xl bg-slate-100 p-3">
                      <div className="flex items-baseline gap-2">
                        <h2 className="font-bold text-slate-900">{e.nombre}</h2>
                        <span className="text-sm font-semibold text-slate-500">{aqui.length}</span>
                        <span className="ml-auto text-xs text-slate-600">meta {enDias(d.ajustes.dias[e.clave])}</span>
                      </div>
                      <p className="mb-2 text-xs text-slate-600">{e.detalle}</p>
                      <ul className="space-y-2">
                        {aqui.map((x) => {
                          const lleva = dias(x.entered_at);
                          const pasado = lleva > d.ajustes.dias[e.clave];
                          return (
                            <li key={x.id} className="tarjeta p-2.5">
                              <Link to={`/carros/${x.id}`} className="flex items-center gap-2.5">
                                <FotoCarro fotoId={x.cover_photo_id} color={x.color} className="h-11 w-16 shrink-0 rounded-lg" />
                                <span className="min-w-0 flex-1">
                                  <b className="block truncate text-[15px] text-slate-900">{x.label}</b>
                                  <span className="block truncate text-xs text-slate-600">
                                    {x.agency_name}
                                    {x.taller_promete ? ` · lo prometen el ${diaCorto(x.taller_promete)}` : ''}
                                  </span>
                                </span>
                                <span className={`shrink-0 rounded-lg px-2 py-1 text-xs font-bold ${pasado ? 'bg-red-100 text-red-800' : 'bg-slate-100 text-slate-700'}`}>{enDias(lleva)}</span>
                              </Link>
                              {d.puede && (
                                <button className="btn-secundario mt-2 w-full py-1.5 text-sm" onClick={() => setMover(x)}>
                                  Pasar a otra etapa <ArrowRight className="size-4" />
                                </button>
                              )}
                            </li>
                          );
                        })}
                        {!aqui.length && <li className="py-2 text-center text-sm text-slate-500">Ninguno</li>}
                      </ul>
                    </section>
                  );
                })}
              </div>
            )}
          </>
        )
      )}
      {mover && <ModalEtapa id={mover.id} auto={mover.label} actual={mover.stage} cerrar={() => setMover(null)} hecho={() => (setMover(null), recargar(true))} />}
    </div>
  );
}

const Cifra = ({ n, t, alerta }: { n: string; t: string; alerta?: boolean }) => (
  <div className="tarjeta p-3">
    <b className={`block text-2xl ${alerta ? 'text-red-700' : 'text-slate-900'}`}>{n}</b>
    <span className="text-xs text-slate-600">{t}</span>
  </div>
);

export function ModalEtapa({ id, auto, actual, cerrar, hecho }: { id: string; auto: string; actual: string | null; cerrar: () => void; hecho: () => void }) {
  const i = ETAPAS.findIndex((e) => e.clave === actual);
  const [stage, setStage] = useState(actual ? (ETAPAS[i + 1]?.clave ?? 'listo') : 'recepcion');
  const [notes, setNotes] = useState('');
  const { enviando, error, enviar } = useEnviar();
  return (
    <Modal titulo={actual ? '¿A qué etapa pasa?' : 'Mandar a preparación'} abierto cerrar={cerrar}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await enviar(() => api(`/preparacion/${id}`, { body: { stage, desde: actual, notes } }))) hecho();
        }}
      >
        <p className="text-sm text-slate-600">
          <b className="text-slate-900">{auto}</b>
          {actual ? ` está en ${nombreEtapa(actual)}.` : ': ¿en qué etapa empieza?'}
        </p>
        <Opciones
          valor={stage}
          elegir={setStage}
          columnas="grid-cols-2"
          opciones={[
            ...ETAPAS.filter((e) => e.clave !== actual).map((e) => ({ valor: e.clave, nombre: e.nombre })),
            ...(actual ? [{ valor: 'listo', nombre: <span className="inline-flex items-center gap-1.5"><CheckCheck className="size-4" /> Listo para venderse</span> }] : []),
          ]}
        />
        <Campo etiqueta="Nota (opcional)">
          <input className="entrada" maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ej. falta un cristal" />
        </Campo>
        <PieFormulario error={error} enviando={enviando} cancelar={cerrar} boton="Guardar" />
      </form>
    </Modal>
  );
}
