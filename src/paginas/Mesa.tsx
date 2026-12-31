// «Mi panel»: lo primero que ve cada quien al entrar. Una pantalla por tipo de trabajo; en la computadora se trabaja desde aquí y en
// el celular se revisa rápido. Lo que trae cada una lo decide el servidor (worker/rutas/mesa.ts).
import { AlertTriangle, BadgeDollarSign, CalendarDays, CarFront, ClipboardCheck, Contact, DoorOpen, Handshake, Hourglass, KeyRound, ListChecks, PackageCheck, Phone, SprayCan, Target, ThumbsUp, Trophy, Truck, type LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { Prospecto } from '../../shared/clientes';
import { nombreEtapa } from '../../shared/control';
import type { AutoMesa, Mesa as DatosMesa, MesaAvaluos, MesaGerencia, MesaPatio, MesaVentas, MesVenta, PasoMesa, PersonaMesa } from '../../shared/mesa';
import type { Avaluo, Cita } from '../../shared/tipos';
import { api } from '../api';
import { Contacto, diaBreve, diaMx, horaMx, PieFormulario, useEnviar } from '../apoyo';
import { Bienvenida, ElGrupo } from '../componentes/Inicio';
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
  const lugar = d.tipo === 'gerencia' ? (d.alcance.todas ? 'Todas las agencias' : d.alcance.agencias.map((a) => a.name).join(', ')) : (yo?.agency_name ?? 'Sin agencia asignada');
  return (
    <div className="space-y-6">
      <Bienvenida frase={frase(d)} lugar={d.tipo === 'gerencia' && d.alcance.linea ? `${d.alcance.linea} · ${lugar}` : lugar} />
      {error && <MensajeError texto={error} reintentar={() => recargar()} />}
      {d.tipo === 'vigilancia' && <Caseta enInicio />}
      {d.tipo === 'ventas' && <DeVentas d={d} recargar={() => recargar(true)} />}
      {d.tipo === 'avaluos' && <DeAvaluos d={d} />}
      {d.tipo === 'patio' && <DePatio d={d} />}
      {d.tipo === 'gerencia' && <DeGerencia d={d} recargar={() => recargar(true)} />}
      {d.tipo !== 'vigilancia' && <ElGrupo mias={d.tipo === 'gerencia' ? d.agencias : undefined} />}
    </div>
  );
}

/** Cómo viene el día, en una línea. */
function frase(d: DatosMesa): string {
  const n = (k: number, uno: string, varios: string) => `${k} ${k === 1 ? uno : varios}`;
  const hoy = diaMx();
  if (d.tipo === 'ventas') {
    const llamar = (d.clientes ?? []).filter((l) => l.next_on && l.next_on <= hoy).length;
    const citas = (d.citas ?? []).filter((c) => diaMx(c.starts_at) === hoy).length;
    const falta = d.ventas.meta ? d.ventas.meta - d.ventas.mes : 0;
    const hay = [llamar && n(llamar, 'cliente por llamar', 'clientes por llamar'), citas && n(citas, 'cita', 'citas')].filter(Boolean).join(' y ');
    return `${hay ? `Hoy tienes ${hay}.` : 'Hoy vas al corriente.'}${falta > 0 ? ` Te ${falta === 1 ? 'falta 1 auto' : `faltan ${falta} autos`} para tu meta.` : d.ventas.meta ? ' ¡Ya llegaste a tu meta del mes!' : ''}`;
  }
  if (d.tipo === 'avaluos') {
    const k = (d.cola ?? []).filter((v) => v.status === 'revision').length;
    return k ? `${n(k, 'auto espera', 'autos esperan')} tu oferta.` : 'No hay autos esperando tu oferta.';
  }
  if (d.tipo === 'patio') {
    const hay = [d.llegan.length && `${n(d.llegan.length, 'auto viene', 'autos vienen')} para acá`, d.llevo.length && `tú llevas ${n(d.llevo.length, 'auto', 'autos')}`].filter(Boolean).join(' y ');
    return hay ? `${hay[0].toUpperCase()}${hay.slice(1)}.` : 'Hoy no hay autos en camino.';
  }
  if (d.tipo === 'vigilancia') return 'Escanea el auto, mira si puede salir y firma.';
  if (!d.ventas) return `Hay ${n(d.cifras.inventario, 'auto', 'autos')} en inventario.`;
  const falta = d.ventas.meta - d.ventas.mes;
  return `Tu equipo lleva ${n(d.ventas.mes, 'auto vendido', 'autos vendidos')} este mes.${falta > 0 ? ` ${falta === 1 ? 'Falta 1' : `Faltan ${falta}`} para la meta.` : d.ventas.meta ? ' ¡Meta cumplida!' : ''}`;
}

// ---------------------------------------------------------------------------
// Piezas

function Cifra({ nombre, valor, detalle, a, alerta, icono: I, tono = 'bg-marca-700 text-white' }: { nombre: string; valor: ReactNode; detalle?: ReactNode; a?: string; alerta?: boolean; icono?: LucideIcon; tono?: string }) {
  const dentro = (
    <>
      <span className="flex items-start justify-between gap-2 text-sm font-medium text-slate-600">
        {nombre}
        {I && (
          <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${tono}`}>
            <I className="size-[18px]" />
          </span>
        )}
      </span>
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
          {citas.slice(0, 5).map((x) => {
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
          <span className="flex items-start justify-between gap-2 text-sm font-medium text-slate-600">
            Vendiste este mes
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-exito-100 text-exito-800">
              <Trophy className="size-[18px]" />
            </span>
          </span>
          <span className="mt-0.5 block text-2xl font-extrabold text-slate-900 tabular-nums md:text-3xl">
            {mes} {meta && <span className="text-base font-semibold text-slate-500">de {meta}</span>}
          </span>
          {meta ? <span className="mt-2 block"><Avance n={mes} meta={meta} /></span> : <span className="mt-0.5 block text-[13px] text-slate-500">Todavía no tienes meta</span>}
        </div>
        {d.clientes && <Cifra icono={Phone} nombre="Por llamar hoy" valor={llamar.length} detalle={tarde ? `${tarde} ${tarde === 1 ? 'atrasado' : 'atrasados'}` : 'Al corriente'} alerta={tarde > 0} a="/prospectos" />}
        {d.citas && <Cifra icono={CalendarDays} tono="bg-sky-100 text-sky-800" nombre="Citas de hoy" valor={citasHoy} detalle={`${d.citas.length} por atender`} a="/citas" />}
        <Cifra icono={Handshake} tono="bg-oro-100 text-slate-900" nombre="Apartados tuyos" valor={d.apartados.length} detalle={d.entregas.length ? `${d.entregas.length} por entregar` : 'Nada por entregar'} />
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
            <div>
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
            </div>
            <Pendientes titulo="También te toca" menos={['prospectos', 'citas', 'apartado', 'oferta', 'entregas']} />
          </>
        }
        hoy={
          <>
            {d.clientes && llamar.length > 0 && (
              <Bloque titulo="Llámales hoy" n={llamar.length}>
                <Lista>{llamar.slice(0, 4).map((l) => <PorLlamar key={l.id} l={l} />)}</Lista>
              </Bloque>
            )}
            {d.citas && <Agenda citas={d.citas} />}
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
        {d.cola && <Cifra icono={ClipboardCheck} nombre="Por valuar" valor={falta.length} detalle={falta.length ? `El más viejo, ${hace(falta[0].created_at)}` : 'Al corriente'} a="/avaluos" />}
        {d.cola && <Cifra icono={Hourglass} tono="bg-sky-100 text-sky-800" nombre="Esperan respuesta" valor={espera.length} detalle="Ya tienen oferta" a="/avaluos" />}
        <Cifra icono={ThumbsUp} tono="bg-exito-100 text-exito-800" nombre="Aceptados este mes" valor={d.mes.aceptados} detalle={`Ofreciste por ${d.mes.ofrecidos}`} />
        {d.preparacion && <Cifra icono={SprayCan} tono="bg-violet-100 text-violet-800" nombre="En preparación" valor={d.preparacion.length} detalle={atorados ? `${atorados} ${atorados === 1 ? 'atrasado' : 'atrasados'}` : 'A tiempo'} alerta={atorados > 0} a="/preparacion" />}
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
  // Lo que está en cero ya lo dicen los números de arriba
  const grupo = (titulo: string, lista: AutoMesa[], abajo: (c: AutoMesa) => string) =>
    lista.length > 0 && (
      <Bloque titulo={titulo} n={lista.length}>
        <Lista>{lista.map((c) => <FilaAuto key={c.id} c={c} abajo={abajo(c)} lado={c.cuando ? (c.cuando.length > 10 ? hace(c.cuando) : diaBreve(c.cuando)) : undefined} />)}</Lista>
      </Bloque>
    );
  return (
    <>
      <Cifras>
        <Cifra icono={Truck} nombre="Los llevas tú" valor={d.llevo.length} detalle="Confirma al llegar" />
        <Cifra icono={PackageCheck} tono="bg-violet-100 text-violet-800" nombre="Vienen para acá" valor={d.llegan.length} detalle="Por recibir" a="/movimientos" />
        <Cifra icono={KeyRound} tono="bg-oro-100 text-slate-900" nombre="Llaves fuera" valor={d.llaves.length} detalle="Con alguien del equipo" a="/llaves" />
        <Cifra icono={ListChecks} tono="bg-sky-100 text-sky-800" nombre="Último conteo" valor={d.conteo ? <span className="block first-letter:uppercase">{hace(d.conteo.cuando)}</span> : 'Ninguno'} detalle={d.conteo ? (d.conteo.faltaron ? `Faltaron ${d.conteo.faltaron}` : 'Cuadró completo') : 'Hazlo cada semana'} alerta={!!d.conteo?.faltaron} a="/conteo/mia" />
      </Cifras>
      <Columnas
        trabajo={
          <>
            {grupo('Los llevas tú', d.llevo, (c) => `A ${c.agency_name}`)}
            {grupo('Vienen para acá', d.llegan, (c) => `A ${c.agency_name}${c.nota ? ` · lo trae ${c.nota}` : ''}`)}
            {d.mandar && grupo('Hay que mandarlos', d.mandar, (c) => `A ${c.agency_name}${c.nota ? ` · ${c.nota}` : ''}`)}
          </>
        }
        hoy={
          <>
            {grupo('Quién trae llaves', d.llaves, (c) => c.nota ?? '')}
            {!!d.preparacion?.length && <EnPreparacion lista={d.preparacion} />}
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
  const vista = todos ? asesores : asesores.slice(0, 5);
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
            {asesores.length > 5 && (
              <button className="mt-2 text-sm font-semibold text-marca-700" onClick={() => setTodos(!todos)}>
                {todos ? 'Ver menos' : `Ver a los otros ${asesores.length - 5}`}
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

function DeGerencia({ d, recargar }: { d: MesaGerencia; recargar: () => void }) {
  const { yo } = useSesion();
  const c = d.cifras;
  return (
    <>
      <Cifras>
        {d.ventas && (
          <Cifra
            icono={BadgeDollarSign}
            nombre={d.alcance.linea ? `${d.alcance.linea} vendidos este mes` : 'Vendidos este mes'}
            valor={<>{d.ventas.mes} {d.ventas.meta > 0 && <span className="text-base font-semibold text-slate-500">de {d.ventas.meta}</span>}</>}
            detalle={precio(d.ventas.monto)}
            a="/ventas"
          />
        )}
        {d.embudo && <Cifra icono={Contact} tono="bg-sky-100 text-sky-800" nombre="Clientes en proceso" valor={c.clientes} detalle={c.atrasados ? `${c.atrasados} sin llamar a tiempo` : 'Todos al corriente'} alerta={c.atrasados > 0} a="/prospectos" />}
        <Cifra icono={CarFront} tono="bg-oro-100 text-slate-900" nombre="En inventario" valor={c.inventario} detalle={`${c.apartados} ${c.apartados === 1 ? 'apartado' : 'apartados'}, ${c.por_entregar} por entregar`} a="/buscar" />
        <Cifra
          icono={DoorOpen}
          tono="bg-red-100 text-red-700"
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
            <div>
              {d.ventas && (
                <Bloque titulo="Vendidos por mes" a="/ventas" ver="Ver reporte">
                  <PorMes meses={d.ventas.meses} conMonto />
                </Bloque>
              )}
            </div>
          </>
        }
        hoy={
          <>
            <Pendientes menos={['prospectos', 'citas']} />
            {d.citas && <Agenda citas={d.citas} conAsesor />}
          </>
        }
      />
    </>
  );
}
