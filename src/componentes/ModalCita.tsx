// Agendar una cita o sacar un auto a prueba de manejo en este momento. Lo usan la ficha del auto y la agenda.
import { useEffect, useState } from 'react';
import type { Carro, Cita } from '../../shared/tipos';
import { api } from '../api';
import { diaMx, hora24, momentoMx, Opciones, PieFormulario, useEnviar } from '../apoyo';
import { useAgencias, useDirectorio } from '../datos';
import { useSesion } from '../sesion';
import { tituloCarro, useDatos, useDebounce } from '../util';
import { Campo, Modal } from './ui';

type Modo = 'cita' | 'ahora';

/** La siguiente media hora, para no agendar en el pasado. */
function proxima(): { dia: string; hora: string } {
  const t = new Date(Math.ceil((Date.now() + 30 * 60_000) / 1_800_000) * 1_800_000).toISOString();
  return { dia: diaMx(t), hora: hora24(t) };
}

export function ModalCita({ abierto, cerrar, hecho, modo, carro, cita, cliente }: { abierto: boolean; cerrar: () => void; hecho: () => void; modo: Modo; carro?: Pick<Carro, 'id' | 'brand' | 'model' | 'year'>; cita?: Cita | null; cliente?: { nombre: string; tel: string; asesor: string } }) {
  const { yo } = useSesion();
  const agencias = useAgencias().filter((a) => a.kind === 'agencia' || a.kind === 'bodega');
  const personas = useDirectorio();
  const { enviando, error, setError, enviar } = useEnviar();
  const vacio = { kind: 'prueba' as 'visita' | 'prueba', cliente: '', tel: '', ...proxima(), agencia: '', asesor: '', notas: '', licencia: false, carro: '' };
  const [f, setF] = useState(vacio);
  const [busca, setBusca] = useState('');
  const q = useDebounce(busca);
  useEffect(() => {
    if (!abierto) return;
    setError(null);
    setBusca('');
    setF({
      ...vacio,
      kind: modo === 'ahora' || carro ? 'prueba' : 'visita',
      agencia: yo?.agency_id ?? '',
      asesor: cliente?.asesor ?? yo?.id ?? '',
      cliente: cliente?.nombre ?? '',
      tel: cliente?.tel ?? '',
      carro: carro?.id ?? '',
      ...(cita ? { kind: cita.kind, cliente: cita.client_name, tel: cita.client_phone ?? '', dia: diaMx(cita.starts_at), hora: hora24(cita.starts_at), agencia: cita.agency_id, asesor: cita.seller_id, notas: cita.notes ?? '', carro: cita.car_id ?? '' } : {}),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);
  const lista = useDatos(() => (abierto && !carro && !cita ? api<Carro[]>(`/carros?estado=disponible&limite=30&q=${encodeURIComponent(q)}`) : Promise.resolve([])), [abierto, q]);
  const ahora = modo === 'ahora';

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const ok = await enviar(() =>
      cita
        ? api(`/citas/${cita.id}`, { method: 'PUT', body: { starts_at: momentoMx(f.dia, f.hora), seller_id: f.asesor, notes: f.notas } })
        : api('/citas', {
            body: {
              kind: f.kind,
              car_id: f.carro || null,
              client_name: f.cliente,
              client_phone: f.tel,
              notes: f.notas,
              ...(ahora ? { ahora: true, licencia: f.licencia } : { starts_at: momentoMx(f.dia, f.hora), agency_id: carro ? null : f.agencia, seller_id: f.asesor }),
            },
          }),
    );
    if (ok) hecho();
  }

  return (
    <Modal titulo={cita ? 'Cambiar la cita' : ahora ? 'Prueba de manejo ahora' : 'Agendar cita'} abierto={abierto} cerrar={cerrar}>
      <form onSubmit={guardar} className="space-y-3">
        {carro && (
          <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
            <b className="text-slate-900">{tituloCarro(carro)}</b>
            {ahora ? ' sale con el cliente en este momento. Las llaves quedan a tu nombre hasta que registres el regreso.' : ''}
          </p>
        )}
        {!cita && !ahora && (
          <Opciones
            valor={f.kind}
            columnas="grid-cols-2"
            opciones={[
              { valor: 'prueba', nombre: 'Prueba de manejo' },
              { valor: 'visita', nombre: 'Viene a verlo' },
            ]}
            elegir={(kind) => setF({ ...f, kind })}
          />
        )}
        {!cita && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo etiqueta="Cliente *">
              <input className="entrada" required value={f.cliente} onChange={(e) => setF({ ...f, cliente: e.target.value })} placeholder="Nombre" maxLength={120} />
            </Campo>
            <Campo etiqueta="Su teléfono">
              <input className="entrada" type="tel" inputMode="tel" value={f.tel} onChange={(e) => setF({ ...f, tel: e.target.value })} placeholder="10 dígitos" maxLength={30} />
            </Campo>
          </div>
        )}
        {!carro && !cita && (
          <Campo etiqueta={f.kind === 'prueba' ? '¿Qué auto va a probar? *' : '¿Qué auto viene a ver?'}>
            <input className="entrada mb-1.5" type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Escribe modelo, color o placas" />
            <select className="entrada" required={f.kind === 'prueba'} value={f.carro} onChange={(e) => setF({ ...f, carro: e.target.value })} aria-label="Auto">
              <option value="">{f.kind === 'prueba' ? 'Elegir auto…' : 'Todavía no sabe'}</option>
              {(lista.datos ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {tituloCarro(c)} {c.color ? `· ${c.color}` : ''} {c.agency_name ? `· ${c.agency_name}` : ''}
                </option>
              ))}
            </select>
          </Campo>
        )}
        {!ahora && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Día *">
                <input className="entrada" type="date" required min={diaMx()} value={f.dia} onChange={(e) => setF({ ...f, dia: e.target.value })} />
              </Campo>
              <Campo etiqueta="Hora *">
                <input className="entrada" type="time" required value={f.hora} onChange={(e) => setF({ ...f, hora: e.target.value })} />
              </Campo>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {!carro && !cita && (
                <Campo etiqueta="¿En qué agencia?">
                  <select className="entrada" value={f.agencia} onChange={(e) => setF({ ...f, agencia: e.target.value })}>
                    {agencias.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </Campo>
              )}
              <Campo etiqueta="¿Quién lo atiende?">
                <select className="entrada" value={f.asesor} onChange={(e) => setF({ ...f, asesor: e.target.value })}>
                  {yo && <option value={yo.id}>Yo ({yo.name})</option>}
                  {personas
                    .filter((p) => p.id !== yo?.id)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {p.agency_name ? ` · ${p.agency_name}` : ''}
                      </option>
                    ))}
                </select>
              </Campo>
            </div>
          </>
        )}
        <Campo etiqueta="Nota (opcional)">
          <input className="entrada" value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} placeholder={ahora ? 'Ej. Va con su esposa, ruta por la avenida' : 'Ej. Trae su auto para dejarlo a cuenta'} maxLength={500} />
        </Campo>
        {ahora && (
          <label className="flex items-start gap-3 rounded-xl bg-amber-50 p-3 text-sm text-slate-800 ring-1 ring-amber-200">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-amber-600" checked={f.licencia} onChange={(e) => setF({ ...f, licencia: e.target.checked })} />
            <span>
              <b>Revisé su licencia de manejo</b> y está vigente.
            </span>
          </label>
        )}
        <PieFormulario error={error} enviando={enviando} cancelar={cerrar} boton={cita ? 'Guardar' : ahora ? 'Registrar salida a prueba' : 'Agendar'} desactivado={ahora && !f.licencia} />
      </form>
    </Modal>
  );
}
