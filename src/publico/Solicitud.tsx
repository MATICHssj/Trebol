// Quien escaneó el auto deja su teléfono para que le llamen, o pide una cita. Le llega a un asesor de esa agencia.
import { CalendarCheck, CheckCircle2, Gauge, LoaderCircle, PhoneCall } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { CarroPublico } from '../../shared/tipos';
import { api } from '../api';
import { Campo, MensajeError } from '../componentes/ui';
import { GRUPO } from '../grupo';

type Quiere = 'info' | 'visita' | 'prueba';
const HORAS = Array.from({ length: 21 }, (_, i) => `${String(9 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
const hora12 = (h: string) => `${Number(h.slice(0, 2)) % 12 || 12}:${h.slice(3)} ${Number(h.slice(0, 2)) < 12 ? 'a.m.' : 'p.m.'}`;
const dia = (mas: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date(Date.now() + mas * 86_400_000));

/** `soloEjemplo`: la demo abierta en otro teléfono no tiene a quién mandarla. */
export function Solicitud({ c, soloEjemplo }: { c: CarroPublico; soloEjemplo: boolean }) {
  const opciones = [
    { valor: 'visita' as const, nombre: 'Ir a verlo', icono: <CalendarCheck className="size-5" />, si: c.pide.cita },
    { valor: 'prueba' as const, nombre: 'Probarlo', icono: <Gauge className="size-5" />, si: c.pide.cita },
    { valor: 'info' as const, nombre: 'Que me llamen', icono: <PhoneCall className="size-5" />, si: c.pide.info },
  ].filter((o) => o.si);
  const [quiere, setQuiere] = useState<Quiere>(opciones[0]?.valor ?? 'info');
  const [f, setF] = useState({ nombre: '', telefono: '', dia: dia(1), hora: '11:00', mensaje: '', privacidad: false, sitio: '' });
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState(false);
  if (!opciones.length) return null;
  const poner = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      if (!soloEjemplo) await api(`/publico/carros/${encodeURIComponent(c.id)}/solicitud`, { body: { ...f, quiere } });
      setListo(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  if (listo)
    return (
      <section id="cita" className="tarjeta scroll-mt-4 p-5 text-center" role="status">
        <CheckCircle2 className="mx-auto size-12 text-exito-600" aria-hidden />
        <h2 className="mt-2 text-xl font-extrabold">{soloEjemplo ? 'Así se envía' : quiere === 'info' ? 'Te vamos a llamar' : 'Recibimos tu cita'}</h2>
        <p className="mt-1 text-slate-700">
          {soloEjemplo
            ? 'Esto es una demostración: no se mandó nada ni se guardó tu teléfono. En la app real le llega en ese momento a un asesor.'
            : quiere === 'info'
              ? 'Un asesor te llama para darte más información de este auto.'
              : 'Un asesor te escribe o te llama para confirmar la hora.'}
        </p>
      </section>
    );

  return (
    <section id="cita" className="tarjeta scroll-mt-4 p-4">
      <h2 className="text-xl font-extrabold tracking-tight">¿Te interesa este auto?</h2>
      <p className="text-sm text-slate-600">Deja tus datos y un asesor te atiende.</p>
      <form onSubmit={enviar} className="mt-4 space-y-3">
        <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${opciones.length}, minmax(0, 1fr))` }}>
          {opciones.map((o) => (
            <button
              key={o.valor}
              type="button"
              aria-pressed={quiere === o.valor}
              onClick={() => setQuiere(o.valor)}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl px-1 text-sm font-semibold ring-1 ring-inset ${quiere === o.valor ? 'bg-marca-800 text-white ring-marca-800' : 'bg-white text-slate-700 ring-slate-300'}`}
            >
              {o.icono} {o.nombre}
            </button>
          ))}
        </div>
        {quiere !== 'info' && (
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Día">
              <input className="entrada" type="date" required min={dia(0)} max={dia(29)} value={f.dia} onChange={poner('dia')} />
            </Campo>
            <Campo etiqueta="Hora">
              <select className="entrada" value={f.hora} onChange={poner('hora')}>
                {HORAS.map((h) => (
                  <option key={h} value={h}>
                    {hora12(h)}
                  </option>
                ))}
              </select>
            </Campo>
          </div>
        )}
        <Campo etiqueta="Tu nombre">
          <input className="entrada" required maxLength={80} autoComplete="name" value={f.nombre} onChange={poner('nombre')} />
        </Campo>
        <Campo etiqueta="Tu teléfono (10 dígitos)">
          <input className="entrada" required type="tel" inputMode="tel" maxLength={20} autoComplete="tel-national" value={f.telefono} onChange={poner('telefono')} />
        </Campo>
        <Campo etiqueta="¿Qué quieres saber? (opcional)">
          <input className="entrada" maxLength={300} value={f.mensaje} onChange={poner('mensaje')} placeholder="Ej. ¿Aceptan mi auto a cuenta?" />
        </Campo>
        <input className="hidden" tabIndex={-1} autoComplete="off" aria-hidden name="sitio" value={f.sitio} onChange={poner('sitio')} />
        <label className="flex items-start gap-3 text-sm text-slate-700">
          <input type="checkbox" required className="mt-0.5 size-5 shrink-0 accent-marca-700" checked={f.privacidad} onChange={(e) => setF((x) => ({ ...x, privacidad: e.target.checked }))} />
          <span>
            Acepto que {GRUPO.nombre} use mi nombre y teléfono para atenderme por este auto.
            {!soloEjemplo && (
              <>
                {' '}
                <a className="font-semibold text-marca-700 underline" href={`${import.meta.env.BASE_URL}privacidad`} target="_blank" rel="noopener">
                  Aviso de privacidad
                </a>
              </>
            )}
          </span>
        </label>
        {error && <MensajeError texto={error} />}
        <button className="btn-primario w-full py-3 text-base" disabled={enviando}>
          {enviando && <LoaderCircle className="size-4 animate-spin" />}
          {quiere === 'info' ? 'Pedir que me llamen' : 'Agendar cita'}
        </button>
      </form>
    </section>
  );
}
