import { Check, LoaderCircle, ShieldCheck, UserCheck, Users as IconoUsuarios, UserX } from 'lucide-react';
import { useState } from 'react';
import { PERMISOS, PERMISOS_BASICOS, TODOS_LOS_PERMISOS, type Permiso } from '../../shared/permisos';
import type { EstadoUsuario, Usuario } from '../../shared/tipos';
import { api } from '../api';
import { Campo, Cargando, Encabezado, MensajeError, Modal, useConfirmar, Vacio } from '../componentes/ui';
import { useAgencias } from '../datos';
import { useSesion } from '../sesion';
import { hace, useDatos } from '../util';

const NOMBRE_ESTADO: Record<EstadoUsuario, string> = {
  pendiente: 'Pendiente',
  activo: 'Activo',
  desactivado: 'Desactivado',
  rechazado: 'Rechazado',
};

const ESTILO_ESTADO: Record<EstadoUsuario, string> = {
  pendiente: 'bg-amber-100 text-amber-800',
  activo: 'bg-marca-100 text-marca-800',
  desactivado: 'bg-slate-200 text-slate-600',
  rechazado: 'bg-red-100 text-red-700',
};

export function Usuarios() {
  const { puede, yo, recargar: recargarYo } = useSesion();
  const { datos, error, cargando, recargar } = useDatos(() => api<Usuario[]>('/usuarios'), []);
  const [editando, setEditando] = useState<Usuario | null>(null);
  const [aprobando, setAprobando] = useState(false);
  const editar = (u: Usuario, aprobar = false) => {
    setAprobando(aprobar);
    setEditando(u);
  };

  if (!puede('usuarios.gestionar')) {
    return (
      <>
        <Encabezado titulo="Usuarios y permisos" atras />
        <MensajeError texto="Solo un administrador puede ver esta sección." />
      </>
    );
  }
  if (cargando && !datos) return <Cargando />;

  const pendientes = datos?.filter((u) => u.status === 'pendiente') ?? [];
  const activos = datos?.filter((u) => u.status === 'activo') ?? [];
  const otros = datos?.filter((u) => u.status !== 'pendiente' && u.status !== 'activo') ?? [];

  const alGuardar = () => {
    setEditando(null);
    recargar(true);
    recargarYo();
  };

  return (
    <div className="space-y-5">
      <Encabezado titulo="Usuarios y permisos" subtitulo="Aprueba cuentas nuevas y decide qué puede hacer cada persona." />
      {error && <MensajeError texto={error} reintentar={() => recargar()} />}

      {pendientes.length > 0 && (
        <section>
          <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-800">
            <UserCheck className="size-4" /> Esperan aprobación ({pendientes.length})
          </h2>
          <div className="space-y-2">
            {pendientes.map((u) => (
              <TarjetaPendiente key={u.id} usuario={u} aprobar={() => editar({ ...u, status: 'activo', permissions: PERMISOS_BASICOS }, true)} alCambiar={alGuardar} />
            ))}
          </div>
        </section>
      )}

      <Lista titulo={`Activos (${activos.length})`} usuarios={activos} editar={editar} yoId={yo?.id} />
      {otros.length > 0 && <Lista titulo={`Desactivados y rechazados (${otros.length})`} usuarios={otros} editar={editar} yoId={yo?.id} />}
      {datos?.length === 0 && <Vacio icono={<IconoUsuarios className="size-7" />} titulo="Sin usuarios" />}

      {editando && <ModalPermisos usuario={editando} aprobando={aprobando} cerrar={() => setEditando(null)} hecho={alGuardar} />}
    </div>
  );
}

function TarjetaPendiente({ usuario: u, aprobar, alCambiar }: { usuario: Usuario; aprobar: () => void; alCambiar: () => void }) {
  const [rechazando, setRechazando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { preguntar, dialogo } = useConfirmar();
  async function rechazar() {
    if (!(await preguntar('Rechazar solicitud', `${u.name} no podrá entrar a la app.`, 'Rechazar', true))) return;
    setRechazando(true);
    try {
      await api(`/usuarios/${u.id}`, { method: 'PUT', body: { status: 'rechazado' } });
      alCambiar();
    } catch (e) {
      setError((e as Error).message);
      setRechazando(false);
    }
  }
  return (
    <div className="tarjeta flex flex-col gap-3 border-amber-200 bg-amber-50/40 p-4 sm:flex-row sm:flex-wrap sm:items-center">
      {dialogo}
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-slate-900">{u.name}</div>
        <div className="truncate text-sm text-slate-600">
          {u.email}
          {u.phone ? ` · ${u.phone}` : ''}
        </div>
        <div className="text-xs text-slate-500">
          {u.agency_name ? `Dice trabajar en ${u.agency_name} · ` : ''}se registró {hace(u.created_at)}
        </div>
      </div>
      <div className="flex gap-2">
        <button className="btn-secundario flex-1" onClick={rechazar} disabled={rechazando}>
          <UserX className="size-4" /> Rechazar
        </button>
        <button className="btn-primario flex-1" onClick={aprobar}>
          <Check className="size-4" /> Aprobar
        </button>
      </div>
      {error && (
        <div className="basis-full">
          <MensajeError texto={error} />
        </div>
      )}
    </div>
  );
}

function Lista({ titulo, usuarios, editar, yoId }: { titulo: string; usuarios: Usuario[]; editar: (u: Usuario) => void; yoId?: string }) {
  if (!usuarios.length) return null;
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold text-slate-600">{titulo}</h2>
      <div className="tarjeta divide-y divide-slate-100 overflow-hidden">
        {usuarios.map((u) => {
          const admin = u.permissions.includes('usuarios.gestionar');
          return (
            <button key={u.id} onClick={() => editar(u)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-slate-100 text-sm font-bold text-slate-600">
                {u.name
                  .split(' ')
                  .slice(0, 2)
                  .map((p) => p[0])
                  .join('')
                  .toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate font-medium text-slate-900">{u.name}</span>
                  {u.id === yoId && <span className="text-xs text-slate-500">(tú)</span>}
                  {admin && <ShieldCheck className="size-4 shrink-0 text-marca-600" aria-label="Administrador" />}
                </div>
                <div className="truncate text-xs text-slate-500">
                  {u.agency_name ?? 'Sin agencia'} · {u.permissions.length} de {PERMISOS.length} permisos
                </div>
              </div>
              {u.status !== 'activo' && <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${ESTILO_ESTADO[u.status]}`}>{NOMBRE_ESTADO[u.status]}</span>}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function ModalPermisos({ usuario, aprobando, cerrar, hecho }: { usuario: Usuario; aprobando: boolean; cerrar: () => void; hecho: () => void }) {
  const agencias = useAgencias().filter((a) => a.kind === 'agencia' || a.kind === 'bodega');
  const [permisos, setPermisos] = useState<Permiso[]>(usuario.permissions);
  const [status, setStatus] = useState<EstadoUsuario>(usuario.status);
  const [agencia, setAgencia] = useState(usuario.agency_id ?? '');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const alternar = (p: Permiso) => setPermisos((x) => (x.includes(p) ? x.filter((y) => y !== p) : [...x, p]));

  async function guardar() {
    setGuardando(true);
    setError(null);
    try {
      await api(`/usuarios/${usuario.id}`, { method: 'PUT', body: { status, permissions: permisos, agency_id: agencia || null } });
      hecho();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal titulo={aprobando ? `Aprobar a ${usuario.name}` : usuario.name} abierto cerrar={cerrar}>
      <p className="-mt-2 mb-4 text-sm text-slate-500">{usuario.email}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Agencia">
          <select className="entrada" value={agencia} onChange={(e) => setAgencia(e.target.value)}>
            <option value="">Sin agencia</option>
            {agencias.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="Cuenta">
          <select className="entrada" value={status} onChange={(e) => setStatus(e.target.value as EstadoUsuario)}>
            <option value="activo">Activa (puede entrar)</option>
            <option value="desactivado">Desactivada</option>
            {usuario.status === 'pendiente' && <option value="pendiente">Pendiente</option>}
            {(usuario.status === 'pendiente' || usuario.status === 'rechazado') && <option value="rechazado">Rechazada</option>}
          </select>
        </Campo>
      </div>

      <div className="mt-5 mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-800">Permisos</h3>
        <div className="flex gap-3 text-xs font-semibold">
          <button className="text-marca-700 hover:underline" onClick={() => setPermisos([...TODOS_LOS_PERMISOS])}>
            Todos
          </button>
          <button className="text-slate-500 hover:underline" onClick={() => setPermisos([])}>
            Ninguno
          </button>
        </div>
      </div>
      <p className="mb-3 text-xs text-slate-500">Todas las cuentas activas pueden buscar y ver los carros. Marca lo que además puede hacer.</p>
      <div className="space-y-1.5">
        {PERMISOS.map((p) => {
          const activo = permisos.includes(p.clave);
          return (
            <label
              key={p.clave}
              className={`flex cursor-pointer items-start gap-3 rounded-xl p-3 ring-1 ring-inset transition ${activo ? 'bg-marca-50 ring-marca-200' : 'ring-slate-200 hover:bg-slate-50'}`}
            >
              <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-marca-700" checked={activo} onChange={() => alternar(p.clave)} />
              <span>
                <span className="block text-sm font-semibold text-slate-900">{p.nombre}</span>
                <span className="block text-xs text-slate-500">{p.detalle}</span>
              </span>
            </label>
          );
        })}
      </div>
      {error && (
        <div className="mt-3">
          <MensajeError texto={error} />
        </div>
      )}
      <div className="mt-5 flex gap-2">
        <button className="btn-secundario flex-1" onClick={cerrar}>
          Cancelar
        </button>
        <button className="btn-primario flex-1" onClick={guardar} disabled={guardando}>
          {guardando && <LoaderCircle className="size-4 animate-spin" />}
          {aprobando ? 'Aprobar' : 'Guardar'}
        </button>
      </div>
    </Modal>
  );
}
