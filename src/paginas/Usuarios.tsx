import { Check, History, KeyRound, LoaderCircle, Lock, Search, ShieldCheck, UserCheck, Users as IconoUsuarios, UserX } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { PERMISOS, type Permiso } from '../../shared/permisos';
import {
  administraPersonal,
  alcanceTotal,
  esDireccion,
  lineaFinal,
  lineasQuePuedeAsignar,
  nombreLinea,
  nombreRol,
  puedeDarPermiso,
  rol as datosRol,
  rolesQuePuedeAsignar,
  ROLES,
  type Linea,
  type Rol,
} from '../../shared/roles';
import type { EstadoUsuario } from '../../shared/tipos';
import { api } from '../api';
import { Campo, Cargando, Encabezado, MensajeError, Modal, useConfirmar, Vacio } from '../componentes/ui';
import { useAgencias } from '../datos';
import { useSesion } from '../sesion';
import { fecha, hace, useDatos } from '../util';

interface Persona {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  dos_pasos: number;
  status: EstadoUsuario;
  role: Rol;
  /** Línea: nuevos, seminuevos o null (las dos) */
  area: Linea | null;
  permissions: Permiso[];
  agency_id: string | null;
  agencias: string[];
  created_at: string;
  last_login_at: string | null;
  approved_by_name: string | null;
  altas: number;
  bajas: number;
  editable: boolean;
  motivo_no: string | null;
}

const COLOR_ROL: Record<Rol, string> = {
  director: 'bg-oro-400 text-marca-950',
  gerente_general: 'bg-marca-950 text-oro-300',
  gerente: 'bg-marca-700 text-white',
  gerente_nuevos: 'bg-sky-700 text-white',
  gerente_seminuevos: 'bg-slate-700 text-white',
  valuador: 'bg-exito-500 text-white',
  vendedor: 'bg-sky-100 text-sky-800',
  patio: 'bg-slate-200 text-slate-700',
  preparador: 'bg-violet-100 text-violet-800',
  taller: 'bg-amber-100 text-amber-900',
  caseta: 'bg-orange-100 text-orange-800',
};

/** Puesto de la persona; si es de una sola línea (y el puesto no la trae), se agrega: «Valuador · Seminuevos». */
export function InsigniaRol({ rol, linea }: { rol: string; linea?: string | null }) {
  const r = datosRol(rol);
  const extra = r.linea === undefined && linea ? ` · ${nombreLinea(linea)}` : '';
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${COLOR_ROL[r.clave]}`}>
      {r.nombre}
      {extra}
    </span>
  );
}

// Filtros de la lista: los gerentes van juntos
const FILTROS: { clave: string; nombre: string; es: (r: Rol) => boolean }[] = [
  { clave: '', nombre: 'Todos', es: () => true },
  { clave: 'director', nombre: 'Dirección', es: (r) => r === 'director' },
  { clave: 'gerentes', nombre: 'Gerentes', es: (r) => r.startsWith('gerente') },
  ...ROLES.filter((r) => r.nivel === 1).map((r) => ({ clave: r.clave, nombre: r.plural, es: (x: Rol) => x === r.clave })),
];

const iniciales = (n: string) =>
  n
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

export function Usuarios() {
  const { puede, yo, recargar: recargarYo } = useSesion();
  const agencias = useAgencias().filter((a) => a.kind === 'agencia' || a.kind === 'bodega');
  const { datos, error, cargando, recargar } = useDatos(() => api<Persona[]>('/usuarios'), []);
  const [abierta, setAbierta] = useState<{ p: Persona; aprobar?: boolean } | null>(null);
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [filtroAg, setFiltroAg] = useState('');
  const [filtroRol, setFiltroRol] = useState('');

  if (!yo || !administraPersonal(yo)) {
    return (
      <>
        <Encabezado titulo="Personal" atras />
        <MensajeError texto="Solo gerentes y Dirección pueden ver al personal." />
      </>
    );
  }
  if (cargando && !datos) return <Cargando />;

  const nombreAg = (id: string) => agencias.find((a) => a.id === id)?.name ?? '—';
  const misAgencias = (yo?.agencias ?? []).map(nombreAg).join(', ');
  const texto = q.trim().toLowerCase();
  const lista = (datos ?? []).filter(
    (u) =>
      (!texto || u.name.toLowerCase().includes(texto) || u.email.toLowerCase().includes(texto)) &&
      (!filtroAg || u.agencias.includes(filtroAg)) &&
      (FILTROS.find((f) => f.clave === filtroRol) ?? FILTROS[0]).es(u.role),
  );
  const pendientes = lista.filter((u) => u.status === 'pendiente');
  const activos = lista.filter((u) => u.status === 'activo');
  const otros = lista.filter((u) => u.status !== 'pendiente' && u.status !== 'activo');

  const alGuardar = () => {
    setAbierta(null);
    recargar(true);
    recargarYo();
  };

  return (
    <div className="space-y-5">
      <Encabezado
        titulo="Personal"
        subtitulo={
          esDireccion(yo)
            ? 'Todo el personal del grupo. Como Dirección puedes cambiar a cualquiera, incluidos los gerentes generales.'
            : alcanceTotal(yo)
              ? `Todo el personal del grupo. Como ${nombreRol(yo.role)} administras a quien tenga un puesto más bajo que el tuyo, en cualquier agencia.`
              : `Todo el personal de la app. Como ${nombreRol(yo.role)} administras a quien tenga un puesto más bajo que el tuyo en tus agencias (${misAgencias || 'ninguna'})${
                  yo.area ? ` y sea de ${nombreLinea(yo.area).toLowerCase()}` : ''
                }, y puedes agregar gente a ellas.`
        }
        acciones={
          <Link to="/permisos" className="btn-secundario px-3" aria-label="¿Quién puede qué?">
            <ShieldCheck className="size-4" /> <span className="hidden sm:inline">¿Quién puede qué?</span>
          </Link>
        }
      />

      <div className="tarjeta space-y-2.5 p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <input className="entrada h-11 pl-9" placeholder="Buscar por nombre o correo" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar persona" />
        </div>
        <div className="flex flex-wrap gap-2">
          <select className="entrada h-10 w-auto min-w-0 flex-1 py-0 text-sm" value={filtroAg} onChange={(e) => setFiltroAg(e.target.value)} aria-label="Agencia">
            <option value="">Todas las agencias</option>
            {agencias.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
            {FILTROS.map((r) => (
              <button
                key={r.clave}
                onClick={() => setFiltroRol(r.clave)}
                className={`h-10 shrink-0 rounded-full px-3 text-sm font-medium ring-1 ring-inset ${
                  filtroRol === r.clave ? 'bg-marca-800 text-white ring-marca-800' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'
                }`}
              >
                {r.nombre}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <MensajeError texto={error} reintentar={() => recargar()} />}

      {pendientes.length > 0 && (
        <section>
          <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-800">
            <UserCheck className="size-4" /> Esperan aprobación ({pendientes.length})
          </h2>
          <div className="space-y-2">
            {pendientes.map((u) => (
              <TarjetaPendiente
                key={u.id}
                usuario={u}
                agencia={u.agencias.map(nombreAg).join(', ')}
                aprobar={() => setAbierta({ p: { ...u, status: 'activo' }, aprobar: true })}
                alCambiar={alGuardar}
              />
            ))}
          </div>
        </section>
      )}

      <Lista titulo={`Activos (${activos.length})`} personas={activos} abrir={(p) => setAbierta({ p })} yoId={yo?.id} nombreAg={nombreAg} />
      {otros.length > 0 && <Lista titulo={`Desactivados y rechazados (${otros.length})`} personas={otros} abrir={(p) => setAbierta({ p })} yoId={yo?.id} nombreAg={nombreAg} />}
      {lista.length === 0 && <Vacio icono={<IconoUsuarios className="size-7" />} titulo="Nadie coincide con esos filtros" />}

      {abierta && <ModalPersona persona={abierta.p} aprobando={!!abierta.aprobar} cerrar={() => setAbierta(null)} hecho={alGuardar} />}
    </div>
  );
}

function TarjetaPendiente({ usuario: u, agencia, aprobar, alCambiar }: { usuario: Persona; agencia: string; aprobar: () => void; alCambiar: () => void }) {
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
          {agencia ? `Pide entrar a ${agencia} · ` : ''}se registró {hace(u.created_at)}
        </div>
      </div>
      {u.editable ? (
        <div className="flex gap-2">
          <button className="btn-secundario flex-1" onClick={rechazar} disabled={rechazando}>
            <UserX className="size-4" /> Rechazar
          </button>
          <button className="btn-primario flex-1" onClick={aprobar}>
            <Check className="size-4" /> Aprobar
          </button>
        </div>
      ) : (
        <p className="flex items-center gap-1.5 text-xs text-slate-500">
          <Lock className="size-3.5" /> {u.motivo_no}
        </p>
      )}
      {error && (
        <div className="basis-full">
          <MensajeError texto={error} />
        </div>
      )}
    </div>
  );
}

function Lista({ titulo, personas, abrir, yoId, nombreAg }: { titulo: string; personas: Persona[]; abrir: (p: Persona) => void; yoId?: string; nombreAg: (id: string) => string }) {
  if (!personas.length) return null;
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold text-slate-600">{titulo}</h2>
      <div className="tarjeta divide-y divide-slate-100 overflow-hidden">
        {personas.map((u) => (
          <button key={u.id} onClick={() => abrir(u)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
            <span className={`grid size-10 shrink-0 place-items-center rounded-full text-sm font-bold ${COLOR_ROL[u.role] ?? 'bg-slate-100 text-slate-600'}`}>{iniciales(u.name)}</span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="truncate font-semibold text-slate-900">{u.name}</span>
                {u.id === yoId && <span className="text-xs text-slate-500">(tú)</span>}
                <InsigniaRol rol={u.role} linea={u.area} />
              </div>
              <div className="truncate text-xs text-slate-500">
                {u.agencias.length ? u.agencias.map(nombreAg).join(', ') : 'Sin agencia'}
                {u.altas > 0 && ` · ${u.altas} ${u.altas === 1 ? 'alta' : 'altas'}`}
                {u.bajas > 0 && ` · ${u.bajas} ${u.bajas === 1 ? 'baja' : 'bajas'}`}
              </div>
            </div>
            {!u.editable && <Lock className="size-4 shrink-0 text-slate-300" aria-label="Solo lectura" />}
            {u.status !== 'activo' && <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-600">{u.status === 'rechazado' ? 'Rechazado' : 'Desactivado'}</span>}
          </button>
        ))}
      </div>
    </section>
  );
}

function ModalPersona({ persona: u, aprobando, cerrar, hecho }: { persona: Persona; aprobando: boolean; cerrar: () => void; hecho: () => void }) {
  const { yo } = useSesion();
  const lugares = useAgencias();
  const [role, setRole] = useState<Rol>(u.role);
  // Los talleres solo para quien trabaja en uno (o ya tenía uno puesto)
  const todas = lugares.filter((a) => (a.kind === 'taller' ? role === 'taller' || u.agencias.includes(a.id) : a.kind !== 'otro'));
  // Al aprobar, un gerente de nuevos (o de seminuevos) propone su propia línea
  const [area, setArea] = useState<Linea | null>(lineaFinal(u.role, aprobando && yo?.area ? (yo.area as Linea) : u.area));
  const [permisos, setPermisos] = useState<Permiso[]>(aprobando ? datosRol(u.role).permisos : u.permissions);
  const [agencias, setAgencias] = useState<string[]>(u.agencias);
  const [principal, setPrincipal] = useState(u.agency_id ?? '');
  const [status, setStatus] = useState<EstadoUsuario>(u.status);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verHistorial, setVerHistorial] = useState(false);
  const historial = useDatos(() => (verHistorial ? api<{ id: string; message: string; created_at: string; actor_name: string | null }[]>(`/usuarios/${u.id}/historial`) : Promise.resolve([])), [verHistorial]);

  const editable = u.editable;
  const { preguntar, dialogo } = useConfirmar();
  const [temporal, setTemporal] = useState<string | null>(null);
  async function darTemporal() {
    if (!(await preguntar('Dar contraseña temporal', `Se cierra la sesión de ${u.name} y su contraseña anterior deja de servir.`, 'Dar contraseña'))) return;
    setError(null);
    try {
      setTemporal((await api<{ temporal: string }>(`/usuarios/${u.id}/contrasena`, { method: 'POST' })).temporal);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function quitarDosPasos() {
    if (!(await preguntar('Apagar la verificación en dos pasos', `${u.name} podrá entrar solo con su contraseña. Confirma antes que de verdad es quien te lo pide.`, 'Apagar'))) return;
    setError(null);
    try {
      await api(`/usuarios/${u.id}/quitar-dos-pasos`, { method: 'POST' });
      hecho();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const puedeDar = (p: Permiso) => !!yo && puedeDarPermiso(yo, p);
  const todasLasAgencias = !!yo && alcanceTotal(yo);
  const puedeTocarAgencia = (id: string) => todasLasAgencias || !!yo?.agencias.includes(id);
  const rolesPosibles = yo ? rolesQuePuedeAsignar(yo) : [];
  const lineaFija = datosRol(role).linea;
  const lineasPosibles = editable && yo ? lineasQuePuedeAsignar(yo) : [null, 'nuevo' as const, 'seminuevo' as const];

  function cambiarRol(r: Rol) {
    setRole(r);
    setArea((x) => lineaFinal(r, x));
    // Al cambiar de puesto se ponen sus permisos base (lo que no puedo dar se queda como estaba)
    const base = datosRol(r).permisos;
    setPermisos((x) => [...new Set([...x.filter((p) => !puedeDar(p)), ...base.filter(puedeDar)])]);
  }
  const alternarAg = (id: string) => setAgencias((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
  const alternarP = (p: Permiso) => setPermisos((x) => (x.includes(p) ? x.filter((y) => y !== p) : [...x, p]));

  async function guardar() {
    setGuardando(true);
    setError(null);
    try {
      await api(`/usuarios/${u.id}`, { method: 'PUT', body: { role, area, permissions: permisos, agencias, agency_id: principal || null, status } });
      hecho();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal titulo={aprobando ? `Aprobar a ${u.name}` : u.name} abierto cerrar={cerrar}>
      <div className="-mt-2 mb-4 flex flex-wrap items-center gap-2 text-sm text-slate-500">
        {u.email} <InsigniaRol rol={u.role} linea={u.area} />
      </div>
      {!editable && (
        <p className="mb-4 flex items-start gap-2 rounded-xl bg-slate-100 p-3 text-sm text-slate-600">
          <Lock className="mt-0.5 size-4 shrink-0" /> {u.motivo_no}
        </p>
      )}

      <fieldset disabled={!editable} className="space-y-4">
        <Campo etiqueta="Puesto">
          <select className="entrada" value={role} onChange={(e) => cambiarRol(e.target.value as Rol)}>
            {(editable ? rolesPosibles : ROLES).map((r) => (
              <option key={r.clave} value={r.clave}>
                {r.nombre}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs text-slate-500">{datosRol(role).detalle}</span>
        </Campo>

        <Campo etiqueta="Línea">
          {lineaFija !== undefined ? (
            <p className="rounded-xl bg-slate-100 px-3 py-2.5 text-sm text-slate-700">
              {nombreLinea(lineaFija)} <span className="text-slate-500">(la trae el puesto)</span>
            </p>
          ) : (
            <select className="entrada" value={area ?? ''} onChange={(e) => setArea((e.target.value || null) as Linea | null)}>
              {lineasPosibles.map((l) => (
                <option key={l ?? 'las-dos'} value={l ?? ''}>
                  {l ? `Solo ${nombreLinea(l).toLowerCase()}` : 'Nuevos y seminuevos'}
                </option>
              ))}
            </select>
          )}
          <span className="mt-1 block text-xs text-slate-500">Quien es de una sola línea solo da de alta, edita y publica carros de esa línea. Todos pueden buscar y mover cualquier carro.</span>
        </Campo>

        <div>
          <span className="etiqueta">{role === 'taller' ? 'Taller donde trabaja' : 'Agencias donde trabaja'}</span>
          <div className="flex flex-wrap gap-2">
            {todas.map((a) => {
              const activa = agencias.includes(a.id);
              const tocable = editable && puedeTocarAgencia(a.id);
              return (
                <button
                  key={a.id}
                  type="button"
                  disabled={!tocable}
                  onClick={() => alternarAg(a.id)}
                  aria-pressed={activa}
                  className={`h-9 rounded-full px-3 text-sm font-medium ring-1 ring-inset transition disabled:cursor-not-allowed ${
                    activa ? 'bg-marca-700 text-white ring-marca-700' : 'bg-white text-slate-700 ring-slate-300'
                  } ${!tocable ? 'opacity-50' : ''}`}
                >
                  {activa ? '✓ ' : ''}
                  {a.name}
                </button>
              );
            })}
          </div>
          {!todasLasAgencias && editable && <p className="mt-1 text-xs text-slate-500">Solo puedes poner o quitar tus agencias.</p>}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Campo etiqueta="Agencia principal">
            <select className="entrada" value={principal} onChange={(e) => setPrincipal(e.target.value)}>
              <option value="">La primera de sus agencias</option>
              {todas
                .filter((a) => agencias.includes(a.id))
                .map((a) => (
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
              {u.status === 'pendiente' && <option value="rechazado">Rechazada</option>}
            </select>
          </Campo>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-800">Permisos</span>
            <span className="text-xs text-slate-500">Vienen del puesto; puedes ajustarlos</span>
          </div>
          <div className="space-y-1.5">
            {PERMISOS.map((p) => {
              const activo = permisos.includes(p.clave);
              const tocable = editable && puedeDar(p.clave);
              return (
                <label
                  key={p.clave}
                  className={`flex items-start gap-3 rounded-xl p-2.5 ring-1 ring-inset transition ${activo ? 'bg-marca-50 ring-marca-200' : 'ring-slate-200'} ${tocable ? 'cursor-pointer' : 'opacity-60'}`}
                >
                  <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-marca-700" checked={activo} disabled={!tocable} onChange={() => alternarP(p.clave)} />
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">{p.nombre}</span>
                    <span className="block text-xs text-slate-500">{p.detalle}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      </fieldset>

      {dialogo}
      {temporal ? (
        <div className="mt-4 rounded-xl bg-exito-50 p-3 text-sm text-slate-800 ring-1 ring-exito-200">
          Contraseña temporal de {u.name}:
          <b className="my-1 block font-mono text-xl select-all">{temporal}</b>
          Anótala ahora: no se vuelve a mostrar. Sirve 24 horas y al entrar tendrá que poner una suya.
        </div>
      ) : (
        editable &&
        u.status === 'activo' &&
        u.id !== yo?.id && (
          <div className="mt-4 space-y-2">
            <button type="button" className="btn-secundario w-full" onClick={darTemporal}>
              <KeyRound className="size-4" /> Dar contraseña temporal
            </button>
            {!!u.dos_pasos && (
              <button type="button" className="btn-secundario w-full" onClick={quitarDosPasos}>
                Perdió su celular: apagar dos pasos
              </button>
            )}
          </div>
        )
      )}

      <div className="mt-4">
        <button type="button" className="inline-flex items-center gap-1.5 text-sm font-semibold text-marca-700" onClick={() => setVerHistorial(!verHistorial)}>
          <History className="size-4" /> {verHistorial ? 'Ocultar historial' : 'Ver historial de cambios'}
        </button>
        {verHistorial && (
          <ul className="mt-2 space-y-2 text-sm">
            {historial.cargando && <li className="text-slate-500">Cargando…</li>}
            {historial.datos?.length === 0 && <li className="text-slate-500">Sin cambios registrados.</li>}
            {historial.datos?.map((e) => (
              <li key={e.id} className="rounded-lg bg-slate-50 p-2.5">
                <b>{e.actor_name ?? 'Alguien'}</b>: {e.message}
                <span className="block text-xs text-slate-500">{fecha(e.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {error && (
        <div className="mt-3">
          <MensajeError texto={error} />
        </div>
      )}
      <div className="mt-5 flex gap-2">
        <button className="btn-secundario flex-1" onClick={cerrar}>
          {editable ? 'Cancelar' : 'Cerrar'}
        </button>
        {editable && (
          <button className="btn-primario flex-1" onClick={guardar} disabled={guardando}>
            {guardando && <LoaderCircle className="size-4 animate-spin" />}
            {aprobando ? 'Aprobar' : 'Guardar'}
          </button>
        )}
      </div>
    </Modal>
  );
}

export { nombreRol };
