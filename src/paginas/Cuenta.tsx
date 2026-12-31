import { LoaderCircle, LogOut, MonitorSmartphone, ShieldCheck, Smartphone } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { PERMISOS } from '../../shared/permisos';
import { api } from '../api';
import type { SesionAbierta } from '../../shared/datos';
import { EncenderDosPasos } from '../componentes/DosPasos';
import { Campo, Encabezado, MensajeError, Modal } from '../componentes/ui';
import { DEMO, PASSWORD_DEMO } from '../modo';
import { hace, useDatos } from '../util';
import { useAgencias } from '../datos';
import { nombreLinea, nombreRol } from '../../shared/roles';
import { useSesion } from '../sesion';
import { InsigniaRol } from './Usuarios';

export function Cuenta() {
  const { yo, salir, recargar } = useSesion();
  // Solo puede elegir como principal una de sus agencias (las asigna su gerente o Dirección)
  const agencias = useAgencias().filter((a) => (a.kind === 'agencia' || a.kind === 'bodega') && (!yo?.agencias.length || yo.agencias.includes(a.id)));
  const [f, setF] = useState({ name: yo?.name ?? '', phone: yo?.phone ?? '', agency_id: yo?.agency_id ?? '' });
  const [p, setP] = useState({ actual: '', nueva: '' });
  const [msg, setMsg] = useState<{ datos?: string; password?: string; error?: string; errorP?: string }>({});
  const [guardando, setGuardando] = useState<'datos' | 'password' | null>(null);
  if (!yo) return null;

  async function guardarDatos(e: FormEvent) {
    e.preventDefault();
    setGuardando('datos');
    setMsg({});
    try {
      await api('/yo', { method: 'PUT', body: f });
      await recargar();
      setMsg({ datos: 'Datos guardados.' });
    } catch (err) {
      setMsg({ error: (err as Error).message });
    } finally {
      setGuardando(null);
    }
  }

  async function cambiarPassword(e: FormEvent) {
    e.preventDefault();
    setGuardando('password');
    setMsg({});
    try {
      await api('/yo/password', { body: p });
      setP({ actual: '', nueva: '' });
      setMsg({ password: 'Contraseña actualizada.' });
    } catch (err) {
      setMsg({ errorP: (err as Error).message });
    } finally {
      setGuardando(null);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Encabezado
        titulo="Mi cuenta"
        subtitulo={
          <span className="inline-flex flex-wrap items-center gap-2">
            {yo.email} <InsigniaRol rol={yo.role} linea={yo.area} />
            {agencias.length > 0 && <span>· {agencias.map((a) => a.name).join(', ')}</span>}
          </span>
        }
      />

      <form onSubmit={guardarDatos} className="tarjeta space-y-4 p-5">
        <h2 className="font-semibold text-slate-900">Mis datos</h2>
        <Campo etiqueta="Nombre">
          <input className="entrada" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Teléfono">
            <input className="entrada" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          </Campo>
          <Campo etiqueta="Mi agencia" ayuda="Se usa como agencia sugerida al agregar carros.">
            <select className="entrada" value={f.agency_id} onChange={(e) => setF({ ...f, agency_id: e.target.value })}>
              <option value="">Sin agencia</option>
              {agencias.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </Campo>
        </div>
        {msg.error && <MensajeError texto={msg.error} />}
        {msg.datos && <p className="text-sm font-medium text-exito-700">{msg.datos}</p>}
        <button className="btn-primario" disabled={guardando === 'datos'}>
          {guardando === 'datos' && <LoaderCircle className="size-4 animate-spin" />} Guardar
        </button>
      </form>

      <section className="tarjeta p-5">
        <h2 className="mb-3 flex items-center gap-2 font-semibold text-slate-900">
          <ShieldCheck className="size-4 text-marca-600" /> Lo que puedo hacer como {nombreRol(yo.role)}
        </h2>
        <ul className="space-y-1.5 text-sm">
          <li className="text-slate-700">✓ Buscar y ver carros</li>
          {yo.area && (
            <li className="font-medium text-marca-800">
              ● Línea: {nombreLinea(yo.area).toLowerCase()}. Das de alta, editas, quitas y publicas solo {nombreLinea(yo.area).toLowerCase()}; buscas y mueves cualquier carro.
            </li>
          )}
          {PERMISOS.map((p) => (
            <li key={p.clave} className={yo.permissions.includes(p.clave) ? 'text-slate-700' : 'text-slate-400 line-through'}>
              {yo.permissions.includes(p.clave) ? '✓' : '✗'} {p.nombre}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-slate-500">
          Si necesitas otro permiso o cambiar de agencia, pídeselo a tu gerente o a Dirección.{' '}
          <Link to="/permisos" className="font-semibold text-marca-700 hover:underline">
            Ver qué puede hacer cada puesto
          </Link>
        </p>
      </section>

      <form onSubmit={cambiarPassword} className="tarjeta space-y-4 p-5">
        <h2 className="font-semibold text-slate-900">Cambiar contraseña</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Contraseña actual">
            <input className="entrada" type="password" required autoComplete="current-password" value={p.actual} onChange={(e) => setP({ ...p, actual: e.target.value })} />
          </Campo>
          <Campo etiqueta="Nueva contraseña" ayuda="Mínimo 8 caracteres">
            <input className="entrada" type="password" required minLength={8} autoComplete="new-password" value={p.nueva} onChange={(e) => setP({ ...p, nueva: e.target.value })} />
          </Campo>
        </div>
        {msg.errorP && <MensajeError texto={msg.errorP} />}
        {msg.password && <p className="text-sm font-medium text-exito-700">{msg.password}</p>}
        <button className="btn-secundario" disabled={guardando === 'password'}>
          {guardando === 'password' && <LoaderCircle className="size-4 animate-spin" />} Cambiar contraseña
        </button>
      </form>

      <DosPasos />
      <Equipos />

      <button onClick={salir} className="btn-peligro w-full">
        <LogOut className="size-4" /> Cerrar sesión
      </button>
    </div>
  );
}

/** Encender o apagar el código del celular. */
function DosPasos() {
  const { yo, recargar } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const [password, setPassword] = useState(DEMO ? PASSWORD_DEMO : '');
  const [error, setError] = useState<string | null>(null);
  const cerrar = () => {
    setAbierto(false);
    setError(null);
    recargar();
  };
  async function apagar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api('/yo/dos-pasos/apagar', { body: { password } });
      cerrar();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <section className="tarjeta p-5">
      <h2 className="flex items-center gap-2 font-semibold text-slate-900">
        <Smartphone className="size-4 text-marca-600" /> Verificación en dos pasos
        <span className={`ml-auto rounded-full px-2.5 py-1 text-xs font-bold ${yo!.dos_pasos ? 'bg-exito-100 text-exito-800' : 'bg-slate-100 text-slate-600'}`}>{yo!.dos_pasos ? 'Encendida' : 'Apagada'}</span>
      </h2>
      <p className="mt-1 mb-3 text-sm text-slate-600">Para entrar pide tu contraseña y un código de tu celular.</p>
      <button type="button" className="btn-secundario" onClick={() => setAbierto(true)}>
        {yo!.dos_pasos ? 'Apagar' : 'Encender'}
      </button>
      <Modal titulo={yo!.dos_pasos ? 'Apagar la verificación' : 'Verificación en dos pasos'} abierto={abierto} cerrar={cerrar}>
        {yo!.dos_pasos ? (
          <form onSubmit={apagar} className="space-y-4">
            <p className="text-sm text-slate-600">Para entrar bastará con tu contraseña.</p>
            <Campo etiqueta="Tu contraseña">
              <input className="entrada" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Campo>
            {error && <MensajeError texto={error} />}
            <button className="btn-peligro w-full">Apagar</button>
          </form>
        ) : (
          <EncenderDosPasos listo={cerrar} />
        )}
      </Modal>
    </section>
  );
}

/** Dónde tiene su sesión abierta. */
function Equipos() {
  const { datos, recargar } = useDatos(() => api<SesionAbierta[]>('/yo/sesiones'), []);
  const [error, setError] = useState<string | null>(null);
  const cerrar = (id: string) =>
    api(`/yo/sesiones/${id}`, { method: 'DELETE' })
      .then(() => recargar())
      .catch((e) => setError((e as Error).message));
  const otras = datos?.filter((x) => !x.actual) ?? [];
  return (
    <section className="tarjeta p-5">
      <h2 className="mb-1 flex items-center gap-2 font-semibold text-slate-900">
        <MonitorSmartphone className="size-4 text-marca-600" /> Dónde está abierta tu cuenta
      </h2>
      <ul className="divide-y divide-slate-100">
        {datos?.map((x) => (
          <li key={x.id} className="flex items-center gap-3 py-2.5 text-sm">
            <span className="min-w-0 flex-1">
              <b className="block text-slate-900">{x.device ?? 'Equipo sin identificar'}</b>
              <span className="text-slate-500">{x.actual ? 'Este equipo' : `Se usó ${hace(x.last_seen_at)}`}</span>
            </span>
            {!x.actual && (
              <button type="button" className="btn-secundario px-3" onClick={() => cerrar(x.id)}>
                Cerrar
              </button>
            )}
          </li>
        ))}
      </ul>
      {otras.length > 1 && (
        <button type="button" className="mt-2 text-sm font-semibold text-marca-700" onClick={() => cerrar('otras')}>
          Cerrar todas las demás
        </button>
      )}
      {error && <MensajeError texto={error} />}
      <p className="mt-2 text-xs text-slate-500">Si un equipo pasa 7 días sin usarse, su sesión se cierra sola.</p>
    </section>
  );
}
