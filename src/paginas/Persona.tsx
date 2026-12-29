import { CarFront, ChevronRight, History, Mail, MessageCircle, Phone, Settings, Truck } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import type { EntradaRegistro } from '../../shared/tipos';
import { api } from '../api';
import { Cargando, Encabezado, MensajeError, Vacio } from '../componentes/ui';
import { useSesion } from '../sesion';
import { fecha, hace, useDatos } from '../util';
import { EntradaRegistroFila } from './Registro';
import { InsigniaRol } from './Usuarios';

interface Ficha {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  status: string;
  role: string;
  puesto: string;
  area: string | null;
  linea: string;
  agency_name: string | null;
  agencias: string | null;
  created_at: string;
  last_login_at: string | null;
  /** null: lo que ha hecho solo lo ven esa persona y sus gerentes */
  cifras: Record<string, number> | null;
  lleva_ahora: { car_id: string; car_label: string; color: string | null; desde: string; hacia: string | null }[];
}

const iniciales = (n: string) =>
  n
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

function whatsapp(tel: string) {
  const d = tel.replace(/\D/g, '');
  return `https://wa.me/${d.length === 10 ? `52${d}` : d}`;
}

function Cifra({ n, nombre, a }: { n: number | undefined; nombre: string; a: string }) {
  return (
    <Link to={a} className="rounded-2xl bg-white p-3 ring-1 ring-slate-200 transition hover:shadow-sm">
      <div className="text-2xl font-extrabold text-slate-900 tabular-nums">{n ?? 0}</div>
      <div className="text-xs font-medium text-slate-500">{nombre}</div>
    </Link>
  );
}

/** Ficha de una persona: puesto, agencias, cómo contactarla, qué carro lleva ahora y todo lo que ha hecho. */
export function Persona() {
  const { id = '' } = useParams();
  const { yo, puede } = useSesion();
  const ficha = useDatos(() => api<Ficha>(`/personas/${id}`), [id]);
  const actividad = useDatos(() => api<{ entradas: EntradaRegistro[] }>(`/registro?persona=${id}&limite=25`), [id]);
  const p = ficha.datos;
  if (ficha.cargando && !p) return <Cargando />;
  if (ficha.error && !p) return <MensajeError texto={ficha.error} reintentar={() => ficha.recargar()} />;
  if (!p) return null;
  const soyYo = yo?.id === p.id;
  const r = (tipo: string) => `/actividad?persona=${p.id}${tipo ? `&tipo=${tipo}` : ''}`;
  const contacto: { a: string; icono: ReactNode; t: string; externo?: boolean }[] = [
    ...(p.phone ? [{ a: `tel:${p.phone.replace(/\s/g, '')}`, icono: <Phone className="size-4" />, t: 'Llamar' }] : []),
    ...(p.phone ? [{ a: whatsapp(p.phone), icono: <MessageCircle className="size-4" />, t: 'WhatsApp', externo: true }] : []),
    { a: `mailto:${p.email}`, icono: <Mail className="size-4" />, t: 'Correo' },
  ];

  return (
    <div className="space-y-5">
      <Encabezado titulo={soyYo ? 'Mi ficha' : 'Ficha de la persona'} atras />

      <section className="tarjeta p-4">
        <div className="flex items-start gap-3">
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-marca-800 text-lg font-bold text-white">{iniciales(p.name)}</span>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl leading-tight font-extrabold text-slate-900">{p.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <InsigniaRol rol={p.role} linea={p.area} />
              {p.status !== 'activo' && <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-600">{p.status === 'pendiente' ? 'Pendiente' : 'Sin acceso'}</span>}
            </div>
            <p className="mt-1 text-sm text-slate-600">{p.agencias ?? 'Sin agencia asignada'}</p>
            <p className="text-xs text-slate-500">
              En la app desde {fecha(p.created_at)}
              {p.last_login_at && ` · entró por última vez ${hace(p.last_login_at)}`}
            </p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {contacto.map((x) => (
            <a key={x.t} href={x.a} className="btn-secundario px-3" {...(x.externo ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
              {x.icono} {x.t}
            </a>
          ))}
          {soyYo ? (
            <Link to="/cuenta" className="btn-secundario px-3">
              <Settings className="size-4" /> Mis datos
            </Link>
          ) : (
            (puede('usuarios.gestionar') || puede('usuarios.agencia')) && (
              <Link to={`/personal?q=${encodeURIComponent(p.name)}`} className="btn-secundario px-3">
                <Settings className="size-4" /> Puesto y permisos
              </Link>
            )
          )}
        </div>
        {!p.phone && <p className="mt-2 text-xs text-slate-500">{soyYo ? 'Agrega tu teléfono en «Mis datos» para que te puedan llamar.' : 'No ha registrado teléfono.'}</p>}
      </section>

      {p.lleva_ahora.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-violet-200 bg-violet-50">
          {p.lleva_ahora.map((c) => (
            <Link key={c.car_id} to={`/carros/${c.car_id}`} className="flex items-center gap-3 p-3.5 hover:bg-violet-100/60">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet-600 text-white">
                <Truck className="size-5" />
              </span>
              <span className="min-w-0 flex-1 text-sm">
                <b className="block text-slate-900">
                  Lleva el {c.car_label}
                  {c.color ? ` ${c.color.toLowerCase()}` : ''}
                </b>
                <span className="text-violet-800">
                  Hacia {c.hacia ?? '—'} · salió {hace(c.desde)}
                </span>
              </span>
              <ChevronRight className="size-4 text-slate-400" />
            </Link>
          ))}
        </section>
      )}

      {p.cifras && (
        <>
      <section>
        <h2 className="mb-2 font-bold text-slate-900">Lo que ha hecho</h2>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
          <Cifra n={p.cifras!.ventas} nombre="Ventas" a={r('ventas')} />
          <Cifra n={p.cifras!.apartados} nombre="Apartados activos" a={`/buscar?estado=apartado`} />
          <Cifra n={p.cifras!.altas} nombre="Altas" a={r('altas')} />
          <Cifra n={p.cifras!.bajas} nombre="Bajas" a={r('bajas')} />
          <Cifra n={p.cifras!.salidas} nombre="Salidas registradas" a={r('traslados')} />
          <Cifra n={p.cifras!.recibidos} nombre="Llegadas confirmadas" a={r('traslados')} />
          <Cifra n={p.cifras!.llevados} nombre="Carros que llevó" a={`/movimientos?persona=${p.id}&dias=0`} />
          <Cifra n={p.cifras!.conteos} nombre="Conteos de patio" a={r('conteos')} />
          <Cifra n={p.cifras!.avisos} nombre="Avisos de ubicación" a={r('avisos')} />
        </div>
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-bold text-slate-900">Actividad reciente</h2>
          <Link to={r('')} className="text-sm font-semibold text-marca-700 hover:underline">
            Ver todo en el registro
          </Link>
        </div>
        {actividad.cargando && !actividad.datos ? (
          <Cargando />
        ) : actividad.datos?.entradas.length ? (
          <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
            {actividad.datos.entradas.map((e) => (
              <EntradaRegistroFila key={`${e.fuente}-${e.id}`} e={e} conFecha />
            ))}
          </ul>
        ) : (
          <Vacio icono={<History className="size-7" />} titulo="Todavía no ha hecho nada en la app" />
        )}
      </section>
        </>
      )}

      <p className="flex items-center gap-1.5 text-xs text-slate-500">
        <CarFront className="size-3.5" /> Toca cualquier nombre en la app para ver su ficha.
      </p>
    </div>
  );
}
