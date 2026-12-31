import { CalendarDays, CalendarPlus, Check, ChevronLeft, ChevronRight, Gauge, Pencil, UserX, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { administraPersonal } from '../../shared/roles';
import { Link, useSearchParams } from 'react-router';
import type { Cita, EstadoCita } from '../../shared/tipos';
import { MINUTOS_PRUEBA } from '../../shared/operacion';
import { api } from '../api';
import { Contacto, diaCercano, diaMx, horaMx, PieFormulario, sumarDias, useEnviar } from '../apoyo';
import { ModalCita } from '../componentes/ModalCita';
import { Campo, Cargando, Encabezado, FotoCarro, MensajeError, Modal, Vacio } from '../componentes/ui';
import { useSesion } from '../sesion';
import { hace, horasDesde, useDatos } from '../util';
import { GRUPO } from '../grupo';

const ESTADO: Record<EstadoCita, { nombre: string; color: string }> = {
  agendada: { nombre: 'Agendada', color: 'bg-marca-100 text-marca-800' },
  en_prueba: { nombre: 'En prueba', color: 'bg-sky-100 text-sky-800' },
  hecha: { nombre: 'Hecha', color: 'bg-exito-100 text-exito-800' },
  no_vino: { nombre: 'No vino', color: 'bg-slate-200 text-slate-700' },
  cancelada: { nombre: 'Cancelada', color: 'bg-slate-200 text-slate-700' },
};
type Accion = { cita: Cita; que: 'salir' | 'regreso' | 'hecha' | 'no_vino' | 'cancelada' };
const TITULO: Record<Accion['que'], string> = { salir: 'Sale a prueba de manejo', regreso: 'Regresó de la prueba', hecha: 'La cita ya fue', no_vino: 'El cliente no vino', cancelada: 'Cancelar la cita' };

/** Agenda de citas y pruebas de manejo. */
export function Citas() {
  const { yo } = useSesion();
  const [p, setP] = useSearchParams();
  const hoy = diaMx();
  const dia = p.get('dia') ?? hoy;
  const atrasadas = p.get('ver') === 'pendientes';
  const [mias, setMias] = useState(yo?.role === 'vendedor');
  const [nueva, setNueva] = useState(false);
  const jefe = !!yo && administraPersonal(yo);
  const pideNueva = p.has('nuevo');
  useEffect(() => {
    if (pideNueva) (setNueva(true), setP({}, { replace: true }));
  }, [pideNueva, setP]);
  const [cambiar, setCambiar] = useState<Cita | null>(null);
  const [accion, setAccion] = useState<Accion | null>(null);
  const { datos, error, cargando, recargar } = useDatos(
    () => api<Cita[]>(`/citas?desde=${atrasadas ? sumarDias(hoy, -30) : dia}&hasta=${atrasadas ? hoy : sumarDias(dia, 6)}${mias ? '&de=mias' : ''}`),
    [dia, mias, atrasadas],
    30_000,
  );
  const confirmando = useEnviar();
  const enPrueba = (datos ?? []).filter((x) => x.status === 'en_prueba');
  const lista = (datos ?? []).filter((x) => x.status !== 'en_prueba' && (!atrasadas || (x.status === 'agendada' && Date.parse(x.starts_at) < Date.now())));
  const dias = [...new Set(lista.map((x) => diaMx(x.starts_at)))].sort();
  const mover = (d: string) => setP(d === hoy ? {} : { dia: d }, { replace: true });
  const fin = () => {
    setNueva(false);
    setCambiar(null);
    setAccion(null);
    recargar(true);
  };

  const tarjeta = (x: Cita) => {
    const paso = x.status === 'agendada' && Date.parse(x.starts_at) < Date.now() - 3_600_000;
    const porConfirmar = x.status === 'agendada' && !!x.to_confirm && !paso;
    const larga = x.status === 'en_prueba' && horasDesde(x.out_at!) * 60 > MINUTOS_PRUEBA;
    return (
      <li key={x.id} className={`tarjeta p-3 ${larga ? 'border-red-200 bg-red-50/50' : x.status === 'en_prueba' ? 'border-sky-200 bg-sky-50/50' : ''}`}>
        <div className="flex gap-3">
          <div className="w-16 shrink-0 pt-0.5 text-center">
            <div className="text-[15px] leading-tight font-extrabold text-slate-900 tabular-nums">{horaMx(x.status === 'en_prueba' ? x.out_at! : x.starts_at)}</div>
            <div className="text-[11px] font-medium text-slate-500">{x.status === 'en_prueba' ? 'salió' : x.kind === 'prueba' ? 'prueba' : 'visita'}</div>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <b className="min-w-0 truncate text-slate-900">{x.client_name}</b>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${paso ? 'bg-red-100 text-red-800' : porConfirmar ? 'bg-amber-100 text-amber-900' : ESTADO[x.status].color}`}>{paso ? '¿Qué pasó?' : porConfirmar ? 'Por confirmar' : ESTADO[x.status].nombre}</span>
            </div>
            {x.car_id ? (
              <Link to={`/carros/${x.car_id}`} className="mt-0.5 flex items-center gap-2 text-sm font-medium text-marca-700 hover:underline">
                <FotoCarro fotoId={x.car_cover} color={x.car_color} className="h-7 w-10 shrink-0 rounded" />
                <span className="truncate">
                  {x.car_label}
                  {x.car_color ? ` · ${x.car_color}` : ''}
                </span>
              </Link>
            ) : (
              <p className="mt-0.5 text-sm text-slate-500">Todavía no elige auto</p>
            )}
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {x.seller_id === yo?.id ? 'Lo atiendes tú' : `Lo atiende ${x.seller_name}`} · {x.agency_name}
              {x.status === 'en_prueba' ? ` · ${hace(x.out_at!)}` : ''}
            </p>
            {(x.result ?? x.notes) && <p className="mt-1 text-sm text-slate-600">{x.result ?? x.notes}</p>}
          </div>
        </div>
        {(x.status === 'agendada' || x.status === 'en_prueba') && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
            <Contacto tel={x.client_phone} mensaje={`Hola ${x.client_name.split(' ')[0]}, te escribo de ${GRUPO.nombre}${x.car_label ? ` por el ${x.car_label}` : ''}.${porConfirmar ? ` ¿Te queda bien ${diaCercano(diaMx(x.starts_at)).toLowerCase()} a las ${horaMx(x.starts_at)}?` : ''}`} />
            <span className="ml-auto flex flex-wrap gap-1.5">
              {x.status === 'en_prueba' ? (
                <button className="btn-primario px-3 py-1.5 text-xs" onClick={() => setAccion({ cita: x, que: 'regreso' })}>
                  <Check className="size-3.5" /> Ya regresó
                </button>
              ) : (
                <>
                  <button className="btn-secundario px-2.5 py-1.5 text-xs" onClick={() => setCambiar(x)} aria-label="Cambiar la cita">
                    <Pencil className="size-3.5" />
                  </button>
                  <button className="btn-secundario px-2.5 py-1.5 text-xs" onClick={() => setAccion({ cita: x, que: paso ? 'no_vino' : 'cancelada' })}>
                    {paso ? <UserX className="size-3.5" /> : <X className="size-3.5" />} {paso ? 'No vino' : 'Cancelar'}
                  </button>
                  {porConfirmar ? (
                    <button className="btn-primario px-3 py-1.5 text-xs" disabled={confirmando.enviando} onClick={() => confirmando.enviar(() => api(`/citas/${x.id}/confirmar`, { method: 'POST' })).then(() => recargar(true))}>
                      <Check className="size-3.5" /> Ya la confirmé
                    </button>
                  ) : x.kind === 'prueba' ? (
                    <button className="btn-primario px-3 py-1.5 text-xs" onClick={() => setAccion({ cita: x, que: 'salir' })}>
                      <Gauge className="size-3.5" /> Sale a prueba
                    </button>
                  ) : (
                    <button className="btn-primario px-3 py-1.5 text-xs" onClick={() => setAccion({ cita: x, que: 'hecha' })}>
                      <Check className="size-3.5" /> Ya vino
                    </button>
                  )}
                </>
              )}
            </span>
          </div>
        )}
      </li>
    );
  };

  return (
    <div>
      <Encabezado
        titulo="Citas y pruebas de manejo"
        subtitulo="Quién viene, a ver qué auto y con quién. Aquí también se ve qué auto anda en prueba en este momento."
        acciones={
          <button className="btn-primario" onClick={() => setNueva(true)}>
            <CalendarPlus className="size-4" /> <span className="hidden sm:inline">Agendar cita</span>
            <span className="sm:hidden">Agendar</span>
          </button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {atrasadas ? (
          <button className="btn-secundario" onClick={() => setP({}, { replace: true })}>
            <ChevronLeft className="size-4" /> Ver la agenda
          </button>
        ) : (
          <div className="flex items-center gap-1">
            <button className="btn-secundario px-2.5" aria-label="Semana anterior" onClick={() => mover(sumarDias(dia, -7))}>
              <ChevronLeft className="size-4" />
            </button>
            <input type="date" className="entrada w-40" value={dia} onChange={(e) => e.target.value && mover(e.target.value)} aria-label="Desde qué día" />
            <button className="btn-secundario px-2.5" aria-label="Semana siguiente" onClick={() => mover(sumarDias(dia, 7))}>
              <ChevronRight className="size-4" />
            </button>
            {dia !== hoy && (
              <button className="btn-secundario" onClick={() => mover(hoy)}>
                Hoy
              </button>
            )}
          </div>
        )}
        {jefe && <label className="ml-auto inline-flex items-center gap-2 text-sm font-medium text-slate-700">
          <input type="checkbox" className="size-5 accent-marca-700" checked={mias} onChange={(e) => setMias(e.target.checked)} /> Solo las mías
        </label>}
      </div>

      {error && <MensajeError texto={error} reintentar={() => recargar()} />}
      {confirmando.error && <MensajeError texto={confirmando.error} />}
      {cargando && !datos ? (
        <Cargando />
      ) : (
        <div className="space-y-5">
          {enPrueba.length > 0 && !atrasadas && (
            <section>
              <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-sky-900">
                <Gauge className="size-4" /> En prueba de manejo ahora
              </h2>
              <ul className="grid gap-2 md:grid-cols-2">{enPrueba.map(tarjeta)}</ul>
            </section>
          )}
          {dias.map((d) => (
            <section key={d}>
              <h2 className={`mb-2 text-sm font-bold ${d === hoy ? 'text-marca-800' : 'text-slate-700'}`}>{diaCercano(d)}</h2>
              <ul className="grid gap-2 md:grid-cols-2">{lista.filter((x) => diaMx(x.starts_at) === d).map(tarjeta)}</ul>
            </section>
          ))}
          {!lista.length && (
            <Vacio icono={<CalendarDays className="size-7" />} titulo={atrasadas ? 'No quedó ninguna cita sin atender' : 'No hay citas en estos 7 días'} texto={atrasadas ? undefined : 'Agenda una aquí o desde la ficha de un auto.'} />
          )}
        </div>
      )}
      <ModalCita abierto={nueva || !!cambiar} modo="cita" cita={cambiar} cerrar={() => (setNueva(false), setCambiar(null))} hecho={fin} />
      <ModalAccion accion={accion} cerrar={() => setAccion(null)} hecho={fin} />
    </div>
  );
}

function ModalAccion({ accion, cerrar, hecho }: { accion: Accion | null; cerrar: () => void; hecho: () => void }) {
  const { enviando, error, enviar } = useEnviar();
  const [nota, setNota] = useState('');
  const [licencia, setLicencia] = useState(false);
  const que = accion?.que;
  return (
    <Modal titulo={que ? TITULO[que] : ''} abierto={!!accion} cerrar={cerrar}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const id = accion!.cita.id;
          const ok = await enviar(() =>
            que === 'salir'
              ? api(`/citas/${id}/salir`, { body: { licencia } })
              : que === 'regreso'
                ? api(`/citas/${id}/regreso`, { body: { result: nota } })
                : api(`/citas/${id}/cerrar`, { body: { status: que, result: nota } }),
          );
          if (ok) {
            setNota('');
            setLicencia(false);
            hecho();
          }
        }}
      >
        <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
          <b className="text-slate-900">{accion?.cita.client_name}</b>
          {accion?.cita.car_label ? ` · ${accion.cita.car_label}` : ''}
        </p>
        {que === 'salir' ? (
          <label className="flex items-start gap-3 rounded-xl bg-amber-50 p-3 text-sm text-slate-800 ring-1 ring-amber-200">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-amber-600" checked={licencia} onChange={(e) => setLicencia(e.target.checked)} />
            <span>
              <b>Revisé su licencia de manejo</b> y está vigente.
            </span>
          </label>
        ) : (
          <Campo etiqueta={que === 'cancelada' ? '¿Por qué? (opcional)' : que === 'no_vino' ? 'Nota (opcional)' : '¿Cómo le fue? (opcional)'}>
            <input className="entrada" value={nota} onChange={(e) => setNota(e.target.value)} maxLength={500} placeholder={que === 'regreso' || que === 'hecha' ? 'Ej. Le gustó, quiere cotización' : ''} />
          </Campo>
        )}
        <PieFormulario error={error} enviando={enviando} cancelar={cerrar} desactivado={que === 'salir' && !licencia} boton={que === 'salir' ? 'Registrar salida' : que === 'cancelada' ? 'Cancelar la cita' : 'Guardar'} />
      </form>
    </Modal>
  );
}
