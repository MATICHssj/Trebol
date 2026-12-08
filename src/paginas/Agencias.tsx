import { Building2, LoaderCircle, MapPin, Phone, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { Agencia } from '../../shared/tipos';
import { api } from '../api';
import { Campo, Encabezado, MensajeError, Modal, Vacio } from '../componentes/ui';
import { refrescarAgencias, useAgencias } from '../datos';
import { useSesion } from '../sesion';

export function Agencias() {
  const { puede } = useSesion();
  const agencias = useAgencias(false);
  const [editando, setEditando] = useState<Partial<Agencia> | null>(null);
  const gestiona = puede('agencias.gestionar');

  return (
    <div>
      <Encabezado
        titulo="Agencias"
        subtitulo="Los lugares donde pueden estar los carros."
        acciones={
          gestiona && (
            <button className="btn-primario" onClick={() => setEditando({})}>
              <Plus className="size-4" /> Nueva
            </button>
          )
        }
      />
      {agencias.length === 0 ? (
        <Vacio icono={<Building2 className="size-7" />} titulo="Sin agencias" texto="Agrega la primera agencia para empezar a registrar carros." />
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {agencias.map((a) => (
            <div key={a.id} className={`tarjeta p-4 ${a.active ? '' : 'opacity-60'}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-semibold text-slate-900">
                    {a.name} {!a.active && <span className="ml-1 text-xs font-medium text-slate-500">(desactivada)</span>}
                  </h3>
                  {a.address && (
                    <p className="mt-1 flex items-start gap-1.5 text-sm text-slate-600">
                      <MapPin className="mt-0.5 size-3.5 shrink-0" /> {a.address}
                    </p>
                  )}
                  {a.phone && (
                    <a href={`tel:${a.phone}`} className="mt-1 flex items-center gap-1.5 text-sm text-marca-700">
                      <Phone className="size-3.5" /> {a.phone}
                    </a>
                  )}
                </div>
                {gestiona && (
                  <button className="text-sm font-semibold text-slate-600 hover:text-slate-900" onClick={() => setEditando(a)}>
                    Editar
                  </button>
                )}
              </div>
              {a.active ? (
                <Link to={`/?agencia=${a.id}`} className="mt-3 inline-block text-sm font-semibold text-marca-700 hover:underline">
                  Ver sus carros →
                </Link>
              ) : null}
            </div>
          ))}
        </div>
      )}
      {editando && <ModalAgencia agencia={editando} cerrar={() => setEditando(null)} />}
    </div>
  );
}

function ModalAgencia({ agencia, cerrar }: { agencia: Partial<Agencia>; cerrar: () => void }) {
  const [f, setF] = useState({
    name: agencia.name ?? '',
    address: agencia.address ?? '',
    phone: agencia.phone ?? '',
    active: agencia.active ?? 1,
  });
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    try {
      if (agencia.id) await api(`/agencias/${agencia.id}`, { method: 'PUT', body: { ...f, active: !!f.active } });
      else await api('/agencias', { body: f });
      await refrescarAgencias();
      cerrar();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal titulo={agencia.id ? 'Editar agencia' : 'Nueva agencia'} abierto cerrar={cerrar}>
      <form onSubmit={guardar} className="space-y-4">
        <Campo etiqueta="Nombre *">
          <input className="entrada" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Ej. Agencia Norte" />
        </Campo>
        <Campo etiqueta="Dirección">
          <input className="entrada" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
        </Campo>
        <Campo etiqueta="Teléfono">
          <input className="entrada" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        </Campo>
        {agencia.id && (
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" className="size-5 accent-marca-700" checked={!!f.active} onChange={(e) => setF({ ...f, active: e.target.checked ? 1 : 0 })} />
            Agencia activa (aparece para mover carros)
          </label>
        )}
        {error && <MensajeError texto={error} />}
        <button className="btn-primario w-full" disabled={guardando}>
          {guardando && <LoaderCircle className="size-4 animate-spin" />} Guardar
        </button>
      </form>
    </Modal>
  );
}
