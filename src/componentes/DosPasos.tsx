// Verificación en dos pasos: escribir el código al entrar y encenderla con el celular.
import { Copy, LoaderCircle, ShieldCheck } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../api';
import { GRUPO } from '../grupo';
import { DEMO, PASSWORD_DEMO, servidorDemo } from '../modo';
import { useSesion } from '../sesion';
import { Campo, MensajeError } from './ui';

/** En la demostración no hay celular con los códigos: se enseña aquí el que saldría. */
export function CodigoDeEjemplo({ email, usar }: { email: string; usar: (c: string) => void }) {
  const [codigo, setCodigo] = useState<string | null>(null);
  useEffect(() => {
    if (!DEMO) return;
    let vivo = true;
    const ver = () => servidorDemo()?.codigo(email).then((c) => vivo && setCodigo(c));
    ver();
    const t = setInterval(ver, 2000);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [email]);
  if (!DEMO || !codigo) return null;
  return (
    <button type="button" onClick={() => usar(codigo)} className="flex w-full items-center justify-between gap-3 rounded-xl bg-marca-50 px-4 py-3 text-left ring-1 ring-marca-200 hover:bg-marca-100">
      <span className="text-sm text-slate-700">
        En tu celular se vería
        <b className="block font-mono text-xl tracking-widest text-marca-900">
          {codigo.slice(0, 3)} {codigo.slice(3)}
        </b>
      </span>
      <span className="text-sm font-semibold text-marca-700">Usar</span>
    </button>
  );
}

export function CampoCodigo({ valor, cambiar, ayuda }: { valor: string; cambiar: (v: string) => void; ayuda?: string }) {
  return (
    <Campo etiqueta="Código" ayuda={ayuda}>
      <input className="entrada text-center font-mono text-xl tracking-widest" autoFocus autoComplete="one-time-code" inputMode={ayuda ? undefined : 'numeric'} required maxLength={12} value={valor} onChange={(e) => cambiar(e.target.value)} />
    </Campo>
  );
}

/** Los pasos para encenderla. `listo` se llama cuando ya guardó sus códigos de respaldo. */
export function EncenderDosPasos({ listo }: { listo: () => void }) {
  const { yo } = useSesion();
  const [password, setPassword] = useState(DEMO ? PASSWORD_DEMO : '');
  const [secreto, setSecreto] = useState<string | null>(null);
  const [svg, setSvg] = useState('');
  const [codigo, setCodigo] = useState('');
  const [respaldo, setRespaldo] = useState<string[] | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function hacer(e: FormEvent, f: () => Promise<void>) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await f();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnviando(false);
    }
  }
  const empezar = (e: FormEvent) =>
    hacer(e, async () => {
      const r = await api<{ secreto: string }>('/yo/dos-pasos', { body: { password } });
      const nombre = encodeURIComponent(GRUPO.corto);
      setSvg(await QRCode.toString(`otpauth://totp/${nombre}:${encodeURIComponent(yo!.email)}?secret=${r.secreto}&issuer=${nombre}`, { type: 'svg', margin: 1 }));
      setSecreto(r.secreto);
    });
  const confirmar = (e: FormEvent) =>
    hacer(e, async () => {
      setRespaldo((await api<{ codigos: string[] }>('/yo/dos-pasos/confirmar', { body: { codigo } })).codigos);
    });
  const boton = (texto: string) => (
    <button className="btn-primario w-full py-3" disabled={enviando}>
      {enviando && <LoaderCircle className="size-4 animate-spin" />} {texto}
    </button>
  );

  if (respaldo) {
    return (
      <div className="space-y-4">
        <p className="flex items-center gap-2 font-semibold text-exito-700">
          <ShieldCheck className="size-5" /> Ya quedó encendida
        </p>
        <p className="text-sm text-slate-600">Guarda estos códigos de respaldo. Si pierdes tu celular, cada uno te deja entrar una vez. No se vuelven a mostrar.</p>
        <ul className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-center font-mono text-slate-900 select-all">
          {respaldo.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <button type="button" className="btn-secundario w-full" onClick={() => navigator.clipboard?.writeText(respaldo.join('\n')).then(() => setCopiado(true), () => {})}>
          <Copy className="size-4" /> {copiado ? 'Copiados' : 'Copiar códigos'}
        </button>
        <button type="button" className="btn-primario w-full py-3" onClick={listo}>
          Ya los guardé
        </button>
      </div>
    );
  }
  if (secreto) {
    return (
      <form onSubmit={confirmar} className="space-y-4">
        <p className="text-sm text-slate-600">Escanea este código con Google Authenticator, Microsoft Authenticator o la app que uses para tus códigos.</p>
        <div className="mx-auto w-44 overflow-hidden rounded-xl bg-white ring-1 ring-slate-200" role="img" aria-label="Código QR para tu app de códigos" dangerouslySetInnerHTML={{ __html: svg }} />
        <details className="text-sm text-slate-600">
          <summary className="cursor-pointer font-semibold text-marca-700">No puedo escanearlo</summary>
          <p className="mt-2">Escribe esta clave en tu app de códigos:</p>
          <code className="mt-1 block rounded-lg bg-slate-100 p-2 text-xs break-all select-all">{secreto}</code>
        </details>
        <CodigoDeEjemplo email={yo!.email} usar={setCodigo} />
        <CampoCodigo valor={codigo} cambiar={setCodigo} />
        {error && <MensajeError texto={error} />}
        {boton('Encender')}
      </form>
    );
  }
  return (
    <form onSubmit={empezar} className="space-y-4">
      <p className="text-sm text-slate-600">Además de tu contraseña, al entrar escribes un código de tu celular. Así nadie entra solo con saberse tu contraseña.</p>
      <Campo etiqueta="Tu contraseña">
        <input className="entrada" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Campo>
      {error && <MensajeError texto={error} />}
      {boton('Empezar')}
    </form>
  );
}
