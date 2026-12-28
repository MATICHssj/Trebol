import { ArrowRight, ArrowRightLeft, Check, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import type { Solicitud } from '../../shared/clientes';
import { api } from '../api';
import { diaCorto, Pestanas, PieFormulario, useEnviar } from '../apoyo';
import { Campo, Cargando, Encabezado, MensajeError, Modal, Vacio } from '../componentes/ui';
import { hace, useDatos } from '../util';

const ESTADO: Record<Solicitud['status'], [string, string]> = {
  pendiente: ['Falta responder', 'bg-amber-100 text-amber-900'],
  aceptada: ['Aceptada, falta mandarlo', 'bg-sky-100 text-sky-800'],
  enviada: ['Ya salió', 'bg-exito-100 text-exito-800'],
  rechazada: ['No se pudo', 'bg-slate-200 text-slate-700'],
  cancelada: ['Cancelada', 'bg-slate-200 text-slate-700'],
};
type Accion = { s: Solicitud; que: 'si' | 'no' | 'cancelar' };

/** Autos que una agencia le pide a otra. */
export function Solicitudes() {
  const { datos, error, cargando, recargar } = useDatos(() => api<Solicitud[]>('/solicitudes'), [], 30_000);
  const [ver, setVer] = useState<'abiertas' | 'cerradas'>('abiertas');
  const [accion, setAccion] = useState<Accion | null>(null);
  const [nota, setNota] = useState('');
  const { enviando, error: errorA, setError, enviar } = useEnviar();
  const abierta = (s: Solicitud) => s.status === 'pendiente' || s.status === 'aceptada';
  const lista = (datos ?? []).filter((s) => abierta(s) === (ver === 'abiertas'));
  const abrir = (a: Accion) => (setNota(''), setError(null), setAccion(a));
  return (
    <div>
      <Encabezado titulo="Pedidos entre agencias" subtitulo="Cuando un cliente quiere un auto que está en otra agencia. Se pide desde la ficha del auto." />
      <Pestanas
        valor={ver}
        elegir={setVer}
        opciones={[
          { valor: 'abiertas', nombre: 'Abiertos', n: datos?.filter(abierta).length },
          { valor: 'cerradas', nombre: 'Anteriores' },
        ]}
      />
      {error && <MensajeError texto={error} reintentar={() => recargar()} />}
      {cargando && !datos ? (
        <Cargando />
      ) : lista.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {lista.map((s) => (
            <li key={s.id} className="tarjeta min-w-0 p-4">
              <div className="flex items-start justify-between gap-2">
                <Link to={`/carros/${s.car_id}`} className="min-w-0 truncate font-bold text-slate-900 hover:underline">
                  {s.car_label} <span className="font-normal text-slate-500">{s.car_color}</span>
                </Link>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${ESTADO[s.status][1]}`}>{ESTADO[s.status][0]}</span>
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm text-slate-700">
                {s.from_agency_name} <ArrowRight className="size-4 text-violet-600" /> <b>{s.to_agency_name}</b>
              </p>
              <p className="text-xs text-slate-500">
                Lo pidió {s.created_by_name} {hace(s.created_at)}
                {s.needed_on ? `, para el ${diaCorto(s.needed_on)}` : ''}
              </p>
              {s.notes && <p className="mt-1 text-sm text-slate-700">{s.notes}</p>}
              {s.answer && (
                <p className="mt-1 text-sm text-slate-700">
                  <b>{s.answered_by_name ?? 'Respuesta'}:</b> {s.answer}
                </p>
              )}
              {(s.puede_responder || s.puede_cancelar) && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {s.puede_responder && (
                    <>
                      <button className="btn-primario px-3 py-1.5 text-xs" onClick={() => abrir({ s, que: 'si' })}>
                        <Check className="size-3.5" /> Sí, lo mandamos
                      </button>
                      <button className="btn-secundario px-3 py-1.5 text-xs" onClick={() => abrir({ s, que: 'no' })}>
                        <X className="size-3.5" /> No se puede
                      </button>
                    </>
                  )}
                  {s.puede_cancelar && (
                    <button className="btn-secundario px-3 py-1.5 text-xs" onClick={() => abrir({ s, que: 'cancelar' })}>
                      Cancelar pedido
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        !error && <Vacio icono={<ArrowRightLeft className="size-7" />} titulo={ver === 'abiertas' ? 'No hay autos pedidos' : 'Todavía no hay pedidos anteriores'} />
      )}
      <Modal titulo={accion?.que === 'si' ? 'Sí, lo mandamos' : accion?.que === 'no' ? 'No se puede mandar' : 'Cancelar el pedido'} abierto={!!accion} cerrar={() => setAccion(null)}>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const { s, que } = accion!;
            const ok = await enviar(() => (que === 'cancelar' ? api(`/solicitudes/${s.id}/cancelar`, { body: {} }) : api(`/solicitudes/${s.id}/responder`, { body: { si: que === 'si', answer: nota } })));
            if (ok) setAccion(null);
            recargar(true);
          }}
        >
          <p className="text-sm text-slate-600">
            <b className="text-slate-900">{accion?.s.car_label}</b> para {accion?.s.to_agency_name}.
            {accion?.que === 'si' && ' Cuando alguien se lo lleve, registra la salida en la ficha del auto y este pedido se cierra solo.'}
          </p>
          {accion?.que !== 'cancelar' && (
            <Campo etiqueta={accion?.que === 'no' ? '¿Por qué? *' : 'Nota (opcional)'}>
              <input className="entrada" required={accion?.que === 'no'} maxLength={300} value={nota} onChange={(e) => setNota(e.target.value)} placeholder={accion?.que === 'no' ? 'Ej. Lo viene a ver un cliente hoy' : 'Ej. Sale mañana a las 10'} />
            </Campo>
          )}
          <PieFormulario error={errorA} enviando={enviando} cancelar={() => setAccion(null)} boton={accion?.que === 'cancelar' ? 'Cancelar el pedido' : 'Responder'} />
        </form>
      </Modal>
    </div>
  );
}
