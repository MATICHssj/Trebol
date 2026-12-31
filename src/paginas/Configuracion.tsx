import { Check } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ETAPAS, MODULOS, OCULTOS_PILOTO, type AjustesPreparacion, type AjustesRotacion } from '../../shared/control';
import type { AjustesPrivacidad } from '../../shared/clientes';
import { api } from '../api';
import { useEnviar } from '../apoyo';
import { Campo, Cargando, Encabezado, MensajeError } from '../componentes/ui';
import { useSesion } from '../sesion';
import { useDatos } from '../util';

interface Ajustes {
  apagados: string[];
  preparacion: AjustesPreparacion;
  rotacion: AjustesRotacion;
  privacidad: AjustesPrivacidad;
}

/** Lo que cada grupo ajusta a su manera: qué partes de la app usa y con qué números calcula. */
export function Configuracion() {
  const { recargar: recargarYo } = useSesion();
  const { datos, error, cargando, recargar } = useDatos(() => api<Ajustes>('/ajustes'), []);
  if (cargando && !datos) return <Cargando />;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Encabezado titulo="Configuración" subtitulo="Deja la app a la medida de tu grupo. Los cambios valen para todos." />
      {error && <MensajeError texto={error} reintentar={() => recargar()} />}
      {datos && (
        <>
          <Modulos apagados={datos.apagados} hecho={() => (recargar(true), recargarYo())} />
          <Numeros
            titulo="Días para cada etapa de preparación"
            texto="Si un seminuevo se pasa, sale en rojo."
            ruta="/ajustes/preparacion"
            valores={datos.preparacion.dias}
            campos={ETAPAS.map((e) => [e.clave, e.nombre])}
            cuerpo={(dias) => ({ dias })}
          />
          <Numeros
            titulo="Costo de tener un auto parado"
            texto="Con esto se calcula «Autos parados». Los números que vienen puestos son de ejemplo: usa los de tu financiera y los tuyos."
            ruta="/ajustes/rotacion"
            valores={datos.rotacion as unknown as Record<string, number>}
            campos={[
              ['tasa', 'Tasa anual del plan piso o crédito (%)'],
              ['fijo', 'Gasto fijo por auto al día ($)'],
              ['gracia', 'Días sin intereses en nuevos'],
            ]}
            cuerpo={(v) => v}
          />
          <Numeros
            letras
            titulo="Aviso de privacidad"
            texto="Con esto se arma la página que tus asesores le mandan a los clientes. Pídele a tu abogado que la revise antes de usarla."
            ruta="/ajustes/privacidad"
            valores={datos.privacidad as unknown as Record<string, string>}
            campos={[
              ['responsable', 'Razón social de la empresa'],
              ['domicilio', 'Domicilio completo'],
              ['contacto', 'Correo o teléfono para solicitudes'],
            ]}
            cuerpo={(v) => v}
          />
          <p className="text-sm">
            <Link className="font-semibold text-marca-700 underline" to="/privacidad">
              Ver cómo queda el aviso
            </Link>
          </p>
          <p className="text-sm text-slate-600">
            La tasa y los plazos para los clientes se cambian en{' '}
            <Link className="font-semibold text-marca-700 underline" to="/cotizaciones">
              Cotizaciones
            </Link>
            . El nombre, los colores y el logo se ponen al preparar tu copia.
          </p>
        </>
      )}
    </div>
  );
}

function Tarjeta({ titulo, texto, children }: { titulo: string; texto: string; children: ReactNode }) {
  return (
    <section className="tarjeta p-4">
      <h2 className="font-semibold text-slate-900">{titulo}</h2>
      <p className="mb-3 text-sm text-slate-600">{texto}</p>
      {children}
    </section>
  );
}

function Modulos({ apagados, hecho }: { apagados: string[]; hecho: () => void }) {
  const { enviando, error, enviar } = useEnviar();
  const guardar = async (ocultos: string[]) => {
    await enviar(() => api('/ajustes/modulos', { method: 'PUT', body: { ocultos } }));
    hecho();
  };
  return (
    <Tarjeta titulo="Qué partes de la app usan" texto="Lo que apagues desaparece para todos y deja de mandar recordatorios. No se borra nada: al prenderlo vuelve como estaba. Buscar, mover, llaves y conteos siempre están.">
      <div className="mb-3 flex flex-wrap gap-2">
        <button className="btn-secundario py-2 text-sm" disabled={enviando} onClick={() => guardar(OCULTOS_PILOTO)}>
          Solo lo básico, para empezar
        </button>
        <button className="btn-secundario py-2 text-sm" disabled={enviando || !apagados.length} onClick={() => guardar([])}>
          Prender todo
        </button>
      </div>
      <ul className="divide-y divide-slate-100">
        {MODULOS.map((m) => {
          const si = !apagados.includes(m.clave);
          return (
            <li key={m.clave}>
              <button
                type="button"
                role="switch"
                aria-checked={si}
                aria-label={m.nombre}
                disabled={enviando}
                onClick={() => guardar(si ? [...apagados, m.clave] : apagados.filter((x) => x !== m.clave))}
                className="flex w-full items-center gap-3 py-2.5 text-left"
              >
                <span className="min-w-0 flex-1">
                  <b className="block text-[15px] text-slate-900">{m.nombre}</b>
                  <span className="block text-sm text-slate-600">{m.detalle}</span>
                </span>
                <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${si ? 'bg-exito-600' : 'bg-slate-300'}`}>
                  <span className={`absolute top-1 size-5 rounded-full bg-white transition-all ${si ? 'left-6' : 'left-1'}`} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {error && <MensajeError texto={error} />}
    </Tarjeta>
  );
}

function Numeros({ titulo, texto, ruta, valores, campos, cuerpo, letras }: { titulo: string; texto: string; ruta: string; valores: Record<string, number | string>; campos: [string, string][]; cuerpo: (v: Record<string, string>) => unknown; letras?: boolean }) {
  const deInicio = () => Object.fromEntries(campos.map(([k]) => [k, String(valores[k] ?? '')]));
  const [f, setF] = useState<Record<string, string>>(deInicio);
  const [listo, setListo] = useState(false);
  const { enviando, error, enviar } = useEnviar();
  useEffect(() => {
    if (!listo) return;
    const t = setTimeout(() => setListo(false), 3000);
    return () => clearTimeout(t);
  }, [listo]);
  async function guardar(e: FormEvent) {
    e.preventDefault();
    setListo(await enviar(() => api(ruta, { method: 'PUT', body: cuerpo(f) })));
  }
  return (
    <Tarjeta titulo={titulo} texto={texto}>
      <form onSubmit={guardar} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          {campos.map(([k, n]) => (
            <Campo key={k} etiqueta={n}>
              <input className="entrada" inputMode={letras ? undefined : 'decimal'} maxLength={letras ? 200 : 12} required value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
            </Campo>
          ))}
        </div>
        {error && <MensajeError texto={error} />}
        <button className="btn-primario" disabled={enviando}>
          {listo ? (
            <>
              <Check className="size-4" /> Guardado
            </>
          ) : (
            'Guardar'
          )}
        </button>
      </form>
    </Tarjeta>
  );
}
