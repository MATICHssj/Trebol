// «Mi panel»: lo primero que ve cada quien al entrar. Una pantalla por tipo de trabajo; en la computadora se trabaja desde aquí y en
// el celular se revisa rápido. Lo que trae cada una lo decide el servidor (worker/rutas/mesa.ts).
import { AlertTriangle, ArrowRight, BadgeDollarSign, CalendarDays, CarFront, Check, ChevronDown, ClipboardCheck, DoorOpen, Handshake, Hourglass, KeyRound, ListChecks, PackageCheck, Phone, ShieldAlert, SprayCan, Target, ThumbsUp, Trophy, Truck, Wrench, type LucideIcon } from 'lucide-react';
import { Fragment, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { Prospecto } from '../../shared/clientes';
import { ETAPAS, nombreEtapa } from '../../shared/control';
import type { AutoMesa, AutoVendido, Mesa as DatosMesa, MesaAvaluos, MesaGerencia, MesaPatio, MesaPreparacion, MesaTaller, MesaVentas, MesVenta, PasoMesa, PersonaMesa } from '../../shared/mesa';
import type { Avaluo, Cita } from '../../shared/tipos';
import { api } from '../api';
import { Contacto, diaBreve, diaMx, horaMx, PieFormulario, useEnviar } from '../apoyo';
import { Bienvenida, ElGrupo, MasUsadas } from '../componentes/Inicio';
import { Embudo } from '../componentes/Embudo';
import { Pendientes } from '../componentes/Pendientes';
import { Campo, Cargando, FotoCarro, MensajeError, Modal } from '../componentes/ui';
import { GRUPO } from '../grupo';
import { useSesion } from '../sesion';
import { hace, numero, precio, tituloCarro, useDatos } from '../util';
import { PrimerosPasos } from './Ayuda';
import { Caseta } from './Caseta';
import { ModalEtapa } from './Preparacion';
import { OrdenDeTaller } from './Taller';
import { precioCorto } from './Ventas';

export function Mesa() {
  const { yo } = useSesion();
  const { datos: d, error, cargando, recargar } = useDatos(() => api<DatosMesa>('/mesa'), [], 30_000);
  if (cargando && !d) return <Cargando />;
  if (!d) return <MensajeError texto={error ?? 'No se pudo abrir tu panel.'} reintentar={() => recargar()} />;
  return (
    <div className="space-y-6">
      {error && <MensajeError texto={error} reintentar={() => recargar()} />}
      {d.tipo === 'vigilancia' && (
        <>
          <Cara d={d} />
          <Caseta enInicio />
          <div className="tarjeta p-2">
            <MasUsadas />
          </div>
        </>
      )}
      {d.tipo === 'ventas' && <DeVentas d={d} recargar={() => recargar(true)} />}
      {d.tipo === 'avaluos' && <DeAvaluos d={d} />}
      {d.tipo === 'patio' && <DePatio d={d} />}
      {d.tipo === 'gerencia' && <DeGerencia d={d} recargar={() => recargar(true)} />}
      {d.tipo === 'preparacion' && <DePreparacion d={d} recargar={() => recargar(true)} />}
      {d.tipo === 'taller' && <DeTaller d={d} recargar={() => recargar(true)} />}
      {d.tipo !== 'vigilancia' && d.tipo !== 'preparacion' && d.tipo !== 'taller' && !(d.tipo === 'gerencia' && (d.alcance.todas || d.agencias.length < 2)) && <ElGrupo mias={d.tipo === 'gerencia' ? d.agencias : undefined} />}
    </div>
  );
}

/** La portada azul con los números del puesto adentro. Con meta del mes, se ve en un anillo. */
function Cara({ d, children }: { d: DatosMesa; children?: ReactNode }) {
  const { yo } = useSesion();
  const lugar = d.tipo === 'gerencia' ? (d.alcance.todas ? 'Todas las agencias' : [d.alcance.linea, d.alcance.agencias.map((a) => a.name).join(', ')].filter(Boolean).join(' · ')) : (yo?.agency_name ?? 'Sin agencia asignada');
  const v = d.tipo === 'ventas' || d.tipo === 'gerencia' ? d.ventas : null;
  return (
    <Bienvenida frase={frase(d)} lugar={lugar} meta={v?.meta ? { n: v.mes, de: v.meta } : undefined}>
      {children}
    </Bienvenida>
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
  if (d.tipo === 'preparacion') {
    const tarde = d.autos.filter((x) => x.tarde).length;
    return d.autos.length ? `${n(d.autos.length, 'auto por preparar', 'autos por preparar')}.${tarde ? ` ${n(tarde, 'va atrasado', 'van atrasados')}: empieza por ahí.` : ''}` : 'No hay autos por preparar.';
  }
  if (d.tipo === 'taller') {
    const tarde = d.ordenes.filter((o) => o.promised_on && o.promised_on < hoy).length;
    return d.ordenes.length ? `${n(d.ordenes.length, 'auto por terminar', 'autos por terminar')}.${tarde ? ` ${n(tarde, 'ya debía estar listo', 'ya debían estar listos')}.` : ''}` : 'No hay autos por arreglar.';
  }
  if (!d.ventas) return `Hay ${n(d.cifras.inventario, 'auto', 'autos')} en inventario.`;
  const falta = d.ventas.meta - d.ventas.mes;
  return `${d.alcance.todas ? 'El grupo' : 'Tu equipo'} lleva ${n(d.ventas.mes, 'auto vendido', 'autos vendidos')} este mes.${falta > 0 ? ` ${falta === 1 ? 'Falta 1' : `Faltan ${falta}`} para la meta.` : d.ventas.meta ? ' ¡Meta cumplida!' : ''}`;
}

// ---------------------------------------------------------------------------
// Piezas

/** Un número sobre la portada azul; si lleva a algún lado, se toca. */
function Cifra({ nombre, valor, detalle, a, alerta, icono: I }: { nombre: string; valor: ReactNode; detalle?: ReactNode; a?: string; alerta?: boolean; icono: LucideIcon }) {
  const dentro = (
    <>
      <span className="flex items-center gap-2 text-[13px] font-medium text-white/85 md:text-sm">
        <I className="size-4 shrink-0 text-oro-300" /> <span className="truncate">{nombre}</span>
      </span>
      <span className="mt-1 block text-2xl font-extrabold text-white tabular-nums md:text-3xl">{valor}</span>
      {detalle && (
        <span className={`mt-0.5 flex items-center gap-1 text-[13px] ${alerta ? 'font-semibold text-oro-300' : 'text-white/75'}`}>
          {alerta && <AlertTriangle className="size-3.5 shrink-0" />} {detalle}
        </span>
      )}
    </>
  );
  const clase = 'block min-w-0 rounded-2xl bg-marca-950/45 p-3 ring-1 ring-white/15 md:p-4';
  return a ? (
    <Link to={a} className={`${clase} transition hover:bg-marca-950/65`}>
      {dentro}
    </Link>
  ) : (
    <div className={clase}>{dentro}</div>
  );
}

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

function Agenda({ citas }: { citas: Cita[] }) {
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
                      {[x.kind === 'prueba' ? 'Prueba' : 'Visita', x.car_label].filter(Boolean).join(' · ')}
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
      <Cara d={d}>
        {!meta && <Cifra icono={Trophy} nombre="Vendiste este mes" valor={mes} detalle="Todavía no tienes meta" />}
        {d.clientes && <Cifra icono={Phone} nombre="Por llamar hoy" valor={llamar.length} detalle={tarde ? `${tarde} ${tarde === 1 ? 'atrasado' : 'atrasados'}` : 'Al corriente'} alerta={tarde > 0} a="/prospectos" />}
        {d.citas && <Cifra icono={CalendarDays} nombre="Citas de hoy" valor={citasHoy} detalle={`${d.citas.length} por atender`} a="/citas" />}
        <Cifra icono={Handshake} nombre="Apartados tuyos" valor={d.apartados.length} detalle={d.entregas.length ? `${d.entregas.length} por entregar` : 'Nada por entregar'} />
      </Cara>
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
      <Cara d={d}>
        {d.cola && <Cifra icono={ClipboardCheck} nombre="Por valuar" valor={falta.length} detalle={falta.length ? `El más viejo, ${hace(falta[0].created_at)}` : 'Al corriente'} a="/avaluos" />}
        {d.cola && <Cifra icono={Hourglass} nombre="Esperan respuesta" valor={espera.length} detalle="Ya tienen oferta" a="/avaluos" />}
        <Cifra icono={ThumbsUp} nombre="Aceptados este mes" valor={d.mes.aceptados} detalle={`Ofreciste por ${d.mes.ofrecidos}`} />
        {d.preparacion && <Cifra icono={SprayCan} nombre="En preparación" valor={d.preparacion.length} detalle={atorados ? `${atorados} ${atorados === 1 ? 'atrasado' : 'atrasados'}` : 'A tiempo'} alerta={atorados > 0} a="/preparacion" />}
      </Cara>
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
      <Cara d={d}>
        <Cifra icono={Truck} nombre="Los llevas tú" valor={d.llevo.length} detalle="Confirma al llegar" />
        <Cifra icono={PackageCheck} nombre="Vienen para acá" valor={d.llegan.length} detalle="Por recibir" a="/movimientos" />
        <Cifra icono={KeyRound} nombre="Llaves fuera" valor={d.llaves.length} detalle="Con alguien del equipo" a="/llaves" />
        <Cifra icono={ListChecks} nombre="Último conteo" valor={d.conteo ? <span className="block first-letter:uppercase">{hace(d.conteo.cuando)}</span> : 'Ninguno'} detalle={d.conteo ? (d.conteo.faltaron ? `Faltaron ${d.conteo.faltaron}` : 'Cuadró completo') : 'Hazlo cada semana'} alerta={!!d.conteo?.faltaron} a="/conteo/mia" />
      </Cara>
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

const deLinea = (x: string | null) => (x === 'nuevo' ? 'nuevos' : 'seminuevos');
const autos = (n: number) => `${n} ${n === 1 ? 'auto' : 'autos'}`;

/** Los autos que vendió alguien este mes. Se marca el que no es de su línea. */
function Vendidos({ lista }: { lista: AutoVendido[] }) {
  if (!lista.length) return <p className="py-1 text-sm text-slate-600">Todavía no vende este mes.</p>;
  return (
    <ul className="grid gap-x-6 md:grid-cols-2">
      {lista.map((v) => (
        <li key={v.id} className="flex items-baseline gap-2 py-1 text-sm">
          <Link to={`/carros/${v.id}`} className="min-w-0 truncate font-medium text-slate-900 hover:underline">
            {v.label}
          </Link>
          {v.seller_area && v.seller_area !== v.condition && (
            <span className="shrink-0 rounded-full bg-oro-100 px-2 py-0.5 text-xs font-semibold text-slate-900">{v.condition === 'nuevo' ? 'Nuevo' : 'Seminuevo'}</span>
          )}
          <span className="ml-auto shrink-0 text-[13px] text-slate-600">{diaBreve(diaMx(v.sold_at))}</span>
        </li>
      ))}
    </ul>
  );
}

function Equipo({ d, recargar }: { d: MesaGerencia; recargar: () => void }) {
  const [meta, setMeta] = useState<PersonaMesa | null>(null);
  const [todos, setTodos] = useState(false);
  const [abierta, setAbierta] = useState<string | null>(null);
  const asesores = d.equipo.filter((p) => p.role === 'vendedor').sort((a, b) => (b.ventas ?? 0) - (a.ventas ?? 0) || b.apartados - a.apartados);
  const vista = todos ? asesores : asesores.slice(0, 6);
  // Lo de su línea y, si vendió de la otra, también
  const vendio = (p: PersonaMesa) => [...p.vendidos, ...d.cruzadas.filter((v) => v.seller_id === p.id && !p.vendidos.some((x) => x.id === v.id))];
  const fuera = (p: PersonaMesa) => vendio(p).length - p.vendidos.length;
  const lleva = (p: PersonaMesa) => (
    <>
      {p.apartados} {p.apartados === 1 ? 'apartado' : 'apartados'}
      {p.clientes > 0 && ` · atiende a ${p.clientes}`}
      {p.atrasados > 0 && <b className="font-semibold text-red-700"> · {p.atrasados} sin llamar</b>}
    </>
  );
  const metaDe = (p: PersonaMesa) =>
    p.puede_meta ? (
      <button className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[13px] font-semibold text-marca-700 hover:bg-marca-50" onClick={() => setMeta(p)} aria-label={`Meta de ${p.name}`}>
        <Target className="size-3.5" /> {p.meta ? 'Cambiar meta' : 'Poner meta'}
      </button>
    ) : null;
  const abrir = (p: PersonaMesa) =>
    d.ventas && vendio(p).length > 0 ? (
      <button className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[13px] font-semibold text-marca-700 hover:bg-marca-50" aria-expanded={abierta === p.id} aria-label={`Qué vendió ${p.name}`} onClick={() => setAbierta(abierta === p.id ? null : p.id)}>
        Qué vendió <ChevronDown className={`size-3.5 transition ${abierta === p.id ? 'rotate-180' : ''}`} />
      </button>
    ) : null;
  return (
    <>
      <Bloque titulo={d.alcance.linea ? `Tu equipo de ${d.alcance.linea.toLowerCase()}` : 'Tu equipo de ventas'} n={asesores.length} a="/personal" ver="Ver personal">
        {asesores.length ? (
          <>
            {/* Computadora */}
            <div className="tarjeta hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-[13px] text-slate-600">
                  <tr className="[&>th]:px-3 [&>th]:py-2.5 [&>th]:font-semibold">
                    <th>Asesor</th>
                    {d.ventas && <th className="w-44">Vendió este mes</th>}
                    <th>Lo que lleva</th>
                    <th>Último registro</th>
                    {d.ventas && <th className="sr-only">Acciones</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {vista.map((p) => (
                    <Fragment key={p.id}>
                      <tr className="hover:bg-slate-50 [&>td]:px-3 [&>td]:py-2.5">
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
                              {fuera(p) > 0 && <span className="text-slate-600"> +{fuera(p)} de la otra línea</span>}
                            </span>
                            {p.meta && <Avance n={p.ventas ?? 0} meta={p.meta} />}
                          </td>
                        )}
                        <td className="text-slate-700">{lleva(p)}</td>
                        <td className="text-slate-600">{p.ultima ? hace(p.ultima) : 'Nada en 30 días'}</td>
                        {d.ventas && <td className="text-right whitespace-nowrap">{abrir(p)}{metaDe(p)}</td>}
                      </tr>
                      {abierta === p.id && (
                        <tr className="bg-slate-50">
                          <td colSpan={5} className="px-4 py-2"><Vendidos lista={vendio(p)} /></td>
                        </tr>
                      )}
                    </Fragment>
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
                  <p className="mt-1.5 text-[13px] text-slate-600">{lleva(p)}{fuera(p) > 0 && ` · vendió ${fuera(p)} de la otra línea`}</p>
                  <div className="-mx-2 mt-0.5 flex justify-between gap-2">{abrir(p) ?? <span />}{metaDe(p)}</div>
                  {abierta === p.id && <div className="mt-1 rounded-xl bg-slate-50 px-3 py-1.5"><Vendidos lista={vendio(p)} /></div>}
                </li>
              ))}
            </ul>
            {asesores.length > 6 && (
              <button className="mt-2 text-sm font-semibold text-marca-700" onClick={() => setTodos(!todos)}>
                {todos ? 'Ver menos' : `Ver a los otros ${asesores.length - 6}`}
              </button>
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

/** Uno de seminuevos que vendió un nuevo, o al revés. */
function Cruzadas({ lista }: { lista: AutoVendido[] }) {
  const [todas, setTodas] = useState(false);
  if (!lista.length) return null;
  return (
    <Bloque titulo="Vendieron fuera de su línea" n={lista.length}>
      <Lista>
        {(todas ? lista : lista.slice(0, 5)).map((v) => (
          <li key={v.id}>
            <Link to={`/carros/${v.id}`} className="block px-3.5 py-2.5 hover:bg-slate-50">
              <span className="flex items-baseline justify-between gap-3">
                <b className="min-w-0 truncate text-[15px] text-slate-900">{v.seller_name}</b>
                <span className="shrink-0 text-[13px] text-slate-600">{diaBreve(diaMx(v.sold_at))}</span>
              </span>
              <span className="block text-[13px] text-slate-700">
                Es de {deLinea(v.seller_area)} y vendió un {v.condition}: <b className="font-semibold text-slate-900">{v.label}</b>
              </span>
              <span className="block text-[13px] text-slate-500">{v.agency_name}</span>
            </Link>
          </li>
        ))}
      </Lista>
      {lista.length > 5 && (
        <button className="mt-2 text-sm font-semibold text-marca-700" onClick={() => setTodas(!todas)}>
          {todas ? 'Ver menos' : `Ver las ${lista.length}`}
        </button>
      )}
    </Bloque>
  );
}

/** Todo el grupo en una tabla: un renglón por agencia. */
function PorAgencia({ d }: { d: MesaGerencia }) {
  const lista = [...d.agencias].sort((a, b) => (b.ventas ?? 0) - (a.ventas ?? 0) || b.monto - a.monto || b.inventario - a.inventario);
  const suma = (k: 'nuevos' | 'seminuevos' | 'monto' | 'inventario' | 'apartados' | 'lentos' | 'preparacion' | 'taller' | 'sin_registro') => lista.reduce((s, a) => s + a[k], 0);
  const rojo = (n: number) => (n ? 'font-semibold text-red-700' : 'text-slate-500');
  return (
    <Bloque titulo="Tus agencias este mes" n={lista.length} a="/ventas" ver="Ver reporte de ventas">
      <div className="tarjeta hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 text-[13px] text-slate-600">
            <tr className="[&>th]:px-3 [&>th]:py-2.5 [&>th]:text-right [&>th]:font-semibold [&>th:first-child]:text-left">
              <th>Agencia</th>
              {d.ventas && <><th className="w-32">Vendidos</th><th>Nuevos</th><th>Seminuevos</th><th>Monto</th></>}
              <th>En inventario</th>
              <th>Apartados</th>
              <th>Más de 45 días</th>
              <th>En preparación</th>
              <th>En taller</th>
              <th>Salidas sin registro</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 tabular-nums">
            {lista.map((a) => (
              <tr key={a.id} className="text-slate-800 hover:bg-slate-50 [&>td]:px-3 [&>td]:py-2.5 [&>td]:text-right [&>td:first-child]:text-left">
                <td><Link to={`/agencia/${a.id}`} className="font-semibold text-slate-900 hover:underline">{a.name}</Link></td>
                {d.ventas && (
                  <>
                    <td>
                      <Link to={`/ventas?agencia=${a.id}`} className="hover:underline"><b className="text-slate-900">{a.ventas}</b>{a.meta > 0 && <span className="text-slate-500"> de {a.meta}</span>}</Link>
                      {a.meta > 0 && <span className="mt-1 block"><Avance n={a.ventas ?? 0} meta={a.meta} /></span>}
                    </td>
                    <td>{a.nuevos}</td>
                    <td>{a.seminuevos}</td>
                    <td className="whitespace-nowrap">{precioCorto(a.monto)}</td>
                  </>
                )}
                <td>{a.inventario}</td>
                <td>{a.apartados}</td>
                <td>{a.lentos}</td>
                <td>{a.preparacion}</td>
                <td>{a.taller}</td>
                <td className={rojo(a.sin_registro)}>{a.sin_registro}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t-2 border-slate-300 font-bold text-slate-900 tabular-nums">
            <tr className="[&>td]:px-3 [&>td]:py-2.5 [&>td]:text-right [&>td:first-child]:text-left">
              <td>Todo el grupo</td>
              {d.ventas && <><td>{d.ventas.mes}</td><td>{suma('nuevos')}</td><td>{suma('seminuevos')}</td><td className="whitespace-nowrap">{precioCorto(suma('monto'))}</td></>}
              <td>{suma('inventario')}</td><td>{suma('apartados')}</td><td>{suma('lentos')}</td><td>{suma('preparacion')}</td><td>{suma('taller')}</td><td>{suma('sin_registro')}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <ul className="space-y-2.5 md:hidden">
        {lista.map((a) => (
          <li key={a.id}>
            <Link to={`/agencia/${a.id}`} className="tarjeta block p-3.5">
              <span className="flex items-baseline justify-between gap-3">
                <b className="min-w-0 truncate text-slate-900">{a.name}</b>
                {d.ventas && <b className="shrink-0 text-slate-900 tabular-nums">{precioCorto(a.monto)}</b>}
              </span>
              {d.ventas && (
                <span className="mt-0.5 block text-sm text-slate-700">
                  {a.ventas ? `${autos(a.ventas)}${a.meta ? ` de ${a.meta}` : ''}: ${[a.nuevos && `${a.nuevos} ${a.nuevos === 1 ? 'nuevo' : 'nuevos'}`, a.seminuevos && `${a.seminuevos} ${a.seminuevos === 1 ? 'seminuevo' : 'seminuevos'}`].filter(Boolean).join(' y ')}` : 'Sin ventas este mes'}
                </span>
              )}
              {d.ventas && a.meta > 0 && <span className="mt-2 block"><Avance n={a.ventas ?? 0} meta={a.meta} /></span>}
              <span className="mt-2 block text-[13px] text-slate-600">
                {[`${a.inventario} en inventario`, a.lentos && `${a.lentos} con más de 45 días`, a.preparacion && `${a.preparacion} en preparación`, a.taller && `${a.taller} en taller`].filter(Boolean).join(' · ')}
              </span>
              {a.sin_registro > 0 && (
                <span className="mt-1 flex items-center gap-1 text-[13px] font-semibold text-red-700"><AlertTriangle className="size-3.5" /> {a.sin_registro} {a.sin_registro === 1 ? 'salida' : 'salidas'} sin registro</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[13px] text-slate-600">Ventas de este mes. La meta de cada agencia es la suma de las metas de sus asesores. Las salidas sin registro son de los últimos 7 días.</p>
    </Bloque>
  );
}

function DeGerencia({ d, recargar }: { d: MesaGerencia; recargar: () => void }) {
  const { yo, usa } = useSesion();
  const c = d.cifras;
  const porMes = d.ventas && (
    <Bloque titulo="Vendidos por mes" a="/ventas" ver="Ver reporte">
      <PorMes meses={d.ventas.meses} conMonto />
    </Bloque>
  );
  return (
    <>
      <Cara d={d}>
        {d.ventas && (
          <Cifra
            icono={BadgeDollarSign}
            nombre="Vendido este mes"
            valor={precioCorto(d.ventas.monto)}
            detalle={`${autos(d.ventas.mes)}${d.alcance.linea ? `, solo ${d.alcance.linea.toLowerCase()}` : ''}`}
            a="/ventas"
          />
        )}
        <Cifra icono={CarFront} nombre="En inventario" valor={c.inventario} detalle={`${c.apartados} ${c.apartados === 1 ? 'apartado' : 'apartados'}, ${c.por_entregar} por entregar`} a="/buscar" />
        <Cifra icono={Hourglass} nombre="Más de 45 días" valor={c.lentos} detalle={c.lentos ? 'Sin venderse' : 'Ninguno se atora'} a={yo?.permissions.includes('costos.ver') && usa('rotacion') ? '/rotacion' : undefined} />
        <Cifra
          icono={DoorOpen}
          nombre="Salidas sin registro"
          valor={c.sin_registro}
          detalle={c.sin_registro ? 'Esta semana, por la caseta' : 'Ninguna esta semana'}
          alerta={c.sin_registro > 0}
          a={yo?.permissions.includes('caseta.revisar') ? '/caseta' : undefined}
        />
      </Cara>
      {d.alcance.todas ? (
        <>
          <PrimerosPasos corto />
          <PorAgencia d={d} />
          <div className="grid gap-5 xl:grid-cols-2">
            <div className="space-y-5">{porMes}</div>
            <div className="space-y-5"><Cruzadas lista={d.cruzadas} /></div>
          </div>
          <Pendientes titulo="Lo que hay que revisar" menos={['prospectos', 'citas']} />
        </>
      ) : (
        <Columnas
          trabajo={
            <>
              <Equipo d={d} recargar={recargar} />
              {porMes}
            </>
          }
          hoy={
            <>
              <Cruzadas lista={d.cruzadas} />
              <Pendientes menos={['prospectos', 'citas']} />
            </>
          }
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Lavado y preparación: lo que hay que dejar listo, por etapa

function DePreparacion({ d, recargar }: { d: MesaPreparacion; recargar: () => void }) {
  const { usa } = useSesion();
  const { enviando, error, enviar } = useEnviar();
  const [otra, setOtra] = useState<PasoMesa | null>(null);
  const tarde = d.autos.filter((x) => x.tarde).length;
  const paso = (x: PasoMesa) => {
    const i = ETAPAS.findIndex((e) => e.clave === x.stage);
    return ETAPAS[i + 1] ?? null;
  };
  return (
    <>
      <Cara d={d}>
        <Cifra icono={SprayCan} nombre="Por preparar" valor={d.autos.length} detalle="En tus agencias" />
        <Cifra icono={Hourglass} nombre="Atrasados" valor={tarde} detalle={tarde ? 'Empieza por estos' : 'Vas a tiempo'} alerta={tarde > 0} />
        <Cifra icono={PackageCheck} nombre="Listos esta semana" valor={d.listos_7} detalle="Ya se pueden vender" />
      </Cara>
      {error && <MensajeError texto={error} />}
      {!d.autos.length && <Nada>No hay autos por preparar. Cuando llegue un seminuevo, sale aquí.</Nada>}
      {d.autos.length > 0 && (
        <Bloque titulo="Por hacer" n={d.autos.length}>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {[...d.autos].sort((p, q) => Number(!!q.tarde) - Number(!!p.tarde)).map((x) => {
                const sigue = paso(x);
                return (
                  <li key={x.id} className="tarjeta flex flex-col p-3.5">
                    <Link to={`/carros/${x.id}`} className="flex gap-3">
                      <FotoCarro fotoId={x.cover} color={x.color} className="h-14 w-20 shrink-0 rounded-lg" />
                      <span className="min-w-0 flex-1">
                        <b className="block truncate text-slate-900">{x.label}</b>
                        <span className="block truncate text-[13px] text-slate-600">{[x.color, x.plates].filter(Boolean).join(' · ')}</span>
                        <span className="block truncate text-[13px] text-slate-600">{[x.agency_name ?? 'En camino', x.spot && `lugar ${x.spot}`].filter(Boolean).join(', ')}</span>
                      </span>
                    </Link>
                    <p className="mt-2.5 rounded-lg bg-violet-50 px-2.5 py-1.5 text-[13px] font-semibold text-violet-900">Le toca: {nombreEtapa(x.stage).toLowerCase()}</p>
                    <p className={`mt-2 text-[13px] ${x.tarde ? 'font-semibold text-red-700' : 'text-slate-600'}`}>
                      {x.dias ? `Lleva ${x.dias} ${x.dias === 1 ? 'día' : 'días'} aquí` : 'Llegó hoy a esta etapa'}{x.tarde && ', va atrasado'}
                    </p>
                    {x.nota && <p className="mt-1 text-sm text-slate-700">{x.nota}</p>}
                    <div className="mt-auto pt-3">
                      <button className="btn-primario w-full" disabled={enviando} onClick={() => enviar(() => api(`/preparacion/${x.id}`, { body: { stage: sigue?.clave ?? 'listo', desde: x.stage } })).then((ok) => ok && recargar())}>
                        <Check className="size-4" /> {sigue ? <>Ya quedó, sigue {sigue.nombre.toLowerCase()}</> : 'Listo para venderse'}
                      </button>
                      <div className="mt-1.5 flex justify-between text-[13px] font-semibold text-marca-700">
                        <button className="inline-flex items-center gap-1 py-1.5" onClick={() => setOtra(x)}><ArrowRight className="size-4" /> Otra etapa o nota</button>
                        {usa('danos') && <Link className="inline-flex items-center gap-1 py-1.5" to={`/carros/${x.id}?hacer=dano`}><ShieldAlert className="size-4" /> Anotar golpe</Link>}
                      </div>
                    </div>
                  </li>
                );
              })}
          </ul>
        </Bloque>
      )}
      <Pendientes titulo="También te toca" />
      {otra && <ModalEtapa id={otra.id} auto={otra.label} actual={otra.stage} cerrar={() => setOtra(null)} hecho={() => (setOtra(null), recargar())} />}
    </>
  );
}

// ---------------------------------------------------------------------------
// Taller: qué autos tiene, qué hacerle a cada uno y a dónde regresan

function DeTaller({ d, recargar }: { d: MesaTaller; recargar: () => void }) {
  const hoy = diaMx();
  const aqui = (o: MesaTaller['ordenes'][number]) => o.car_agency_id === o.agency_id && !o.car_to_agency_id;
  const estan = d.ordenes.filter(aqui);
  const faltan = d.ordenes.filter((o) => !aqui(o));
  const tarde = d.ordenes.filter((o) => o.promised_on && o.promised_on < hoy).length;
  const cosas = estan.reduce((s, o) => s + o.tasks.filter((x) => !x.at).length, 0);
  return (
    <>
      <Cara d={d}>
        <Cifra icono={Wrench} nombre="En el taller" valor={estan.length} detalle={`${cosas} ${cosas === 1 ? 'cosa' : 'cosas'} por hacer`} />
        <Cifra icono={Truck} nombre="Por llegar" valor={faltan.length + d.llegan.length} detalle="Ya te los asignaron" />
        <Cifra icono={Hourglass} nombre="Atrasados" valor={tarde} detalle={tarde ? 'Pasó la fecha prometida' : 'Vas a tiempo'} alerta={tarde > 0} />
        <Cifra icono={PackageCheck} nombre="Terminados" valor={d.terminadas_30} detalle="En 30 días" a="/taller" />
      </Cara>
      <Bloque titulo="Están aquí" n={estan.length}>
        {estan.length ? <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{estan.map((o) => <OrdenDeTaller key={o.id} o={o} hecho={recargar} />)}</ul> : <Nada>Ningún auto en el taller.</Nada>}
      </Bloque>
      {faltan.length > 0 && (
        <Bloque titulo="Todavía no llegan" n={faltan.length}>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{faltan.map((o) => <OrdenDeTaller key={o.id} o={o} hecho={recargar} />)}</ul>
        </Bloque>
      )}
      {d.llegan.length > 0 && (
        <Bloque titulo="Vienen sin orden de trabajo" n={d.llegan.length}>
          <Lista>{d.llegan.map((c) => <FilaAuto key={c.id} c={c} abajo={`Desde ${c.agency_name ?? 'la agencia'}${c.nota ? ` · lo trae ${c.nota}` : ''}`} lado={hace(c.cuando!)} />)}</Lista>
        </Bloque>
      )}
    </>
  );
}
