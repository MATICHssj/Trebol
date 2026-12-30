// «Mi panel»: lo primero que ve cada quien al entrar. Una pantalla por tipo de trabajo; en la computadora se trabaja desde aquí y en
// el celular se revisa rápido. Lo que trae cada una lo decide el servidor (worker/rutas/mesa.ts).
import { AlertTriangle, ScanLine, Search, Target } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { cerrada, ETAPAS_CLIENTE, type Prospecto } from '../../shared/clientes';
import { nombreEtapa } from '../../shared/control';
import type { AutoMesa, Mesa as DatosMesa, MesaAvaluos, MesaGerencia, MesaPatio, MesaVentas, MesVenta, PasoMesa, PersonaMesa } from '../../shared/mesa';
import type { Avaluo, Cita } from '../../shared/tipos';
import { api } from '../api';
import { Contacto, diaBreve, diaMx, horaMx, PieFormulario, useEnviar } from '../apoyo';
import { accionesNuevas } from '../componentes/BarraTrabajo';
import { Embudo } from '../componentes/Embudo';
import { Pendientes } from '../componentes/Pendientes';
import { Campo, Cargando, FotoCarro, MensajeError, Modal } from '../componentes/ui';
import { GRUPO } from '../grupo';
import { useSesion } from '../sesion';
import { hace, numero, precio, tituloCarro, useDatos } from '../util';
import { PrimerosPasos } from './Ayuda';
import { Caseta } from './Caseta';

export function Mesa() {
  const { yo } = useSesion();
  const { datos: d, error, cargando, recargar } = useDatos(() => api<DatosMesa>('/mesa'), [], 30_000);
  if (cargando && !d) return <Cargando />;
  if (!d) return <MensajeError texto={error ?? 'No se pudo abrir tu panel.'} reintentar={() => recargar()} />;
  if (d.tipo === 'vigilancia') return <Caseta />;
  const lugar = d.tipo === 'gerencia' ? (d.alcance.todas ? 'Todas las agencias' : d.alcance.agencias.map((a) => a.name).join(', ')) : (yo?.agency_name ?? 'Sin agencia asignada');
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Hola, {yo?.name.split(' ')[0]}</h1>
          <p className="text-sm text-slate-600">
            {[d.tipo === 'gerencia' && d.alcance.linea ? d.alcance.linea : null, lugar].filter(Boolean).join(' · ')}
          </p>
        </div>
        <Acciones />
      </header>
      {error && <MensajeError texto={error} reintentar={() => recargar()} />}
      {d.tipo === 'ventas' && <DeVentas d={d} recargar={() => recargar(true)} />}
      {d.tipo === 'avaluos' && <DeAvaluos d={d} />}
      {d.tipo === 'patio' && <DePatio d={d} />}
      {d.tipo === 'gerencia' && <DeGerencia d={d} recargar={() => recargar(true)} />}
    </div>
  );
}

/** En el celular, lo que se puede empezar desde aquí (en la computadora está en la barra de arriba). */
function Acciones() {
  const { yo } = useSesion();
  if (!yo) return null;
  const clase = 'inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 ring-1 ring-slate-200';
  return (
    <div className="-mx-4 flex w-screen gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:hidden">
      <Link to="/buscar" className={clase}>
        <Search className="size-4 text-marca-700" /> Buscar auto
      </Link>
      <Link to="/escanear" className={clase}>
        <ScanLine className="size-4 text-marca-700" /> Escanear
      </Link>
      {accionesNuevas(yo).map((x) => (
        <Link key={x.a} to={x.a} className={clase}>
          <span className="text-marca-700">{x.icono}</span> {x.nombre} {x.nombre === 'Cliente' || x.nombre === 'Auto' || x.nombre === 'Avalúo' ? 'nuevo' : 'nueva'}
        </Link>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Piezas

function Cifra({ nombre, valor, detalle, a, alerta }: { nombre: string; valor: ReactNode; detalle?: ReactNode; a?: string; alerta?: boolean }) {
  const dentro = (
    <>
      <span className="block text-sm font-medium text-slate-600">{nombre}</span>
      <span className="mt-0.5 block text-2xl font-extrabold text-slate-900 tabular-nums md:text-3xl">{valor}</span>
      {detalle && (
        <span className={`mt-0.5 flex items-center gap-1 text-[13px] ${alerta ? 'font-semibold text-red-700' : 'text-slate-500'}`}>
          {alerta && <AlertTriangle className="size-3.5 shrink-0" />} {detalle}
        </span>
      )}
    </>
  );
  return a ? (
    <Link to={a} className="tarjeta block p-3.5 transition hover:border-marca-300 md:p-4">
      {dentro}
    </Link>
  ) : (
    <div className="tarjeta p-3.5 md:p-4">{dentro}</div>
  );
}
const Cifras = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 gap-2.5 md:gap-3 lg:grid-cols-4">{children}</div>;

function Bloque({ titulo, n, a, ver = 'Ver todo', children }: { titulo: string; n?: number; a?: string; ver?: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 flex items-baseline gap-2 font-bold text-slate-900">
        {titulo} {n !== undefined && <span className="text-sm font-semibold text-slate-500 tabular-nums">{n}</span>}
        {a && (
          <Link to={a} className="ml-auto text-sm font-semibold text-marca-700 hover:underline">
            {ver}
          </Link>
        )}
      </h2>
      {children}
    </section>
  );
}
const Nada = ({ children }: { children: ReactNode }) => <p className="rounded-2xl bg-slate-200/60 px-4 py-3 text-sm text-slate-600">{children}</p>;
const Lista = ({ children }: { children: ReactNode }) => <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">{children}</ul>;

/** Dos columnas en la computadora: a la izquierda el trabajo, a la derecha lo de hoy. */
function Columnas({ trabajo, hoy, hoyArriba }: { trabajo: ReactNode; hoy: ReactNode; /** En el celular, lo de hoy va antes */ hoyArriba?: boolean }) {
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-5">{trabajo}</div>
      <div className={`space-y-5 ${hoyArriba ? 'order-first xl:order-none' : ''}`}>{hoy}</div>
    </div>
  );
}

function FilaAuto({ c, abajo, lado, tarde, a }: { c: AutoMesa; abajo: ReactNode; lado?: ReactNode; tarde?: boolean; a?: string }) {
  return (
    <li>
      <Link to={a ?? `/carros/${c.id}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-slate-50">
        <FotoCarro fotoId={c.cover} color={c.color} className="h-10 w-14 shrink-0 rounded-lg" />
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[15px] text-slate-900">{c.label}</b>
          <span className="block truncate text-[13px] text-slate-600">{abajo}</span>
        </span>
        {lado && <span className={`shrink-0 text-right text-[13px] ${tarde ? 'font-semibold text-red-700' : 'text-slate-600'}`}>{lado}</span>}
      </Link>
    </li>
  );
}

const MES_CORTO = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', month: 'short' });
const mesCorto = (m: string) => MES_CORTO.format(new Date(`${m}-15T12:00:00Z`)).replace('.', '');

/** Autos vendidos en los últimos seis meses. Una sola serie: el número va arriba de cada barra. */
function PorMes({ meses, conMonto }: { meses: MesVenta[]; conMonto?: boolean }) {
  const max = Math.max(1, ...meses.map((m) => m.n));
  return (
    <ul className="tarjeta flex items-end gap-2 px-4 pt-4 pb-3" aria-label="Autos vendidos por mes">
      {meses.map((m, i) => (
        <li key={m.mes} className="group relative flex flex-1 flex-col items-center gap-1" title={conMonto ? `${precio(m.monto)}` : undefined}>
          <span className={`text-sm tabular-nums ${i === meses.length - 1 ? 'font-bold text-slate-900' : 'text-slate-600'}`}>{m.n}</span>
          <span className={`w-6 rounded-t ${i === meses.length - 1 ? 'bg-marca-700' : 'bg-marca-300'}`} style={{ height: Math.max(2, Math.round((m.n / max) * 72)) }} aria-hidden />
          <span className="text-xs text-slate-500">{mesCorto(m.mes)}</span>
        </li>
      ))}
    </ul>
  );
}

function Avance({ n, meta }: { n: number; meta: number }) {
  return (
    <span className="block h-1.5 overflow-hidden rounded-full bg-slate-200" role="img" aria-label={`${n} de ${meta}`}>
      <span className={`block h-full rounded-full ${n >= meta ? 'bg-exito-600' : 'bg-marca-600'}`} style={{ width: `${Math.min(100, (n / meta) * 100)}%` }} />
    </span>
  );
}

function Agenda({ citas, conAsesor }: { citas: Cita[]; conAsesor?: boolean }) {
  const { yo } = useSesion();
  const hoy = diaMx();
  return (
    <Bloque titulo="Citas" n={citas.length} a="/citas" ver="Ver agenda">
      {citas.length ? (
        <Lista>
          {citas.map((x) => {
            const dia = diaMx(x.starts_at);
            const paso = x.status === 'agendada' && Date.parse(x.starts_at) < Date.now() - 3_600_000;
            return (
              <li key={x.id}>
                <Link to={dia < hoy ? '/citas?ver=pendientes' : `/citas?dia=${dia}`} className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-slate-50">
                  <span className="w-[4.6rem] shrink-0">
                    <b className="block text-sm text-slate-900 tabular-nums">{horaMx(x.status === 'en_prueba' ? x.out_at! : x.starts_at)}</b>
                    <span className={`block text-xs ${paso ? 'font-semibold text-red-700' : 'text-slate-500'}`}>{x.status === 'en_prueba' ? 'en prueba' : paso ? '¿Qué pasó?' : diaBreve(dia)}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-sm text-slate-900">{x.client_name}</b>
                    <span className="block truncate text-[13px] text-slate-600">
                      {[x.kind === 'prueba' ? 'Prueba' : 'Visita', x.car_label, conAsesor && x.seller_id !== yo?.id ? x.seller_name?.split(' ')[0] : null].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  {!!x.to_confirm && !paso && <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">Por confirmar</span>}
                </Link>
              </li>
            );
          })}
        </Lista>
      ) : (
        <Nada>Sin citas para estos días.</Nada>
      )}
    </Bloque>
  );
}

function FilaAvaluo({ v }: { v: Avaluo }) {
  return (
    <li>
      <Link to={`/avaluos/${v.id}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-slate-50">
        <FotoCarro fotoId={v.portada} color={v.color} className="h-10 w-14 shrink-0 rounded-lg" />
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[15px] text-slate-900">{tituloCarro(v)}</b>
          <span className="block truncate text-[13px] text-slate-600">
            {[v.mileage !== null && `${numero(v.mileage)} km`, `de ${v.client_name}`, `lo pidió ${v.created_by_name?.split(' ')[0] ?? 'alguien'}`].filter(Boolean).join(' · ')}
          </span>
        </span>
        <span className="shrink-0 text-right text-[13px] text-slate-600">
          {v.offer !== null ? <b className="block text-slate-900">{precio(v.offer)}</b> : <b className="block text-amber-800">Por valuar</b>}
          {hace(v.updated_at)}
        </span>
      </Link>
    </li>
  );
}

function EnPreparacion({ lista }: { lista: PasoMesa[] }) {
  const orden = [...lista].sort((a, b) => Number(b.tarde) - Number(a.tarde) || b.dias - a.dias);
  return (
    <Bloque titulo="En preparación" n={lista.length} a="/preparacion">
      {lista.length ? (
        <Lista>
          {orden.slice(0, 6).map((c) => (
            <FilaAuto key={c.id} c={c} abajo={`${nombreEtapa(c.stage)} · ${c.agency_name ?? 'En camino'}`} lado={c.tarde ? `Atrasado, ${c.dias} d` : `${c.dias} d`} tarde={c.tarde} />
          ))}
        </Lista>
      ) : (
        <Nada>Nada en preparación.</Nada>
      )}
    </Bloque>
  );
}

// ---------------------------------------------------------------------------
// Asesor de ventas

function PorLlamar({ l }: { l: Prospecto }) {
  const tarde = !!l.next_on && l.next_on < diaMx();
  return (
    <li className="flex items-center gap-2 px-3.5 py-2.5">
      <Link to={`/prospectos/${l.id}`} className="min-w-0 flex-1 hover:underline">
        <b className="block truncate text-[15px] text-slate-900">{l.client_name}</b>
        <span className={`block truncate text-[13px] ${tarde ? 'font-semibold text-red-700' : 'text-slate-600'}`}>
          {tarde ? `Le tocaba ${diaBreve(l.next_on!).toLowerCase()}` : 'Le toca hoy'}
          <span className="font-normal text-slate-600"> · {l.car_label ?? l.want ?? 'sin auto elegido'}</span>
        </span>
      </Link>
      <span className="flex shrink-0 gap-1.5">
        <Contacto tel={l.client_phone} mensaje={`Hola ${l.client_name.split(' ')[0]}, te escribo de ${GRUPO.nombre}.`} />
      </span>
    </li>
  );
}

function DeVentas({ d, recargar }: { d: MesaVentas; recargar: () => void }) {
  const hoy = diaMx();
  const clientes = d.clientes ?? [];
  const llamar = clientes.filter((l) => l.next_on && l.next_on <= hoy);
  const tarde = llamar.filter((l) => l.next_on! < hoy).length;
  const { mes, meta } = d.ventas;
  const citasHoy = (d.citas ?? []).filter((c) => diaMx(c.starts_at) === hoy).length;
  return (
    <>
      <Cifras>
        <div className="tarjeta p-3.5 md:p-4">
          <span className="block text-sm font-medium text-slate-600">Vendiste este mes</span>
          <span className="mt-0.5 block text-2xl font-extrabold text-slate-900 tabular-nums md:text-3xl">
            {mes} {meta && <span className="text-base font-semibold text-slate-500">de {meta}</span>}
          </span>
          {meta ? <span className="mt-2 block"><Avance n={mes} meta={meta} /></span> : <span className="mt-0.5 block text-[13px] text-slate-500">Todavía no tienes meta</span>}
        </div>
        {d.clientes && <Cifra nombre="Por llamar hoy" valor={llamar.length} detalle={tarde ? `${tarde} ${tarde === 1 ? 'atrasado' : 'atrasados'}` : 'Al corriente'} alerta={tarde > 0} a="/prospectos" />}
        {d.citas && <Cifra nombre="Citas de hoy" valor={citasHoy} detalle={`${d.citas.length} por atender`} a="/citas" />}
        <Cifra nombre="Apartados tuyos" valor={d.apartados.length} detalle={d.entregas.length ? `${d.entregas.length} por entregar` : 'Nada por entregar'} />
      </Cifras>
      <Columnas
        hoyArriba
        trabajo={
          <>
            {d.clientes && (
              <Bloque titulo="Tus clientes" n={clientes.length} a="/prospectos">
                {clientes.length ? <Embudo clientes={clientes} hecho={recargar} /> : <Nada>Todavía no sigues a nadie. Toca «Nuevo» y agrega a tu primer cliente.</Nada>}
              </Bloque>
            )}
            <div className="grid gap-5 lg:grid-cols-2">
              <Bloque titulo="Tus apartados y entregas" n={d.apartados.length + d.entregas.length}>
                {d.apartados.length + d.entregas.length ? (
                  <Lista>
                    {d.entregas.map((c) => (
                      <FilaAuto key={c.id} c={c} abajo={`Entregar a ${c.nota ?? 'su cliente'} · ${c.listos} de ${c.de} listos`} lado={c.cuando ? diaBreve(c.cuando) : 'Sin fecha'} tarde={!!c.cuando && c.cuando < hoy} />
                    ))}
                    {d.apartados.map((c) => (
                      <FilaAuto key={c.id} c={c} abajo={`Apartado para ${c.nota ?? 'un cliente'}`} lado={c.cuando ? `Vence ${diaBreve(c.cuando).toLowerCase()}` : 'Sin fecha'} tarde={!!c.cuando && c.cuando < hoy} />
                    ))}
                  </Lista>
                ) : (
                  <Nada>No tienes autos apartados ni por entregar.</Nada>
                )}
              </Bloque>
              <Bloque titulo="Lo que has vendido">
                <PorMes meses={d.ventas.meses} />
              </Bloque>
              {d.cotizaciones && (
                <Bloque titulo="Cotizaciones vigentes" n={d.cotizaciones.length} a="/cotizaciones">
                  {d.cotizaciones.length ? (
                    <Lista>
                      {d.cotizaciones.map((q) => (
                        <li key={q.id}>
                          <Link to={`/cotizaciones/${q.id}`} className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-slate-50">
                            <span className="min-w-0 flex-1">
                              <b className="block truncate text-[15px] text-slate-900">{q.client_name}</b>
                              <span className="block truncate text-[13px] text-slate-600">{q.car_label}</span>
                            </span>
                            <span className="shrink-0 text-right text-[13px] text-slate-600">
                              <b className="block text-slate-900">{q.months && q.monthly ? `${precio(q.monthly)} al mes` : precio(q.price)}</b>
                              vence {diaBreve(q.valid_until).toLowerCase()}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </Lista>
                  ) : (
                    <Nada>Abre un auto y toca «Cotizar» para hacer una.</Nada>
                  )}
                </Bloque>
              )}
              {d.avaluos && (
                <Bloque titulo="Avalúos que pediste" n={d.avaluos.length} a="/avaluos">
                  {d.avaluos.length ? <Lista>{d.avaluos.map((v) => <FilaAvaluo key={v.id} v={v} />)}</Lista> : <Nada>Ninguno en proceso.</Nada>}
                </Bloque>
              )}
            </div>
          </>
        }
        hoy={
          <>
            {d.clientes && llamar.length > 0 && (
              <Bloque titulo="Llámales hoy" n={llamar.length}>
                <Lista>{llamar.slice(0, 6).map((l) => <PorLlamar key={l.id} l={l} />)}</Lista>
              </Bloque>
            )}
            {d.citas && <Agenda citas={d.citas} />}
            <Pendientes titulo="También te toca" menos={['prospectos', 'citas', 'apartado', 'oferta', 'entregas']} />
          </>
        }
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// Valuador

function DeAvaluos({ d }: { d: MesaAvaluos }) {
  const cola = d.cola ?? [];
  const falta = cola.filter((v) => v.status === 'revision');
  const espera = cola.filter((v) => v.status === 'ofrecido');
  const atorados = (d.preparacion ?? []).filter((p) => p.tarde).length;
  const hoy = diaMx();
  return (
    <>
      <Cifras>
        {d.cola && <Cifra nombre="Por valuar" valor={falta.length} detalle={falta.length ? `El más viejo, ${hace(falta[0].created_at)}` : 'Al corriente'} a="/avaluos" />}
        {d.cola && <Cifra nombre="Esperan respuesta" valor={espera.length} detalle="Ya tienen oferta" a="/avaluos" />}
        <Cifra nombre="Aceptados este mes" valor={d.mes.aceptados} detalle={`Ofreciste por ${d.mes.ofrecidos}`} />
        {d.preparacion && <Cifra nombre="En preparación" valor={d.preparacion.length} detalle={atorados ? `${atorados} ${atorados === 1 ? 'atrasado' : 'atrasados'}` : 'A tiempo'} alerta={atorados > 0} a="/preparacion" />}
      </Cifras>
      <Columnas
        trabajo={
          <>
            {d.cola && (
              <Bloque titulo="Por valuar" n={falta.length} a="/avaluos">
                {falta.length ? <Lista>{falta.map((v) => <FilaAvaluo key={v.id} v={v} />)}</Lista> : <Nada>No hay autos esperando tu oferta.</Nada>}
              </Bloque>
            )}
            {espera.length > 0 && (
              <Bloque titulo="El cliente lo está pensando" n={espera.length}>
                <Lista>{espera.map((v) => <FilaAvaluo key={v.id} v={v} />)}</Lista>
              </Bloque>
            )}
            {d.preparacion && <EnPreparacion lista={d.preparacion} />}
          </>
        }
        hoy={
          <>
            {d.taller && (
              <Bloque titulo="En el taller" n={d.taller.length} a="/taller">
                {d.taller.length ? (
                  <Lista>
                    {d.taller.map((c) => (
                      <FilaAuto key={c.id} c={c} abajo={[c.agency_name, c.nota].filter(Boolean).join(' · ')} lado={c.cuando ? diaBreve(c.cuando) : 'Sin fecha'} tarde={!!c.cuando && c.cuando < hoy} />
                    ))}
                  </Lista>
                ) : (
                  <Nada>Ningún auto en el taller.</Nada>
                )}
              </Bloque>
            )}
            <Pendientes titulo="También te toca" menos={['avaluos', 'taller']} />
          </>
        }
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// Patio y traslados

function DePatio({ d }: { d: MesaPatio }) {
  const grupo = (titulo: string, lista: AutoMesa[], abajo: (c: AutoMesa) => string, vacio: string) => (
    <Bloque titulo={titulo} n={lista.length}>
      {lista.length ? <Lista>{lista.map((c) => <FilaAuto key={c.id} c={c} abajo={abajo(c)} lado={c.cuando ? (c.cuando.length > 10 ? hace(c.cuando) : diaBreve(c.cuando)) : undefined} />)}</Lista> : <Nada>{vacio}</Nada>}
    </Bloque>
  );
  return (
    <>
      <Link to="/escanear" className="btn-primario w-full py-4 text-lg md:hidden">
        <ScanLine className="size-6" /> Escanear un auto
      </Link>
      <Cifras>
        <Cifra nombre="Los llevas tú" valor={d.llevo.length} detalle="Confirma al llegar" />
        <Cifra nombre="Vienen para acá" valor={d.llegan.length} detalle="Por recibir" a="/movimientos" />
        <Cifra nombre="Llaves fuera" valor={d.llaves.length} detalle="Con alguien del equipo" a="/llaves" />
        <Cifra nombre="Último conteo" valor={d.conteo ? <span className="block first-letter:uppercase">{hace(d.conteo.cuando)}</span> : 'Ninguno'} detalle={d.conteo ? (d.conteo.faltaron ? `Faltaron ${d.conteo.faltaron}` : 'Cuadró completo') : 'Hazlo cada semana'} alerta={!!d.conteo?.faltaron} a="/conteo/mia" />
      </Cifras>
      <Columnas
        trabajo={
          <>
            {grupo('Los llevas tú', d.llevo, (c) => `A ${c.agency_name}`, 'No llevas ningún auto. Para mover uno, ábrelo y toca «Registrar salida».')}
            {grupo('Vienen para acá', d.llegan, (c) => `A ${c.agency_name}${c.nota ? ` · lo trae ${c.nota}` : ''}`, 'Nada viene en camino.')}
            {d.mandar && grupo('Hay que mandarlos', d.mandar, (c) => `A ${c.agency_name}${c.nota ? ` · ${c.nota}` : ''}`, 'Ninguna agencia espera un auto.')}
          </>
        }
        hoy={
          <>
            {grupo('Quién trae llaves', d.llaves, (c) => c.nota ?? '', 'Todas las llaves están en su lugar.')}
            {d.preparacion && <EnPreparacion lista={d.preparacion} />}
            <Pendientes titulo="También te toca" menos={['llevas', 'llegadas', 'solicitudes', 'llaves']} />
          </>
        }
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// Gerentes y Dirección

function ModalMeta({ p, cerrar, hecho }: { p: PersonaMesa; cerrar: () => void; hecho: () => void }) {
  const [meta, setMeta] = useState(p.meta ? String(p.meta) : '');
  const { enviando, error, enviar } = useEnviar();
  return (
    <Modal titulo={`Meta de ${p.name}`} abierto cerrar={cerrar}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await enviar(() => api(`/mesa/meta/${p.id}`, { method: 'PUT', body: { meta: meta ? Number(meta) : null } }))) hecho();
        }}
      >
        <Campo etiqueta="Autos que debe vender al mes" ayuda="La ve en su panel. Déjalo vacío para quitarla.">
          <input className="entrada" type="number" inputMode="numeric" min={1} max={500} value={meta} onChange={(e) => setMeta(e.target.value)} autoFocus />
        </Campo>
        <PieFormulario error={error} enviando={enviando} cancelar={cerrar} boton="Guardar" />
      </form>
    </Modal>
  );
}

function Equipo({ d, recargar }: { d: MesaGerencia; recargar: () => void }) {
  const [meta, setMeta] = useState<PersonaMesa | null>(null);
  const [todos, setTodos] = useState(false);
  const asesores = d.equipo.filter((p) => p.role === 'vendedor').sort((a, b) => (b.ventas ?? 0) - (a.ventas ?? 0) || b.clientes - a.clientes);
  const vista = todos ? asesores : asesores.slice(0, 8);
  const metaDe = (p: PersonaMesa) =>
    p.puede_meta ? (
      <button className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[13px] font-semibold text-marca-700 hover:bg-marca-50" onClick={() => setMeta(p)} aria-label={`Meta de ${p.name}`}>
        <Target className="size-3.5" /> {p.meta ? 'Cambiar meta' : 'Poner meta'}
      </button>
    ) : null;
  return (
    <>
      <Bloque titulo="Tus asesores" n={asesores.length} a="/personal" ver="Ver personal">
        {asesores.length ? (
          <>
            {/* Computadora */}
            <div className="tarjeta hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-[13px] text-slate-600">
                  <tr className="[&>th]:px-3 [&>th]:py-2.5 [&>th]:font-semibold">
                    <th>Asesor</th>
                    {d.ventas && <th className="w-40">Vendió este mes</th>}
                    {d.embudo && <th className="text-right">Clientes</th>}
                    {d.embudo && <th className="text-right">Atrasados</th>}
                    {d.citas && <th className="text-right">Citas hoy</th>}
                    <th>Último registro</th>
                    {d.ventas && <th className="sr-only">Meta</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {vista.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50 [&>td]:px-3 [&>td]:py-2.5">
                      <td>
                        <Link to={`/personas/${p.id}`} className="font-semibold text-slate-900 hover:underline">
                          {p.name}
                        </Link>
                        <span className="block text-xs text-slate-500">{p.agency_name}</span>
                      </td>
                      {d.ventas && (
                        <td>
                          <span className="mb-1 block tabular-nums">
                            <b className="text-slate-900">{p.ventas}</b> {p.meta && <span className="text-slate-500">de {p.meta}</span>}
                          </span>
                          {p.meta && <Avance n={p.ventas ?? 0} meta={p.meta} />}
                        </td>
                      )}
                      {d.embudo && <td className="text-right text-slate-800 tabular-nums">{p.clientes}</td>}
                      {d.embudo && (
                        <td className={`text-right tabular-nums ${p.atrasados ? 'font-semibold text-red-700' : 'text-slate-500'}`}>
                          {p.atrasados ? <><AlertTriangle className="mr-1 inline size-3.5" />{p.atrasados}</> : 0}
                        </td>
                      )}
                      {d.citas && <td className="text-right text-slate-800 tabular-nums">{p.citas_hoy}</td>}
                      <td className="text-slate-600">{p.ultima ? hace(p.ultima) : 'Nada en 30 días'}</td>
                      {d.ventas && <td className="text-right whitespace-nowrap">{metaDe(p)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Celular */}
            <ul className="tarjeta divide-y divide-slate-100 md:hidden">
              {vista.map((p) => (
                <li key={p.id} className="px-3.5 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <Link to={`/personas/${p.id}`} className="min-w-0 truncate font-semibold text-slate-900">
                      {p.name}
                    </Link>
                    {d.ventas && (
                      <span className="shrink-0 text-sm text-slate-600 tabular-nums">
                        <b className="text-slate-900">{p.ventas}</b> {p.meta ? `de ${p.meta}` : p.ventas === 1 ? 'vendido' : 'vendidos'}
                      </span>
                    )}
                  </div>
                  {d.ventas && p.meta && <div className="mt-1.5"><Avance n={p.ventas ?? 0} meta={p.meta} /></div>}
                  <div className="mt-1 flex items-center justify-between gap-2 text-[13px] text-slate-600">
                    <span>
                      {p.clientes} {p.clientes === 1 ? 'cliente' : 'clientes'}
                      {p.atrasados > 0 && <b className="text-red-700"> · {p.atrasados} {p.atrasados === 1 ? 'atrasado' : 'atrasados'}</b>}
                    </span>
                    {metaDe(p)}
                  </div>
                </li>
              ))}
            </ul>
            {asesores.length > 8 && (
              <button className="mt-2 text-sm font-semibold text-marca-700" onClick={() => setTodos(!todos)}>
                {todos ? 'Ver menos' : `Ver a los otros ${asesores.length - 8}`}
              </button>
            )}
            {!!d.ventas?.otros && d.ventas.otros > 0 && (
              <p className="mt-2 text-[13px] text-slate-500">
                {d.ventas.otros} {d.ventas.otros === 1 ? 'venta más la hizo' : 'ventas más las hizo'} alguien de fuera de tu equipo.
              </p>
            )}
          </>
        ) : (
          <Nada>Todavía no hay asesores en tu equipo.</Nada>
        )}
      </Bloque>
      {meta && (
        <ModalMeta
          p={meta}
          cerrar={() => setMeta(null)}
          hecho={() => {
            setMeta(null);
            recargar();
          }}
        />
      )}
    </>
  );
}

/** Valuadores, patio, vigilancia y otros gerentes: lo que registraron en 30 días. */
function Resto({ d }: { d: MesaGerencia }) {
  const [todos, setTodos] = useState(false);
  const demas = d.equipo.filter((p) => p.role !== 'vendedor');
  const hizo = (p: PersonaMesa) =>
    [
      p.avaluos && `${p.avaluos} ${p.avaluos === 1 ? 'avalúo' : 'avalúos'}`,
      p.salidas && `${p.salidas} ${p.salidas === 1 ? 'revisión' : 'revisiones'} en caseta`,
      p.traslados && `${p.traslados} ${p.traslados === 1 ? 'traslado' : 'traslados'}`,
    ]
      .filter(Boolean)
      .join(' · ') || 'Sin movimientos';
  if (!demas.length) return null;
  return (
        <Bloque titulo="El resto del equipo" n={demas.length}>
          <Lista>
            {(todos ? demas : demas.slice(0, 5)).map((p) => (
              <li key={p.id}>
                <Link to={`/personas/${p.id}`} className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-slate-50">
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-[15px] text-slate-900">{p.name}</b>
                    <span className="block truncate text-[13px] text-slate-600">
                      {p.puesto} · {p.agency_name}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-[13px] text-slate-600">
                    {hizo(p)}
                    <span className="block text-slate-500">en 30 días</span>
                  </span>
                </Link>
              </li>
            ))}
          </Lista>
          {demas.length > 5 && (
            <button className="mt-2 text-sm font-semibold text-marca-700" onClick={() => setTodos(!todos)}>
              {todos ? 'Ver menos' : `Ver a los otros ${demas.length - 5}`}
            </button>
          )}
        </Bloque>
  );
}

function DeGerencia({ d, recargar }: { d: MesaGerencia; recargar: () => void }) {
  const { yo } = useSesion();
  const c = d.cifras;
  const embudo = ETAPAS_CLIENTE.filter((e) => !cerrada(e.clave)).map((e) => ({ ...e, n: d.embudo?.find((x) => x.etapa === e.clave)?.n ?? 0 }));
  const max = Math.max(1, ...embudo.map((e) => e.n));
  return (
    <>
      <Cifras>
        {d.ventas && (
          <Cifra
            nombre={d.alcance.linea ? `${d.alcance.linea} vendidos este mes` : 'Vendidos este mes'}
            valor={<>{d.ventas.mes} {d.ventas.meta > 0 && <span className="text-base font-semibold text-slate-500">de {d.ventas.meta}</span>}</>}
            detalle={precio(d.ventas.monto)}
            a="/ventas"
          />
        )}
        {d.embudo && <Cifra nombre="Clientes en proceso" valor={c.clientes} detalle={c.atrasados ? `${c.atrasados} sin llamar a tiempo` : 'Todos al corriente'} alerta={c.atrasados > 0} a="/prospectos" />}
        <Cifra nombre="En inventario" valor={c.inventario} detalle={`${c.apartados} ${c.apartados === 1 ? 'apartado' : 'apartados'}, ${c.por_entregar} por entregar`} a="/buscar" />
        <Cifra
          nombre="Salidas sin registro"
          valor={c.sin_registro}
          detalle={c.sin_registro ? 'Esta semana, por la caseta' : 'Ninguna esta semana'}
          alerta={c.sin_registro > 0}
          a={yo?.permissions.includes('caseta.revisar') ? '/caseta' : undefined}
        />
      </Cifras>
      {d.alcance.todas && <PrimerosPasos corto />}
      <Columnas
        trabajo={
          <>
            <Equipo d={d} recargar={recargar} />
            <div className="grid gap-5 lg:grid-cols-2">
              {d.embudo && (
                <Bloque titulo="En qué van los clientes" a="/prospectos">
                  <ul className="tarjeta space-y-3 p-4">
                    {embudo.map((e) => (
                      <li key={e.clave} className="grid grid-cols-[6.5rem_1fr_2rem] items-center gap-2 text-sm">
                        <span className="text-slate-700">{e.nombre}</span>
                        <span className="h-3" aria-hidden>
                          <span className="block h-full rounded-r bg-marca-600" style={{ width: `${(e.n / max) * 100}%` }} />
                        </span>
                        <b className="text-right text-slate-900 tabular-nums">{e.n}</b>
                      </li>
                    ))}
                  </ul>
                </Bloque>
              )}
              {d.ventas && (
                <Bloque titulo="Vendidos por mes" a="/ventas" ver="Ver reporte">
                  <PorMes meses={d.ventas.meses} conMonto />
                </Bloque>
              )}
            </div>
            {d.agencias.length > 0 && (
              <Bloque titulo="Por agencia" n={d.agencias.length}>
                <div className="tarjeta overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 text-[13px] text-slate-600">
                      <tr className="[&>th]:px-3 [&>th]:py-2.5 [&>th]:font-semibold">
                        <th>Agencia</th>
                        {d.ventas && <th className="text-right">Vendidos</th>}
                        <th className="text-right">Autos</th>
                        {d.embudo && <th className="text-right">Sin llamar</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {d.agencias.map((a) => (
                        <tr key={a.id} className="hover:bg-slate-50 [&>td]:px-3 [&>td]:py-2.5">
                          <td>
                            <Link to={`/agencia/${a.id}`} className="font-semibold text-slate-900 hover:underline">
                              {a.name}
                            </Link>
                          </td>
                          {d.ventas && <td className="text-right font-semibold text-slate-900 tabular-nums">{a.ventas}</td>}
                          <td className="text-right text-slate-800 tabular-nums">{a.inventario}</td>
                          {d.embudo && <td className={`text-right tabular-nums ${a.atrasados ? 'font-semibold text-red-700' : 'text-slate-500'}`}>{a.atrasados}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Bloque>
            )}
            <Resto d={d} />
          </>
        }
        hoy={
          <>
            <Pendientes menos={['prospectos', 'citas']} />
            {d.citas && <Agenda citas={d.citas} conAsesor />}
            <Bloque titulo="Los que más tardan en venderse" a={yo?.permissions.includes('costos.ver') ? '/rotacion' : '/buscar?agrupar=antiguedad'}>
              {d.lentos.length ? <Lista>{d.lentos.map((x) => <FilaAuto key={x.id} c={x} abajo={x.agency_name ?? 'En camino'} lado={`${x.dias} días`} />)}</Lista> : <Nada>No hay autos en venta.</Nada>}
            </Bloque>
          </>
        }
      />
    </>
  );
}
