import { CircleCheck, CircleDashed, Play, Square, Timer, TriangleAlert } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { HORAS_LLAVES, METAS } from '../../shared/control';
import { nombreRol } from '../../shared/roles';
import { api } from '../api';
import { Opciones, PieFormulario, useEnviar } from '../apoyo';
import { Campo, Cargando, EnlacePersona, Encabezado, MensajeError, Modal } from '../componentes/ui';
import { useAgencias } from '../datos';
import { useSesion } from '../sesion';
import { hace, numero, precio, useDatos } from '../util';

interface Medida {
  n: number;
  segundos: number;
  sin_hallar: number;
}
interface Semana {
  hace: number;
  personas: number;
  traslados: number;
  revisados: number;
  con_registro: number;
}
interface Datos {
  personas: { id: string; name: string; role: string; registros: number; ultimo: string | null }[];
  semanas: Semana[];
  caseta: { revisados: number; con_registro: number | null; sin_registro: number | null; detenidos: number | null };
  conteos: { n: number; esperados: number | null; encontrados: number | null };
  sin_app: Medida | null;
  con_app: Medida | null;
  llegadas: { n: number; horas: number | null };
  llaves_afuera: number;
  valor: { busquedas_dia: number | null; costo_hora: number | null };
  puede_ajustar: boolean;
}
const pct = (a: number | null, b: number | null) => (b ? Math.round(((a ?? 0) / b) * 100) : null);
const tiempo = (s: number) => (s < 60 ? `${Math.round(s)} s` : `${Math.floor(Math.round(s) / 60)} min${Math.round(s) % 60 ? ` ${Math.round(s) % 60} s` : ''}`);
const reloj = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const DIAS_MES = 26;

/** Cuánto se usa la app y cuánto tiempo ahorra: para decidir si el piloto funcionó. */
export function Resultados() {
  const { yo } = useSesion();
  const todas = !!yo?.permissions.includes('usuarios.gestionar');
  const agencias = useAgencias().filter((a) => (a.kind === 'agencia' || a.kind === 'bodega') && (todas || yo?.agencias.includes(a.id)));
  const [agencia, setAgencia] = useState('');
  const [medir, setMedir] = useState(false);
  const { datos: d, error, cargando, recargar } = useDatos(() => api<Datos>(`/resultados${agencia ? `?agencia=${agencia}` : ''}`), [agencia]);
  const apagado = (m: string) => !!yo?.apagados.includes(m);
  const usan = d?.personas.filter((p) => p.registros > 0).length ?? 0;
  const pPersonas = d ? pct(usan, d.personas.length) : null;
  const pRegistro = d ? pct(d.caseta.con_registro, d.caseta.revisados) : null;
  const pConteo = d ? pct(d.conteos.encontrados, d.conteos.esperados) : null;
  return (
    <div className="space-y-5">
      <Encabezado
        titulo="Resultados"
        subtitulo="¿La gente usa la app y se nota? Compáralo con las metas."
        acciones={
          <button className="btn-primario" onClick={() => setMedir(true)}>
            <Timer className="size-4" /> Medir
          </button>
        }
      />
      {agencias.length > 1 && (
        <select className="entrada sm:w-auto" aria-label="Agencia" value={agencia} onChange={(e) => setAgencia(e.target.value)}>
          <option value="">{todas ? 'Todas las agencias' : 'Mis agencias'}</option>
          {agencias.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      )}
      {error && <MensajeError texto={error} reintentar={() => recargar()} />}
      {cargando && !d ? (
        <Cargando />
      ) : (
        d && (
          <>
            <div className="grid gap-2 sm:grid-cols-2">
              <Meta titulo="Salidas con registro" valor={pRegistro} meta={METAS.registro} nota={d.caseta.revisados ? `${d.caseta.con_registro} de ${d.caseta.revisados} que revisó la caseta en 30 días` : 'Falta que la caseta revise salidas'} />
              <Meta titulo="Personal que la usa" valor={pPersonas} meta={METAS.personas} nota={`${usan} de ${d.personas.length} registraron algo en 7 días`} />
              <Meta titulo="Autos encontrados al contar" valor={pConteo} meta={METAS.conteo} nota={d.conteos.n ? `${d.conteos.encontrados} de ${d.conteos.esperados} en ${d.conteos.n === 1 ? 'el conteo' : `los ${d.conteos.n} conteos`} de 30 días` : 'Falta hacer un conteo de patio este mes'} />
              <Meta
                titulo="Tiempo para encontrar un auto"
                valor={d.con_app ? d.con_app.segundos / 60 : null}
                texto={d.con_app ? tiempo(d.con_app.segundos) : null}
                meta={METAS.minutos}
                menos
                metaTexto={`menos de ${METAS.minutos} min`}
                nota={d.con_app ? `Promedio de ${d.con_app.n} búsquedas con la app` : 'Falta medir búsquedas con la app'}
              />
            </div>

            <Ahorro d={d} medir={() => setMedir(true)} hecho={() => recargar(true)} />

            <div className="grid gap-4 lg:grid-cols-2">
              <Columnas titulo="Personas que usan la app, por semana" semanas={d.semanas} valor={(s) => s.personas} />
              {!apagado('caseta') && <Columnas titulo="% de salidas con registro, por semana" semanas={d.semanas} valor={(s) => pct(s.con_registro, s.revisados)} tope={100} sufijo=" %" />}
            </div>

            <section className="tarjeta divide-y divide-slate-100 text-sm">
              <Renglon t="Un traslado tarda en confirmarse" n={d.llegadas.horas === null ? '—' : `${d.llegadas.horas.toFixed(1)} h`} />
              <Renglon t="Autos que la caseta detuvo este mes" n={String(d.caseta.detenidos ?? 0)} />
              <Renglon t={<Link className="underline" to="/llaves">Llaves que llevan más de {HORAS_LLAVES} horas afuera</Link>} n={String(d.llaves_afuera)} />
            </section>

            <section>
              <h2 className="mb-2 font-bold text-slate-900">Quién la usa y a quién hay que ayudar</h2>
              <ul className="tarjeta divide-y divide-slate-100">
                {[...d.personas].sort((a, b) => a.registros - b.registros).map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                    <span className="min-w-0 flex-1">
                      <EnlacePersona id={p.id} nombre={p.name} className="font-semibold text-slate-900" />
                      <span className="block truncate text-xs text-slate-600">{nombreRol(p.role)}</span>
                    </span>
                    <span className="text-right">
                      <b className={p.registros ? 'text-slate-900' : 'text-red-700'}>{p.registros ? `${p.registros} esta semana` : 'Nada esta semana'}</b>
                      <span className="block text-xs text-slate-600">{p.ultimo ? `último: ${hace(p.ultimo)}` : 'nunca ha registrado nada'}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )
      )}
      {medir && <Medir agencias={agencias} inicial={agencia || yo?.agency_id || ''} cerrar={() => setMedir(false)} hecho={() => (setMedir(false), recargar(true))} />}
    </div>
  );
}

const Renglon = ({ t, n }: { t: ReactNode; n: string }) => (
  <p className="flex justify-between gap-3 px-4 py-2.5 text-slate-700">
    <span>{t}</span> <b className="text-slate-900">{n}</b>
  </p>
);

function Meta({ titulo, valor, texto, meta, metaTexto, menos, nota }: { titulo: string; valor: number | null; texto?: string | null; meta: number; metaTexto?: string; menos?: boolean; nota: string }) {
  const bien = valor !== null && (menos ? valor <= meta : valor >= meta);
  return (
    <div className="tarjeta p-4">
      <h2 className="text-sm font-semibold text-slate-700">{titulo}</h2>
      <p className="mt-1 text-3xl font-bold text-slate-900">{valor === null ? '—' : (texto ?? `${valor} %`)}</p>
      <p className={`mt-1 flex items-center gap-1.5 text-sm font-semibold ${valor === null ? 'text-slate-600' : bien ? 'text-exito-700' : 'text-red-700'}`}>
        {valor === null ? <CircleDashed className="size-4" /> : bien ? <CircleCheck className="size-4" /> : <TriangleAlert className="size-4" />}
        {valor === null ? 'Sin medir' : bien ? 'Cumple' : 'Falta'} · meta: {metaTexto ?? `${meta} %`}
      </p>
      <p className="mt-1 text-xs text-slate-600">{nota}</p>
    </div>
  );
}

function Ahorro({ d, medir, hecho }: { d: Datos; medir: () => void; hecho: () => void }) {
  const [editar, setEditar] = useState(false);
  const [f, setF] = useState({ busquedas_dia: '', costo_hora: '' });
  const { enviando, error, enviar } = useEnviar();
  const { busquedas_dia: n, costo_hora: hora } = d.valor;
  const ahorra = d.sin_app && d.con_app ? d.sin_app.segundos - d.con_app.segundos : null;
  const horas = ahorra !== null && n ? (ahorra * n * DIAS_MES) / 3600 : null;
  const abrir = () => (setF({ busquedas_dia: String(n ?? ''), costo_hora: String(hora ?? '') }), setEditar(true));
  return (
    <section className="rounded-3xl bg-marca-900 p-5 text-white">
      <h2 className="font-semibold">Lo que ahorra buscando autos</h2>
      {ahorra === null ? (
        <>
          <p className="mt-1 text-sm text-white/85">
            Falta medir {!d.sin_app && !d.con_app ? 'cuánto se tardan sin la app y con ella' : d.sin_app ? 'cuánto se tardan con la app' : 'cuánto se tardaban sin la app'}. Con unas 10 búsquedas de cada una ya se puede comparar.
          </p>
          <button className="btn mt-3 bg-white text-marca-900" onClick={medir}>
            <Timer className="size-4" /> Medir una búsqueda
          </button>
        </>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <p>
              <span className="block text-xs text-white/80">Sin la app</span>
              <b className="text-xl">{tiempo(d.sin_app!.segundos)}</b>
              <span className="block text-xs text-white/80">{d.sin_app!.n} búsquedas</span>
            </p>
            <p>
              <span className="block text-xs text-white/80">Con la app</span>
              <b className="text-xl">{tiempo(d.con_app!.segundos)}</b>
              <span className="block text-xs text-white/80">{d.con_app!.n} búsquedas</span>
            </p>
          </div>
          {horas !== null && (
            <p className="mt-3 border-t border-white/20 pt-3 text-lg font-bold">
              {horas < 0 ? 'Todavía no ahorra tiempo' : `${numero(Math.round(horas))} horas al mes${hora ? `, unos ${precio(Math.round((horas * hora) / 100) * 100)} en sueldos` : ''}`}
            </p>
          )}
          <p className="mt-1 text-xs text-white/80">
            {n ? `Con ${n} búsquedas al día${hora ? `, ${precio(hora)} por hora de trabajo` : ''} y ${DIAS_MES} días al mes. No cuenta las ventas que se pierden mientras el cliente espera.` : 'Falta anotar cuántas veces al día se busca un auto.'}
          </p>
        </>
      )}
      {d.puede_ajustar && (
        <button className="mt-3 text-sm font-semibold text-oro-300 underline" onClick={abrir}>
          Cambiar búsquedas al día y costo por hora
        </button>
      )}
      <Modal titulo="Para calcular el ahorro" abierto={editar} cerrar={() => setEditar(false)}>
        <form
          className="space-y-3 text-slate-900"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await enviar(() => api('/ajustes/valor', { method: 'PUT', body: f }))) {
              setEditar(false);
              hecho();
            }
          }}
        >
          <Campo etiqueta="Veces al día que alguien busca un auto" ayuda="Suma todas las agencias que uses para comparar.">
            <input className="entrada" inputMode="numeric" required value={f.busquedas_dia} onChange={(e) => setF({ ...f, busquedas_dia: e.target.value })} />
          </Campo>
          <Campo etiqueta="Costo de una hora de trabajo, en pesos">
            <input className="entrada" inputMode="decimal" required value={f.costo_hora} onChange={(e) => setF({ ...f, costo_hora: e.target.value })} />
          </Campo>
          <PieFormulario error={error} enviando={enviando} cancelar={() => setEditar(false)} boton="Guardar" />
        </form>
      </Modal>
    </section>
  );
}

/** Una sola serie por semana: sin leyenda; el dato de cada columna sale arriba al tocarla. */
function Columnas({ titulo, semanas, valor, tope, sufijo = '' }: { titulo: string; semanas: Semana[]; valor: (s: Semana) => number | null; tope?: number; sufijo?: string }) {
  const [sobre, setSobre] = useState<number | null>(null);
  const max = tope ?? Math.max(4, ...semanas.map((s) => valor(s) ?? 0));
  const ver = semanas[sobre ?? semanas.length - 1];
  const nombre = (s: Semana) => (s.hace === 0 ? 'Últimos 7 días' : s.hace === 1 ? 'La semana anterior' : `Hace ${s.hace} semanas`);
  const v = valor(ver);
  return (
    <section className="tarjeta p-4">
      <h2 className="font-semibold text-slate-900">{titulo}</h2>
      <p className="mb-3 text-sm text-slate-600" role="status">
        {nombre(ver)}: <b className="text-slate-900">{v === null ? 'sin datos' : `${v}${sufijo}`}</b>
      </p>
      <ul className="flex border-b border-slate-300" onMouseLeave={() => setSobre(null)}>
        {semanas.map((s, i) => (
          <li key={s.hace} className="flex-1">
            <button type="button" className="flex h-32 w-full items-end justify-center" aria-label={`${nombre(s)}: ${valor(s) ?? 'sin datos'}${valor(s) === null ? '' : sufijo}`} onMouseEnter={() => setSobre(i)} onFocus={() => setSobre(i)} onClick={() => setSobre(i)}>
              <span className={`block w-full max-w-6 rounded-t ${sobre === null || sobre === i ? 'bg-marca-600' : 'bg-marca-300'}`} style={{ height: `${((valor(s) ?? 0) / max) * 100}%` }} />
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-1 flex justify-between text-[11px] text-slate-600">
        <span>hace 7 semanas</span>
        <span>hoy</span>
      </div>
    </section>
  );
}

function Medir({ agencias, inicial, cerrar, hecho }: { agencias: { id: string; name: string }[]; inicial: string; cerrar: () => void; hecho: () => void }) {
  const [agencia, setAgencia] = useState(inicial);
  const [con, setCon] = useState<'sin' | 'con'>('sin');
  const [inicio, setInicio] = useState<number | null>(null);
  const [seg, setSeg] = useState(0);
  const [min, setMin] = useState('');
  const [hallo, setHallo] = useState(true);
  const { enviando, error, enviar } = useEnviar();
  useEffect(() => {
    if (inicio === null) return;
    const t = setInterval(() => setSeg(Math.round((Date.now() - inicio) / 1000)), 250);
    return () => clearInterval(t);
  }, [inicio]);
  const segundos = min ? Math.round(Number(min.replace(',', '.')) * 60) : seg;
  return (
    <Modal titulo="¿Cuánto tardan en encontrar un auto?" abierto cerrar={cerrar}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await enviar(() => api('/busquedas', { body: { agency_id: agencia, with_app: con === 'con', seconds: segundos, found: hallo } }))) hecho();
        }}
      >
        <p className="text-sm text-slate-600">Pide a alguien que encuentre un auto con sus llaves. Mide primero sin la app, como lo hacen hoy, y después con ella.</p>
        {agencias.length > 1 && (
          <select className="entrada" aria-label="Agencia" value={agencia} onChange={(e) => setAgencia(e.target.value)}>
            {agencias.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        )}
        <Opciones valor={con} elegir={setCon} columnas="grid-cols-2" opciones={[{ valor: 'sin', nombre: 'Sin la app' }, { valor: 'con', nombre: 'Con la app' }]} />
        <div className="rounded-2xl bg-slate-100 p-4 text-center">
          <p className="text-4xl font-bold text-slate-900 tabular-nums">{reloj(seg)}</p>
          <button
            type="button"
            className={`${inicio === null ? 'btn-primario' : 'btn bg-red-700 text-white'} mt-3 w-full`}
            onClick={() => {
              if (inicio === null) {
                setSeg(0);
                setMin('');
                setInicio(Date.now());
              } else setInicio(null);
            }}
          >
            {inicio === null ? <Play className="size-4" /> : <Square className="size-4" />} {inicio === null ? 'Empezar a buscar' : 'Lo encontró: parar'}
          </button>
        </div>
        <Campo etiqueta="O anota los minutos">
          <input className="entrada" inputMode="decimal" disabled={inicio !== null} value={min} onChange={(e) => setMin(e.target.value)} placeholder="Ej. 12" />
        </Campo>
        <label className="flex items-center gap-2 text-sm text-slate-800">
          <input type="checkbox" className="size-4" checked={!hallo} onChange={(e) => setHallo(!e.target.checked)} /> Se rindió: no lo encontró
        </label>
        <PieFormulario error={error} enviando={enviando} cancelar={cerrar} boton="Guardar" desactivado={inicio !== null || !(segundos > 0)} />
      </form>
    </Modal>
  );
}
