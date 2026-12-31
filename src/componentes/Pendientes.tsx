import { ArrowRightLeft, CalendarClock, Contact, CalendarDays, ClipboardCheck, FileText, Gauge, Handshake, ChevronDown, ChevronRight, CircleAlert, CircleCheck, ImageOff, Key, KeyRound, ListChecks, MoonStar, PackageCheck, RectangleEllipsis, Tag, Truck, UserCheck, Wrench } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { Pendiente } from '../../shared/tipos';
import { api } from '../api';
import { useDatos } from '../util';

const ICONO: Record<Pendiente['icono'], ReactNode> = {
  llegada: <PackageCheck className="size-5" />,
  llevas: <Truck className="size-5" />,
  demora: <CalendarClock className="size-5" />,
  aviso: <CircleAlert className="size-5" />,
  cuentas: <UserCheck className="size-5" />,
  foto: <ImageOff className="size-5" />,
  placas: <RectangleEllipsis className="size-5" />,
  precio: <Tag className="size-5" />,
  antiguo: <CalendarClock className="size-5" />,
  conteo: <ListChecks className="size-5" />,
  apartado: <Handshake className="size-5" />,
  cita: <CalendarDays className="size-5" />,
  prueba: <Gauge className="size-5" />,
  taller: <Wrench className="size-5" />,
  avaluo: <ClipboardCheck className="size-5" />,
  entrega: <KeyRound className="size-5" />,
  llaves: <Key className="size-5" />,
  papeles: <FileText className="size-5" />,
  guardia: <MoonStar className="size-5" />,
  cliente: <Contact className="size-5" />,
  solicitud: <ArrowRightLeft className="size-5" />,
};

const ESTILO: Record<Pendiente['nivel'], { tarjeta: string; icono: string }> = {
  urgente: { tarjeta: 'bg-white ring-red-200', icono: 'bg-red-600 text-white' },
  atencion: { tarjeta: 'bg-white ring-amber-200', icono: 'bg-amber-500 text-white' },
  info: { tarjeta: 'bg-white ring-slate-200', icono: 'bg-marca-100 text-marca-800' },
};

/** Cuántos se ven antes de «Ver los demás»: lo más urgente va primero */
const A_LA_VISTA = 3;

/** Llegadas por confirmar, avisos, cuentas por aprobar, conteos… `menos`: lo que la pantalla ya enseña en otra parte. */
export function Pendientes({ menos = [], titulo = 'Lo que te toca hoy' }: { menos?: string[]; titulo?: string }) {
  const [todos, setTodos] = useState(false);
  const { datos: recibidos } = useDatos(() => api<Pendiente[]>('/pendientes'), [], 30_000);
  const datos = recibidos?.filter((p) => !menos.some((m) => p.clave.startsWith(m)));
  if (!datos) return null;
  if (!datos.length && titulo !== 'Lo que te toca hoy') return null;
  if (!datos.length) {
    return (
      <p className="flex items-center gap-2 rounded-2xl bg-exito-50 px-4 py-3 text-sm font-medium text-exito-800 ring-1 ring-exito-200">
        <CircleCheck className="size-5 shrink-0" /> Estás al día: no tienes nada pendiente.
      </p>
    );
  }
  const urgentes = datos.filter((p) => p.nivel === 'urgente').length;
  return (
    <section aria-labelledby="titulo-pendientes">
      <h2 id="titulo-pendientes" className="mb-2 flex items-center gap-2 font-bold text-slate-900">
        {titulo}
        {urgentes > 0 && <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white tabular-nums">{urgentes}</span>}
      </h2>
      <div className="@container"><div className="grid gap-2 @xl:grid-cols-2">
        {(todos || datos.length <= A_LA_VISTA + 1 ? datos : datos.slice(0, A_LA_VISTA)).map((p) => (
          <Link key={p.clave} to={p.enlace} className={`flex min-w-0 items-center gap-3 rounded-2xl p-3 ring-1 transition hover:shadow-md ${ESTILO[p.nivel].tarjeta}`}>
            <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${ESTILO[p.nivel].icono}`}>{ICONO[p.icono]}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] leading-snug font-semibold text-slate-900">{p.titulo}</span>
              <span className="line-clamp-2 block text-[13px] text-slate-600">{p.detalle}</span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-slate-400" />
          </Link>
        ))}
      </div></div>
      {datos.length > A_LA_VISTA + 1 && (
        <button className="mx-auto mt-2 flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold text-marca-700 hover:bg-white" onClick={() => setTodos(!todos)} aria-expanded={todos}>
          {todos ? 'Ver menos' : `Ver los otros ${datos.length - A_LA_VISTA}`} <ChevronDown className={`size-4 transition ${todos ? 'rotate-180' : ''}`} />
        </button>
      )}
    </section>
  );
}
