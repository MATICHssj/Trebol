import { BadgePercent, LoaderCircle, Plus, QrCode, Store, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { Promocion } from '../../shared/tipos';
import { api } from '../api';
import { Campo, Cargando, Encabezado, MensajeError, Modal, useConfirmar, Vacio } from '../componentes/ui';
import { useSesion } from '../sesion';
import { useDatos } from '../util';

const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date());
const FECHA = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export function Promociones() {
  const { puede } = useSesion();
  const { datos, error, cargando, recargar } = useDatos(() => api<Promocion[]>('/promociones'), []);
  const [editando, setEditando] = useState<Partial<Promocion> | null>(null);
  const { preguntar, dialogo } = useConfirmar();
  const gestiona = puede('catalogo.gestionar');

  async function borrar(p: Promocion) {
    if (!(await preguntar('Borrar promoción', `«${p.title}» dejará de aparecer en el catálogo.`, 'Borrar', true))) return;
    await api(`/promociones/${p.id}`, { method: 'DELETE' }).catch(() => {});
    recargar(true);
  }

  if (cargando && !datos) return <Cargando />;

  return (
    <div className="space-y-4">
      {dialogo}
      <Encabezado
        titulo="Promociones"
        subtitulo="Aparecen arriba del catálogo para clientes. Los descuentos de cada auto se ponen en su ficha."
        acciones={
          gestiona && (
            <button className="btn-primario" onClick={() => setEditando({ active: 1 })}>
              <Plus className="size-4" /> Nueva
            </button>
          )
        }
      />
      <div className="flex flex-wrap gap-2">
        <Link to="/catalogo" className="btn-secundario">
          <Store className="size-4" /> Ver catálogo como cliente
        </Link>
        <Link to="/cartel-catalogo" className="btn-secundario">
          <QrCode className="size-4" /> Cartel con QR del catálogo
        </Link>
      </div>
      {error && <MensajeError texto={error} reintentar={() => recargar()} />}
      {datos?.length === 0 ? (
        <Vacio icono={<BadgePercent className="size-7" />} titulo="Sin promociones" texto="Crea una para que los clientes la vean en el catálogo." />
      ) : (
        <div className="grid gap-2.5 md:grid-cols-2">
          {datos?.map((p) => {
            const vencida = !!p.until && p.until < hoy();
            const visible = p.active && !vencida;
            return (
              <article key={p.id} className={`tarjeta p-4 ${visible ? '' : 'opacity-60'}`}>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-slate-900">{p.title}</h3>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${visible ? 'bg-trebol-100 text-trebol-800' : 'bg-slate-200 text-slate-600'}`}>
                    {!p.active ? 'Pausada' : vencida ? 'Vencida' : 'Visible'}
                  </span>
                </div>
                {p.body && <p className="mt-1 text-sm text-slate-600">{p.body}</p>}
                <p className="mt-2 text-xs text-slate-500">
                  {p.condition ? `Solo ${p.condition === 'nuevo' ? 'nuevos' : 'seminuevos'}` : 'Nuevos y seminuevos'} ·{' '}
                  {p.until ? `hasta el ${FECHA.format(new Date(`${p.until}T12:00:00Z`))}` : 'sin fecha de fin'}
                </p>
                {gestiona && (
                  <div className="mt-3 flex gap-2">
                    <button className="btn-secundario px-3 py-1.5 text-xs" onClick={() => setEditando(p)}>
                      Editar
                    </button>
                    <button className="btn px-3 py-1.5 text-xs text-red-700 hover:bg-red-50" onClick={() => borrar(p)}>
                      <Trash2 className="size-3.5" /> Borrar
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
      {editando && (
        <ModalPromo
          promo={editando}
          cerrar={() => setEditando(null)}
          hecho={() => {
            setEditando(null);
            recargar(true);
          }}
        />
      )}
    </div>
  );
}

function ModalPromo({ promo, cerrar, hecho }: { promo: Partial<Promocion>; cerrar: () => void; hecho: () => void }) {
  const [f, setF] = useState({
    title: promo.title ?? '',
    body: promo.body ?? '',
    condition: promo.condition ?? '',
    until: promo.until ?? '',
    active: promo.active ?? 1,
  });
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    try {
      const cuerpo = { ...f, condition: f.condition || null, until: f.until || null, active: !!f.active };
      if (promo.id) await api(`/promociones/${promo.id}`, { method: 'PUT', body: cuerpo });
      else await api('/promociones', { body: cuerpo });
      hecho();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal titulo={promo.id ? 'Editar promoción' : 'Nueva promoción'} abierto cerrar={cerrar}>
      <form onSubmit={guardar} className="space-y-4">
        <Campo etiqueta="Título *">
          <input className="entrada" required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Ej. Bonos de hasta $20,000 en SUVs" />
        </Campo>
        <Campo etiqueta="Detalle">
          <textarea className="entrada min-h-20" value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} placeholder="Condiciones, modelos participantes…" />
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Para">
            <select className="entrada" value={f.condition} onChange={(e) => setF({ ...f, condition: e.target.value as '' })}>
              <option value="">Nuevos y seminuevos</option>
              <option value="nuevo">Solo nuevos</option>
              <option value="seminuevo">Solo seminuevos</option>
            </select>
          </Campo>
          <Campo etiqueta="Válida hasta (opcional)">
            <input className="entrada" type="date" value={f.until} onChange={(e) => setF({ ...f, until: e.target.value })} />
          </Campo>
        </div>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" className="size-5 accent-marca-700" checked={!!f.active} onChange={(e) => setF({ ...f, active: e.target.checked ? 1 : 0 })} />
          Mostrar en el catálogo
        </label>
        {error && <MensajeError texto={error} />}
        <button className="btn-primario w-full" disabled={guardando}>
          {guardando && <LoaderCircle className="size-4 animate-spin" />} Guardar
        </button>
      </form>
    </Modal>
  );
}
