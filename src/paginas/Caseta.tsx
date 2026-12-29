import { CheckCircle2, CircleX, DoorOpen, Hand, ScanLine, Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { NOMBRE_MOTIVO, type MotivoPaso } from '../../shared/control';
import type { Carro } from '../../shared/tipos';
import { api } from '../api';
import { diaCercano, diaMx, horaMx, Pestanas, useEnviar } from '../apoyo';
import { LectorQR } from '../componentes/LectorQR';
import { Campo, Cargando, Encabezado, FotoCarro, MensajeError, Vacio } from '../componentes/ui';
import { useAgencias } from '../datos';
import { useSesion } from '../sesion';
import { hace, tituloCarro, useDatos } from '../util';

interface Revision {
  id: string;
  car_id: string;
  label: string;
  color: string | null;
  plates: string | null;
  authorized: boolean;
  reason: MotivoPaso;
  outcome: 'salio' | 'detenido';
  notes: string | null;
  created_at: string;
  user_name: string | null;
}
interface PorSalir {
  car_id: string;
  label: string;
  color: string | null;
  plates: string | null;
  desde: string;
  destino: string | null;
  quien: string | null;
}
interface Paso {
  autorizado: boolean;
  motivo: MotivoPaso;
  texto: string;
  auto: { id: string; label: string; version: string | null; color: string | null; plates: string | null; stock_number: string | null; cover_photo_id: string | null };
}

/** La salida de la agencia: se escanea el auto y la app dice si puede salir. */
export function Caseta() {
  const { yo } = useSesion();
  const [p, setP] = useSearchParams();
  const agencias = useAgencias().filter((a) => (a.kind === 'agencia' || a.kind === 'bodega') && (yo?.permissions.includes('usuarios.gestionar') || yo?.agencias.includes(a.id)));
  const agencia = p.get('agencia') ?? yo?.agency_id ?? agencias[0]?.id ?? '';
  const [ver, setVer] = useState<'revisar' | 'bitacora'>('revisar');
  const [auto, setAuto] = useState<string | null>(p.get('auto'));
  const [camara, setCamara] = useState(false);
  const { datos, error, cargando, recargar } = useDatos(
    () => (agencia ? api<{ revisados: Revision[]; por_salir: PorSalir[] }>(`/caseta?agencia=${agencia}`) : Promise.resolve({ revisados: [], por_salir: [] })),
    [agencia],
    20_000,
  );
  const hoy = (datos?.revisados ?? []).filter((r) => diaMx(r.created_at) === diaMx());

  return (
    <div className="mx-auto max-w-2xl">
      <Encabezado titulo="Caseta" subtitulo="Ningún auto sale sin registro. Escanéalo y la app te dice si puede pasar." />
      {agencias.length > 1 && (
        <select className="entrada mb-4" aria-label="Agencia" value={agencia} onChange={(e) => (setAuto(null), setP({ agencia: e.target.value }, { replace: true }))}>
          {agencias.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      )}
      {auto && agencia ? (
        <Decidir
          key={auto}
          id={auto}
          agencia={agencia}
          cerrar={() => {
            setAuto(null);
            recargar(true);
          }}
        />
      ) : (
        <>
          <Pestanas
            valor={ver}
            elegir={setVer}
            opciones={[
              { valor: 'revisar', nombre: 'Revisar un auto' },
              { valor: 'bitacora', nombre: 'Lo revisado', n: datos?.revisados.length },
            ]}
          />
          {error && <MensajeError texto={error} reintentar={() => recargar()} />}
          {cargando && !datos ? (
            <Cargando />
          ) : ver === 'revisar' ? (
            <div className="space-y-5">
              {camara ? (
                <LectorQR alLeer={setAuto} />
              ) : (
                <button className="btn-primario w-full py-5 text-lg" onClick={() => setCamara(true)}>
                  <ScanLine className="size-6" /> Escanear el QR del auto
                </button>
              )}
              <Buscador elegir={setAuto} />
              <section>
                <h2 className="mb-2 font-bold text-slate-900">
                  Con permiso para salir <span className="text-sm font-semibold text-slate-400">{datos?.por_salir.length ?? 0}</span>
                </h2>
                {datos?.por_salir.length ? (
                  <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
                    {datos.por_salir.map((x) => (
                      <li key={x.car_id}>
                        <button className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50" onClick={() => setAuto(x.car_id)}>
                          <DoorOpen className="size-5 shrink-0 text-exito-600" />
                          <span className="min-w-0 flex-1">
                            <b className="block truncate text-slate-900">
                              {x.label} <span className="font-normal text-slate-500">{[x.color, x.plates].filter(Boolean).join(' · ')}</span>
                            </b>
                            <span className="block text-sm text-slate-600">
                              {x.destino ? `A ${x.destino}` : 'Prueba de manejo'} con {x.quien ?? 'alguien'}, {hace(x.desde)}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="rounded-2xl bg-slate-100 px-4 py-3 text-sm text-slate-600">Nadie ha registrado una salida que falte por pasar.</p>
                )}
              </section>
              <p className="text-sm text-slate-500">
                Hoy pasaron por caseta <b className="text-slate-800">{hoy.length}</b>; <b className="text-slate-800">{hoy.filter((r) => !r.authorized).length}</b> sin registro.
              </p>
            </div>
          ) : (
            <Bitacora lista={datos?.revisados ?? []} />
          )}
        </>
      )}
    </div>
  );
}

function Buscador({ elegir }: { elegir: (id: string) => void }) {
  const [q, setQ] = useState('');
  const [lista, setLista] = useState<Carro[] | null>(null);
  const { enviando, error, enviar } = useEnviar();
  async function buscar(e: FormEvent) {
    e.preventDefault();
    if (q.trim()) await enviar(async () => setLista(await api<Carro[]>(`/carros?estado=todos&limite=12&q=${encodeURIComponent(q.trim())}`)));
  }
  return (
    <div>
      <form onSubmit={buscar} className="flex gap-2">
        <input className="entrada" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Sin etiqueta: placas, modelo o número" aria-label="Buscar un auto" />
        <button className="btn-secundario shrink-0 px-3" aria-label="Buscar" disabled={enviando}>
          <Search className="size-4" />
        </button>
      </form>
      {error && <div className="mt-2"><MensajeError texto={error} /></div>}
      {lista && (
        <ul className="tarjeta mt-2 divide-y divide-slate-100 overflow-hidden">
          {lista.map((c) => (
            <li key={c.id}>
              <button className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-slate-50" onClick={() => elegir(c.id)}>
                <FotoCarro fotoId={c.cover_photo_id} color={c.color} className="h-10 w-14 shrink-0 rounded-lg" />
                <span className="min-w-0">
                  <b className="block truncate text-slate-900">{tituloCarro(c)}</b>
                  <span className="block truncate text-sm text-slate-500">{[c.color, c.plates ?? c.stock_number, c.delivered_at ? 'Ya entregado a su dueño' : c.agency_name].filter(Boolean).join(' · ')}</span>
                </span>
              </button>
            </li>
          ))}
          {!lista.length && <li className="px-4 py-3 text-sm text-slate-600">No hay ningún auto con esos datos.</li>}
        </ul>
      )}
    </div>
  );
}

function Decidir({ id, agencia, cerrar }: { id: string; agencia: string; cerrar: () => void }) {
  const { datos: d, error, cargando, recargar } = useDatos(() => api<Paso>(`/caseta/auto/${id}?agencia=${agencia}`), [id, agencia], 8_000);
  const { enviando, error: noGuardo, enviar } = useEnviar();
  const [autoriza, setAutoriza] = useState('');
  const [excepcion, setExcepcion] = useState(false);
  if (cargando && !d) return <Cargando />;
  if (!d)
    return (
      <div className="space-y-3">
        <MensajeError texto={error ?? 'No se encontró ese auto.'} />
        <button className="btn-secundario w-full" onClick={cerrar}>
          Revisar otro
        </button>
      </div>
    );
  async function guardar(outcome: 'salio' | 'detenido') {
    const ok = await enviar(() => api('/caseta', { body: { car_id: id, agency_id: agencia, outcome, vio: d!.autorizado, notes: outcome === 'salio' && !d!.autorizado ? autoriza : null } }));
    if (ok) cerrar();
    else recargar(true);
  }
  return (
    <div className="space-y-4">
      <section className={`rounded-3xl p-6 text-center text-white ${d.autorizado ? 'bg-exito-700' : 'bg-red-700'}`} role="status">
        {d.autorizado ? <CheckCircle2 className="mx-auto size-16" /> : <CircleX className="mx-auto size-16" />}
        <p className="mt-2 text-3xl font-extrabold">{d.autorizado ? 'Puede salir' : 'No puede salir'}</p>
        <p className="mt-2 text-base text-white">{d.texto}</p>
      </section>
      <section className="tarjeta flex items-center gap-3 p-3">
        <FotoCarro fotoId={d.auto.cover_photo_id} color={d.auto.color} className="h-16 w-24 shrink-0 rounded-xl" />
        <div className="min-w-0">
          <Link to={`/carros/${d.auto.id}`} className="block font-bold text-slate-900 hover:underline">
            {d.auto.label}
          </Link>
          <p className="text-sm text-slate-600">{[d.auto.color, d.auto.plates, d.auto.stock_number].filter(Boolean).join(' · ')}</p>
          <p className="text-sm text-slate-500">Revisa que sea este auto.</p>
        </div>
      </section>
      {noGuardo && <MensajeError texto={noGuardo} />}
      {d.autorizado ? (
        <button className="btn-primario w-full py-4 text-lg" disabled={enviando} onClick={() => guardar('salio')}>
          <DoorOpen className="size-5" /> Ya salió
        </button>
      ) : (
        <button className="btn w-full bg-red-700 py-4 text-lg text-white hover:bg-red-800" disabled={enviando} onClick={() => guardar('detenido')}>
          <Hand className="size-5" /> Lo detuve
        </button>
      )}
      {!d.autorizado &&
        (excepcion ? (
          <form
            className="tarjeta space-y-3 p-4"
            onSubmit={(e) => {
              e.preventDefault();
              guardar('salio');
            }}
          >
            <Campo etiqueta="¿Quién lo autorizó? *" ayuda="Queda en el historial del auto y se le avisa al gerente.">
              <input className="entrada" required maxLength={200} value={autoriza} onChange={(e) => setAutoriza(e.target.value)} />
            </Campo>
            <button className="btn-secundario w-full" disabled={enviando}>
              Dejarlo salir sin registro
            </button>
          </form>
        ) : (
          <button className="w-full text-sm font-semibold text-slate-600 underline" onClick={() => setExcepcion(true)}>
            Un gerente autorizó que salga así
          </button>
        ))}
      <button className="btn-secundario w-full" onClick={cerrar}>
        Revisar otro
      </button>
    </div>
  );
}

function Bitacora({ lista }: { lista: Revision[] }) {
  if (!lista.length) return <Vacio icono={<DoorOpen className="size-7" />} titulo="Nada revisado en los últimos 7 días" />;
  const dias = [...new Set(lista.map((r) => diaMx(r.created_at)))];
  return (
    <div className="space-y-5">
      {dias.map((d) => (
        <section key={d}>
          <h2 className="mb-2 text-sm font-bold text-slate-700">{diaCercano(d)}</h2>
          <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
            {lista
              .filter((r) => diaMx(r.created_at) === d)
              .map((r) => (
                <li key={r.id}>
                  <Link to={`/carros/${r.car_id}`} className="flex items-start gap-3 px-4 py-3 hover:bg-slate-50">
                    {r.authorized ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-exito-600" /> : <CircleX className="mt-0.5 size-5 shrink-0 text-red-600" />}
                    <span className="min-w-0 flex-1">
                      <b className="block truncate text-slate-900">{r.label}</b>
                      <span className="block text-sm text-slate-600">
                        {r.outcome === 'detenido' ? 'Se detuvo' : 'Salió'} · {NOMBRE_MOTIVO[r.reason]}
                        {r.notes ? ` · Lo autorizó: ${r.notes}` : ''}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-xs text-slate-500">
                      {horaMx(r.created_at)}
                      <span className="block">{r.user_name?.split(' ')[0]}</span>
                    </span>
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
