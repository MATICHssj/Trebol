// Abrir, cambiar y cerrar órdenes de taller. Los usan la ficha del auto y la pantalla de Taller.
import { useEffect, useState } from 'react';
import type { OrdenTaller } from '../../shared/tipos';
import { api } from '../api';
import { diaMx, PieFormulario, useEnviar } from '../apoyo';
import { useAgencias } from '../datos';
import { useSesion } from '../sesion';
import { Campo, Modal } from './ui';

export function ModalOrden({ abierto, cerrar, hecho, carro, orden }: { abierto: boolean; cerrar: () => void; hecho: () => void; carro?: { id: string; titulo: string; disponible: boolean }; orden?: OrdenTaller | null }) {
  const talleres = useAgencias().filter((a) => a.kind === 'taller');
  const { enviando, error, setError, enviar } = useEnviar();
  const [f, setF] = useState({ taller: '', nombre: '', work: '', estimate: '', promised: '', marcar: true });
  useEffect(() => {
    if (!abierto) return;
    setError(null);
    setF(
      orden
        ? { taller: orden.agency_id ?? 'otro', nombre: orden.agency_id ? '' : orden.shop, work: orden.tasks.map((x) => x.n).join('\n'), estimate: orden.estimate?.toString() ?? '', promised: orden.promised_on ?? '', marcar: false }
        : { taller: '', nombre: '', work: '', estimate: '', promised: '', marcar: true },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const body = { agency_id: f.taller === 'otro' ? null : f.taller, shop_name: f.taller === 'otro' ? f.nombre : null, work: f.work, estimate: f.estimate, promised_on: f.promised || null };
    const ok = await enviar(() => (orden ? api(`/taller/${orden.id}`, { method: 'PUT', body }) : api('/taller', { body: { ...body, car_id: carro!.id, en_taller: f.marcar } })));
    if (ok) hecho();
  }
  return (
    <Modal titulo={orden ? 'Cambiar la orden' : 'Nueva orden de taller'} abierto={abierto} cerrar={cerrar}>
      <form onSubmit={guardar} className="space-y-3">
        <p className="rounded-xl bg-slate-50 p-3 text-sm font-semibold text-slate-900">{orden?.car_label ?? carro?.titulo}</p>
        <Campo etiqueta="¿Qué se le va a hacer? *" ayuda="Una cosa por renglón. El taller las va marcando.">
          <textarea className="entrada" rows={3} required value={f.work} onChange={(e) => setF({ ...f, work: e.target.value })} placeholder={'Cambiar balatas\nPulir faros'} maxLength={600} />
        </Campo>
        <Campo etiqueta="¿En qué taller? *">
          <select className="entrada" required value={f.taller} onChange={(e) => setF({ ...f, taller: e.target.value })}>
            <option value="" disabled>
              Elegir taller…
            </option>
            {talleres.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
            <option value="otro">Otro (escribir)</option>
          </select>
        </Campo>
        {f.taller === 'otro' && (
          <Campo etiqueta="Nombre del taller *">
            <input className="entrada" required value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} maxLength={120} />
          </Campo>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta="¿Cuánto cuesta?">
            <input className="entrada" inputMode="numeric" value={f.estimate} onChange={(e) => setF({ ...f, estimate: e.target.value })} placeholder="$" />
          </Campo>
          <Campo etiqueta="Prometido para">
            <input className="entrada" type="date" min={orden ? undefined : diaMx()} value={f.promised} onChange={(e) => setF({ ...f, promised: e.target.value })} />
          </Campo>
        </div>
        {!orden && carro?.disponible && (
          <label className="flex items-start gap-3 rounded-xl bg-orange-50 p-3 text-sm text-slate-800 ring-1 ring-orange-200">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-orange-600" checked={f.marcar} onChange={(e) => setF({ ...f, marcar: e.target.checked })} />
            <span>
              Marcarlo <b>«En taller»</b> mientras tanto, para que nadie lo ofrezca.
            </span>
          </label>
        )}
        <PieFormulario error={error} enviando={enviando} cancelar={cerrar} boton={orden ? 'Guardar' : 'Abrir orden'} />
      </form>
    </Modal>
  );
}

export function ModalCerrarOrden({ orden, cerrar, hecho, cancelada }: { orden: OrdenTaller | null; cerrar: () => void; hecho: () => void; cancelada?: boolean }) {
  const { puedeCarro } = useSesion();
  const { enviando, error, setError, enviar } = useEnviar();
  const [f, setF] = useState({ costo: '', notas: '', disponible: true });
  useEffect(() => {
    if (!orden) return;
    setError(null);
    setF({ costo: orden.estimate?.toString() ?? '', notas: '', disponible: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orden?.id, cancelada]);
  const edita = !!orden && puedeCarro('carros.editar', orden.car_condition);
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const ok = await enviar(() => api(`/taller/${orden!.id}/cerrar`, { body: { status: cancelada ? 'cancelada' : 'terminada', final_cost: f.costo, notes: f.notas, disponible: f.disponible } }));
    if (ok) hecho();
  }
  return (
    <Modal titulo={cancelada ? 'Cancelar la orden' : 'El taller ya terminó'} abierto={!!orden} cerrar={cerrar}>
      <form onSubmit={guardar} className="space-y-3">
        {!cancelada && orden && orden.tasks.length > 1 && orden.tasks.some((x) => !x.at) && (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950 ring-1 ring-amber-200">El taller no ha marcado: {orden.tasks.filter((x) => !x.at).map((x) => x.n).join(', ')}.</p>
        )}
        <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
          <b className="block text-slate-900">{orden?.car_label}</b>
          {orden?.work}
        </p>
        {edita && !cancelada && (
          <Campo etiqueta="¿Cuánto costó?" ayuda="Se suma a los gastos de este auto.">
            <input className="entrada" inputMode="numeric" value={f.costo} onChange={(e) => setF({ ...f, costo: e.target.value })} placeholder="$" />
          </Campo>
        )}
        <Campo etiqueta="Nota (opcional)">
          <input className="entrada" value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} placeholder={cancelada ? 'Ej. Lo arregló la aseguradora' : 'Ej. Quedó bien, garantía de 3 meses'} maxLength={300} />
        </Campo>
        <label className="flex items-start gap-3 rounded-xl bg-exito-50 p-3 text-sm text-slate-800 ring-1 ring-exito-200">
          <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-exito-600" checked={f.disponible} onChange={(e) => setF({ ...f, disponible: e.target.checked })} />
          <span>
            Si está marcado en taller, ponerlo <b>«Disponible»</b>.
          </span>
        </label>
        <PieFormulario error={error} enviando={enviando} cancelar={cerrar} boton={cancelada ? 'Cancelar la orden' : 'Sí, ya quedó'} />
      </form>
    </Modal>
  );
}
