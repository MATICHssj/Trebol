import { CircleCheck, Download, LoaderCircle, Presentation } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { api } from '../api';
import { IlustracionAgencia, Logo } from '../componentes/Marca';
import { CampoCodigo, CodigoDeEjemplo, EncenderDosPasos } from '../componentes/DosPasos';
import { Campo, MensajeError } from '../componentes/ui';
import { USUARIOS_DEMO } from '../demo/datos';
import { comoApp, DEMO, PASSWORD_DEMO, WEB } from '../modo';
import { Version } from './Instalar';
import { useSesion } from '../sesion';
import { empezarRecorrido, TOTAL_PASOS } from '../demo/Recorrido';
import { CLIENTE } from '../grupo';
import { PRODUCTO } from '../../shared/producto';

function Pantalla({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center bg-fondo pb-10">
      <div className="pt-seguro w-full bg-marca-700">
        <div className="mx-auto flex max-w-xl flex-col items-center px-4 pt-6">
          <div className="flex w-full items-center justify-center gap-2">
            <Logo claro />
            {WEB && <span className="rounded-full bg-oro-400 px-2.5 py-1 text-[11px] font-extrabold text-marca-950 uppercase">Beta</span>}
          </div>
          {WEB && !comoApp() && (
            <Link to="/instalar" className="mt-4 inline-flex items-center gap-2 rounded-full bg-exito-500 px-4 py-2.5 text-sm font-bold text-white shadow-lg hover:bg-exito-600">
              <Download className="size-4" /> Instalar la app
            </Link>
          )}
          <IlustracionAgencia className="mt-5 w-full max-w-md" />
        </div>
      </div>
      <div className="tarjeta relative mt-4 w-[calc(100%-2rem)] max-w-sm p-6 shadow-xl shadow-marca-900/10">{children}</div>
      {DEMO && (
        <p className="mt-6 max-w-xs text-center text-xs text-slate-500">
          {WEB
            ? 'Versión beta: los datos son de ejemplo y se guardan solo en este teléfono o computadora.'
            : 'Demostración: los datos son de ejemplo y se guardan solo en este navegador.'}
        </p>
      )}
      <Version className="mt-2 max-w-xs" />
      <p className="mt-2 text-xs text-slate-400">Funciona con {PRODUCTO.nombre}</p>
    </div>
  );
}

/** Entró con una contraseña temporal: pone la suya antes de usar la app. */
export function PonerContrasena() {
  const { yo, salir, recargar } = useSesion();
  const [nueva, setNueva] = useState('');
  const [otra, setOtra] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (nueva !== otra) return setError('Las dos contraseñas no son iguales');
    setEnviando(true);
    setError(null);
    try {
      await api('/yo/password', { body: { nueva } });
      await recargar();
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
    }
  }
  return (
    <Pantalla>
      <h1 className="text-xl font-bold text-slate-900">Pon tu contraseña</h1>
      <p className="mt-1 mb-5 text-sm text-slate-500">Hola, {yo?.name.split(' ')[0]}. Entraste con una contraseña temporal. Escribe una que solo sepas tú.</p>
      <form onSubmit={guardar} className="space-y-4">
        <Campo etiqueta="Contraseña nueva" ayuda="Mínimo 8 caracteres">
          <input className="entrada" type="password" autoComplete="new-password" required minLength={8} value={nueva} onChange={(e) => setNueva(e.target.value)} />
        </Campo>
        <Campo etiqueta="Escríbela otra vez">
          <input className="entrada" type="password" autoComplete="new-password" required value={otra} onChange={(e) => setOtra(e.target.value)} />
        </Campo>
        {error && <MensajeError texto={error} />}
        <button className="btn-primario w-full py-3" disabled={enviando}>
          {enviando && <LoaderCircle className="size-4 animate-spin" />} Guardar y entrar
        </button>
      </form>
      <button className="mt-4 w-full text-sm font-semibold text-slate-600" onClick={salir}>
        Salir
      </button>
    </Pantalla>
  );
}

/** Su grupo le pide la verificación en dos pasos: la enciende antes de usar la app. */
export function PonerDosPasos() {
  const { salir, recargar } = useSesion();
  return (
    <Pantalla>
      <h1 className="mb-1 text-xl font-bold text-slate-900">Protege tu cuenta</h1>
      <p className="mb-4 text-sm text-slate-500">Tu grupo pide la verificación en dos pasos a tu puesto. Se enciende una sola vez.</p>
      <EncenderDosPasos listo={recargar} />
      <button className="mt-4 w-full text-sm font-semibold text-slate-600" onClick={salir}>
        Salir
      </button>
    </Pantalla>
  );
}

const PRINCIPALES = USUARIOS_DEMO.filter((u) => u.panel).sort((a, b) => a.orden - b.orden);

export function Entrar() {
  const { entrar } = useSesion();
  const ubicacion = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  // La contraseña está bien y falta el código del celular
  const [falta, setFalta] = useState<{ email: string; password: string } | null>(null);
  const [codigo, setCodigo] = useState('');

  async function pedir(correo: string, clave: string) {
    if ((await entrar(correo, clave)) === 'codigo') {
      setCodigo('');
      setFalta({ email: correo, password: clave });
      window.scrollTo({ top: 0 });
    }
  }
  async function enviarCodigo(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await entrar(falta!.email, falta!.password, codigo);
    } catch (err) {
      setError((err as Error).message);
      setCodigo('');
    } finally {
      setEnviando(false);
    }
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await pedir(email.trim(), password);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  const [todas, setTodas] = useState(false);
  const veniaDeQR = ubicacion.pathname.startsWith('/c/');

  async function entrarComo(correo: string) {
    setEnviando(true);
    setError(null);
    try {
      await pedir(correo, PASSWORD_DEMO);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  if (falta) {
    return (
      <Pantalla>
        <h1 className="text-xl font-bold text-slate-900">Escribe tu código</h1>
        <p className="mt-1 mb-5 text-sm text-slate-500">Tu contraseña está bien. Falta el código de 6 números que sale en tu app de códigos.</p>
        <form onSubmit={enviarCodigo} className="space-y-4">
          <CodigoDeEjemplo email={falta.email} usar={setCodigo} />
          <CampoCodigo valor={codigo} cambiar={setCodigo} ayuda="Si perdiste tu celular, escribe uno de tus códigos de respaldo" />
          {error && <MensajeError texto={error} />}
          <button className="btn-primario w-full py-3" disabled={enviando}>
            {enviando && <LoaderCircle className="size-4 animate-spin" />} Entrar
          </button>
        </form>
        <button
          className="mt-4 w-full text-sm font-semibold text-slate-600"
          onClick={() => {
            setFalta(null);
            setError(null);
          }}
        >
          Regresar
        </button>
      </Pantalla>
    );
  }

  return (
    <Pantalla>
      {DEMO && CLIENTE.aviso && <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">{CLIENTE.aviso}</p>}
      {DEMO && (
        <button
          type="button"
          onClick={empezarRecorrido}
          className="mb-6 flex w-full items-center gap-3 rounded-2xl bg-marca-900 p-4 text-left text-white shadow-md transition hover:bg-marca-950"
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/10">
            <Presentation className="size-6 text-oro-300" />
          </span>
          <span>
            <span className="block font-bold">Ver el recorrido guiado</span>
            <span className="block text-sm text-white/75">Para presentar: {TOTAL_PASOS} pasos, con la persona y la pantalla de cada uno.</span>
          </span>
        </button>
      )}
      {DEMO && (
        <div className="mb-6">
          <h1 className="text-xl font-bold text-slate-900">¿Quién eres hoy?</h1>
          <p className="mt-1 mb-4 text-sm text-slate-500">Cada puesto entra a su propio panel. Toca uno para verlo.</p>
          <div className="space-y-2">
            {(todas ? [...PRINCIPALES, ...USUARIOS_DEMO.filter((u) => u.status === 'activo' && !u.panel)] : PRINCIPALES).map((u) => (
              <button
                key={u.email}
                onClick={() => entrarComo(u.email)}
                disabled={enviando}
                className="flex w-full items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5 text-left transition hover:border-marca-300 hover:bg-marca-50"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-marca-100 text-xs font-bold text-marca-800">
                  {u.name.split(' ').map((p) => p[0]).slice(0, 2).join('')}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-900">{u.panel ?? u.name}</span>
                  <span className="block truncate text-xs text-slate-500">{u.panel ? `${u.name}. ${u.puesto}` : u.puesto}</span>
                </span>
              </button>
            ))}
          </div>
          <button type="button" className="mt-3 text-sm font-semibold text-marca-700" onClick={() => setTodas(!todas)}>
            {todas ? 'Ver solo los principales' : 'Ver a todos'}
          </button>
          <p className="mt-4 text-xs text-slate-500">
            También puedes crear una cuenta nueva y aprobarla entrando como Administración. Contraseña de todas: <b>{PASSWORD_DEMO}</b>
          </p>
          <div className="my-5 border-t border-slate-200" />
        </div>
      )}
      <h1 className="text-xl font-bold text-slate-900">Iniciar sesión</h1>
      <p className="mt-1 mb-5 text-sm text-slate-500">
        {veniaDeQR ? 'Entra para ver el carro que escaneaste.' : 'Busca dónde está cada carro y registra sus movimientos.'}
      </p>
      <form onSubmit={enviar} className="space-y-4">
        <Campo etiqueta="Correo">
          <input className="entrada" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Campo>
        <Campo etiqueta="Contraseña">
          <input
            className="entrada"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Campo>
        {error && <MensajeError texto={error} />}
        <button className="btn-primario w-full py-3" disabled={enviando}>
          {enviando && <LoaderCircle className="size-4 animate-spin" />} Entrar
        </button>
      </form>
      <details className="mt-4 text-sm text-slate-600">
        <summary className="cursor-pointer text-center font-semibold text-marca-700">Olvidé mi contraseña</summary>
        <p className="mt-2 rounded-xl bg-slate-50 p-3">Pídele a tu gerente o a Dirección una contraseña temporal. Te la dan desde «Personal», y al entrar pones una nueva.</p>
      </details>
      <p className="mt-5 text-center text-sm text-slate-600">
        ¿No tienes cuenta?{' '}
        <Link to="/registro" className="font-semibold text-marca-700 hover:underline">
          Regístrate
        </Link>
      </p>
    </Pantalla>
  );
}

export function Registro() {
  const [agencias, setAgencias] = useState<{ id: string; name: string }[]>([]);
  const [f, setF] = useState({ name: '', email: '', phone: '', agency_id: '', password: '' });
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [listo, setListo] = useState<'pendiente' | 'activo' | null>(null);

  useEffect(() => {
    api<{ id: string; name: string }[]>('/auth/agencias').then(setAgencias).catch(() => {});
  }, []);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      const r = await api<{ status: 'pendiente' | 'activo' }>('/auth/registro', { body: f });
      setListo(r.status);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  if (listo) {
    return (
      <Pantalla>
        <div className="flex flex-col items-center text-center">
          <CircleCheck className="mb-3 size-12 text-marca-600" />
          <h1 className="text-xl font-bold text-slate-900">¡Cuenta creada!</h1>
          {listo === 'pendiente' ? (
            <p className="mt-2 text-sm text-slate-600">
              Tu cuenta quedó <b>pendiente de aprobación</b>. Avísale a un administrador para que la apruebe y te dé permisos. Después
              podrás entrar con tu correo y contraseña.
            </p>
          ) : (
            <p className="mt-2 text-sm text-slate-600">Eres la primera cuenta, así que quedaste como administrador.</p>
          )}
          <Link to="/" className="btn-primario mt-6 w-full">
            Ir a iniciar sesión
          </Link>
        </div>
      </Pantalla>
    );
  }

  const cambiar = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  return (
    <Pantalla>
      <h1 className="text-xl font-bold text-slate-900">Crear cuenta</h1>
      <p className="mt-1 mb-5 text-sm text-slate-500">Un administrador revisará tu solicitud y te dará permisos.</p>
      <form onSubmit={enviar} className="space-y-4">
        <Campo etiqueta="Nombre completo">
          <input className="entrada" required autoComplete="name" value={f.name} onChange={cambiar('name')} />
        </Campo>
        <Campo etiqueta="Correo">
          <input className="entrada" type="email" required autoComplete="email" value={f.email} onChange={cambiar('email')} />
        </Campo>
        <Campo etiqueta="Teléfono (opcional)">
          <input className="entrada" type="tel" autoComplete="tel" value={f.phone} onChange={cambiar('phone')} />
        </Campo>
        <Campo etiqueta="¿En qué agencia trabajas?">
          <select className="entrada" value={f.agency_id} onChange={cambiar('agency_id')}>
            <option value="">Elegir después</option>
            {agencias.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="Contraseña" ayuda="Mínimo 8 caracteres">
          <input className="entrada" type="password" required minLength={8} autoComplete="new-password" value={f.password} onChange={cambiar('password')} />
        </Campo>
        {error && <MensajeError texto={error} />}
        <button className="btn-primario w-full py-3" disabled={enviando}>
          {enviando && <LoaderCircle className="size-4 animate-spin" />} Crear cuenta
        </button>
      </form>
      <p className="mt-5 text-center text-sm text-slate-600">
        ¿Ya tienes cuenta?{' '}
        <Link to="/" className="font-semibold text-marca-700 hover:underline">
          Inicia sesión
        </Link>
      </p>
    </Pantalla>
  );
}
