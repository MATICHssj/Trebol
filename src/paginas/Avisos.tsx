import { Bell, BellRing, CheckCheck, LoaderCircle, Smartphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { activarTelefono, apagarTelefono, consultarAvisos, estadoTelefono, marcarLeidos, useAvisos, type EstadoTelefono } from '../avisos';
import { api } from '../api';
import { useEnviar } from '../apoyo';
import { Listo } from '../carro/Secciones';
import { iconoAviso } from '../componentes/Avisos';
import { Encabezado, MensajeError, Vacio } from '../componentes/ui';
import { hace } from '../util';

const TEXTO: Record<EstadoTelefono, string> = {
  activado: 'Este teléfono recibe tus avisos aunque la app esté cerrada.',
  apagado: 'Recibe los avisos en este teléfono aunque la app esté cerrada.',
  bloqueado: 'Este navegador tiene bloqueadas las notificaciones de la app. Actívalas en los ajustes del navegador y vuelve aquí.',
  no_se_puede: 'Aquí los avisos solo se ven dentro de la app. Para recibirlos con la app cerrada, ábrela en Chrome, Edge o Safari.',
  instalar: 'En iPhone primero hay que instalar la app en la pantalla de inicio y abrirla desde ahí.',
  sin_configurar: 'Los avisos con la app cerrada todavía no están activados en esta copia. Mientras tanto los ves aquí.',
  demo: 'En la demostración los avisos salen como tarjeta arriba de la pantalla. En la versión real también llegan al celular con la app cerrada.',
};

/** Todo lo que te ha avisado la app, y si quieres recibirlo en el celular. */
export function Avisos() {
  const { avisos, sin_leer } = useAvisos();
  const [tel, setTel] = useState<EstadoTelefono | null>(null);
  const [probado, setProbado] = useState(false);
  const { enviando, error, enviar } = useEnviar();
  const verTel = () => estadoTelefono().then(setTel, () => setTel(null));
  useEffect(() => {
    consultarAvisos();
    verTel();
  }, []);
  return (
    <div className="space-y-4">
      <Encabezado
        titulo="Avisos"
        subtitulo={sin_leer ? `${sin_leer} sin leer` : 'Estás al día.'}
        acciones={
          sin_leer > 0 && (
            <button className="btn-secundario" onClick={() => marcarLeidos()}>
              <CheckCheck className="size-4" /> Marcar todos como leídos
            </button>
          )
        }
      />
      {tel && (
        <section className="tarjeta flex flex-wrap items-center gap-3 p-4">
          <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${tel === 'activado' ? 'bg-exito-100 text-exito-700' : 'bg-slate-100 text-slate-600'}`}>
            {tel === 'activado' ? <BellRing className="size-5" /> : <Smartphone className="size-5" />}
          </span>
          <p className="min-w-52 flex-1 text-sm text-slate-700">{TEXTO[tel]}</p>
          {tel === 'apagado' && (
            <button className="btn-primario" disabled={enviando} onClick={() => enviar(activarTelefono).then(verTel)}>
              {enviando && <LoaderCircle className="size-4 animate-spin" />} Activar en este teléfono
            </button>
          )}
          {tel === 'instalar' && (
            <Link className="btn-secundario" to="/instalar">
              Cómo instalarla
            </Link>
          )}
          {tel === 'activado' && (
            <span className="flex gap-2">
              <button className="btn-secundario" disabled={enviando} onClick={() => enviar(() => api('/avisos/telefono/prueba', { method: 'POST' })).then((ok) => setProbado(ok))}>
                Mandar uno de prueba
              </button>
              <button className="btn-secundario" disabled={enviando} onClick={() => enviar(apagarTelefono).then(verTel)}>
                Apagar
              </button>
            </span>
          )}
        </section>
      )}
      {probado && !error && <Listo>Enviado. Debe llegar en unos segundos.</Listo>}
      {error && <MensajeError texto={error} />}
      {avisos.length === 0 ? (
        <Vacio icono={<Bell className="size-7" />} titulo="Todavía no hay avisos" texto="Aquí aparecen llegadas de autos, apartados por vencer, citas, guardias, avalúos y lo que se atrase." />
      ) : (
        <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
          {avisos.map((a) => (
            <li key={a.id}>
              <Link to={a.link} onClick={() => !a.read_at && marcarLeidos(a.id)} className={`flex items-start gap-3 px-4 py-3 hover:bg-slate-50 ${a.read_at ? '' : 'bg-marca-50/60'}`}>
                <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${a.read_at ? 'bg-slate-100 text-slate-500' : 'bg-marca-700 text-white'}`}>{iconoAviso(a.kind)}</span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-[15px] leading-snug text-slate-900 ${a.read_at ? 'font-medium' : 'font-bold'}`}>{a.title}</span>
                  {a.body && <span className="block text-sm text-slate-600">{a.body}</span>}
                  <span className="block text-xs text-slate-500">{hace(a.created_at)}</span>
                </span>
                {!a.read_at && <span className="mt-2 size-2.5 shrink-0 rounded-full bg-marca-600" aria-label="Sin leer" />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
