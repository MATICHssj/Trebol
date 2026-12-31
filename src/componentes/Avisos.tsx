import { ArrowRightLeft, Bell, CalendarDays, CarFront, ClipboardCheck, Contact, DoorOpen, FileText, Gauge, Handshake, KeyRound, MoonStar, ShieldAlert, SprayCan, TriangleAlert, Truck, UserCheck, Wrench, X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { cerrarNuevo, marcarLeidos, useAvisos } from '../avisos';
import { DEMO } from '../modo';

const ICONO: Record<string, ReactNode> = {
  salida: <Truck className="size-5" />,
  llegada: <ArrowRightLeft className="size-5" />,
  apartado: <Handshake className="size-5" />,
  venta: <Handshake className="size-5" />,
  entrega: <KeyRound className="size-5" />,
  cita: <CalendarDays className="size-5" />,
  prueba: <Gauge className="size-5" />,
  taller: <Wrench className="size-5" />,
  avaluo: <ClipboardCheck className="size-5" />,
  papeles: <FileText className="size-5" />,
  guardia: <MoonStar className="size-5" />,
  aviso: <TriangleAlert className="size-5" />,
  caseta: <DoorOpen className="size-5" />,
  preparacion: <SprayCan className="size-5" />,
  llaves: <KeyRound className="size-5" />,
  seguimiento: <Contact className="size-5" />,
  busca: <CarFront className="size-5" />,
  dano: <ShieldAlert className="size-5" />,
  solicitud: <ArrowRightLeft className="size-5" />,
  cuentas: <UserCheck className="size-5" />,
};
export const iconoAviso = (k: string) => ICONO[k] ?? <Bell className="size-5" />;

/** Campana con lo que falta por leer. */
export function Campana({ className = '' }: { className?: string }) {
  const { sin_leer } = useAvisos();
  return (
    <Link to="/avisos" className={`relative grid size-10 place-items-center rounded-full text-white hover:bg-white/10 ${className}`} aria-label={sin_leer ? `Avisos: ${sin_leer} sin leer` : 'Avisos'}>
      <Bell className="size-5" />
      {sin_leer > 0 && <span className="absolute top-0.5 right-0 min-w-5 rounded-full bg-red-600 px-1 text-center text-[11px] leading-5 font-bold text-white ring-2 ring-white/30">{sin_leer > 9 ? '9+' : sin_leer}</span>}
    </Link>
  );
}

/** El aviso que acaba de llegar, arriba de la pantalla como una notificación del celular. */
export function AvisoNuevo() {
  const { nuevo } = useAvisos();
  const navegar = useNavigate();
  useEffect(() => {
    if (!nuevo) return;
    const t = window.setTimeout(cerrarNuevo, 9000);
    return () => window.clearTimeout(t);
  }, [nuevo]);
  if (!nuevo) return null;
  return (
    <div className="no-imprimir pt-seguro pointer-events-none fixed inset-x-0 top-2 z-[60] flex justify-center px-3 md:top-auto md:bottom-5 md:left-64 md:justify-start md:px-6" role="status">
      <div className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl bg-white p-3 shadow-2xl ring-1 ring-slate-200">
        <button
          className="flex min-w-0 flex-1 items-start gap-3 text-left"
          onClick={() => {
            marcarLeidos(nuevo.id);
            navegar(nuevo.link);
          }}
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-marca-700 text-white">{iconoAviso(nuevo.kind)}</span>
          <span className="min-w-0">
            <span className="block text-[11px] font-semibold text-slate-500">{DEMO ? 'Así llega al celular' : 'Aviso nuevo'}</span>
            <b className="block text-sm leading-snug text-slate-900">{nuevo.title}</b>
            {nuevo.body && <span className="block text-xs text-slate-600">{nuevo.body}</span>}
          </span>
        </button>
        <button className="-m-1 p-1 text-slate-400 hover:text-slate-700" onClick={cerrarNuevo} aria-label="Cerrar aviso">
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
