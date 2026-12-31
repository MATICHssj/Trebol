import { Database, Download, History, Images, LoaderCircle, MonitorSmartphone, Search, ShieldCheck, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { DIAS_AVISO_BORRADO, DIAS_PLAZO, DOS_PASOS, nombreDias, PLAZOS, type EspacioFotos, type Plazo, type QuienDosPasos, type SesionAbierta } from '../../shared/datos';
import { api } from '../api';
import { diaMx, Opciones, Pestanas } from '../apoyo';
import { HojasMes, proximaHoja } from '../componentes/HojasMes';
import { Campo, Cargando, Encabezado, MensajeError, useConfirmar } from '../componentes/ui';
import { guardarArchivo } from '../descargar';
import { exportarExcel } from '../exportar';
import { CLAVE } from '../grupo';
import { useSesion } from '../sesion';
import { fecha, hace, numero, useDatos } from '../util';

interface Registro {
  tipo: string;
  id: string;
  nombre: string;
  tel: string | null;
  detalle: string | null;
  fecha: string;
  conserva: string | null;
}
const TIPO: Record<string, string> = { seguimiento: 'Seguimiento', cita: 'Cita', cotizacion: 'Cotización', avaluo: 'Avalúo', auto: 'Apartado o venta' };

type Parte = 'mes' | 'fotos' | 'accesos' | 'clientes';
const PARTES: { valor: Parte; nombre: string }[] = [
  { valor: 'mes', nombre: 'Cada mes' },
  { valor: 'fotos', nombre: 'Fotos' },
  { valor: 'accesos', nombre: 'Accesos' },
  { valor: 'clientes', nombre: 'Clientes' },
];

/** La hoja de cada mes, cuánto se guardan las fotos, quién entra y los datos de los clientes. */
export function Datos() {
  const { yo } = useSesion();
  const [p, setP] = useSearchParams();
  const parte = PARTES.find((x) => x.valor === p.get('ver'))?.valor ?? 'mes';
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Encabezado titulo="Datos y seguridad" subtitulo="Qué se guarda, cuánto tiempo y quién entra." />
      <Pestanas valor={parte} opciones={PARTES} elegir={(v) => setP({ ver: v }, { replace: true })} />
      {parte === 'mes' && (
        <>
          <section className="tarjeta p-4">
            <h2 className="font-semibold text-slate-900">La hoja de cada mes</h2>
            <p className="mt-1 mb-2 text-sm text-slate-600">
              La app la hace sola el día 1, con ventas, comisiones, inventario y taller. No lleva datos de clientes y ya no cambia, aunque después corrijas una comisión. La siguiente sale el {proximaHoja()}.
            </p>
            <HojasMes />
          </section>
          {yo?.role === 'director' && <Respaldo />}
        </>
      )}
      {parte === 'fotos' && <Fotos />}
      {parte === 'accesos' && <Accesos />}
      {parte === 'clientes' && <Clientes />}
    </div>
  );
}

const peso = (b: number) => (b >= 1_073_741_824 ? `${(b / 1_073_741_824).toFixed(1)} GB` : b >= 1_048_576 ? `${Math.round(b / 1_048_576)} MB` : b ? `${Math.max(1, Math.round(b / 1024))} KB` : '0');
const cuantos = (n: number, uno: string, varios: string) => `${numero(n)} ${n === 1 ? uno : varios}`;
const DE: Record<Plazo, [string, string]> = { autos: ['auto', 'autos'], golpes: ['golpe', 'golpes'], avaluos: ['avalúo', 'avalúos'], clientes: ['registro', 'registros'] };

function Fotos() {
  const { preguntar, dialogo } = useConfirmar();
  const { datos: d, error, recargar } = useDatos(() => api<EspacioFotos>('/datos/fotos'), []);
  const [mal, setMal] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  if (error) return <MensajeError texto={error} />;
  if (!d) return <Cargando />;
  const fotos = d.por_borrar.filter((x) => x.clave !== 'clientes').reduce((s, x) => s + x.n, 0);
  const bytes = d.por_borrar.reduce((s, x) => s + x.bytes, 0);
  const clientes = d.por_borrar.find((x) => x.clave === 'clientes')?.n ?? 0;
  const total = d.grupos.reduce((s, x) => s + x.bytes, 0);
  // Cálculo a un año: 12 fotos por auto de 300 KB, su versión chica de 40 KB, y los autos que se entregan hoy
  const [grande, chica] = [12 * 300 * 1024, 12 * 40 * 1024];
  const alAno = (d.entregados_90 / 90) * 365;
  const sinBorrar = (alAno + d.inventario) * (grande + chica);
  const borrando = ((d.entregados_90 / 90) * d.borrado.plazos.autos + d.inventario) * (grande + chica) + alAno * 40 * 1024;

  async function hacer(f: () => Promise<string>) {
    setOcupado(true);
    setMal(null);
    setAviso(null);
    try {
      setAviso(await f());
    } catch (e) {
      setMal((e as Error).message);
    } finally {
      await recargar();
      setOcupado(false);
    }
  }
  const guardar = (b: { plazos?: Partial<Record<Plazo, number>>; auto?: boolean }) =>
    hacer(async () => {
      await api('/datos/borrado', { method: 'PUT', body: { plazos: { ...d.borrado.plazos, ...b.plazos }, auto: b.auto ?? d.borrado.auto } });
      return 'Guardado.';
    });
  async function borrar() {
    if (!(await preguntar('Borrar lo que ya cumplió su plazo', `Se borran ${cuantos(fotos, 'foto', 'fotos')} (${peso(bytes)}) y los datos de ${cuantos(clientes, 'registro', 'registros')} de clientes. Las fotos borradas no se recuperan.`, 'Borrar', true))) return;
    await hacer(async () => {
      const r = await api<{ fotos: number; clientes: number; bytes: number }>('/datos/borrar-vencido', { body: { fotos, clientes } });
      return `Listo: se borraron ${cuantos(r.fotos, 'foto', 'fotos')} y se liberaron ${peso(r.bytes)}.`;
    });
  }

  return (
    <>
      {dialogo}
      <section className="tarjeta p-4">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900">
          <Images className="size-4 text-marca-700" /> Cuánto ocupan
        </h2>
        <p className="mt-2 text-3xl font-bold text-slate-900">{peso(total)}</p>
        <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {d.grupos.map((x) => (
            <div key={x.nombre}>
              <dt className="text-xs font-medium text-slate-500">{x.nombre}</dt>
              <dd className="text-sm font-semibold text-slate-900">
                {cuantos(x.n, 'foto', 'fotos')} <span className="font-normal text-slate-500">· {peso(x.bytes)}</span>
              </dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
          En un año, con 12 fotos por auto y lo que entregan hoy, serían <b className="text-slate-900">{peso(sinBorrar)}</b> sin borrar nada y <b className="text-exito-700">{peso(borrando)}</b> con estos plazos.
        </div>
      </section>

      <section className="tarjeta p-4">
        <h2 className="font-semibold text-slate-900">Cuánto se guarda</h2>
        <ul className="mt-1 divide-y divide-slate-100">
          {PLAZOS.map((p) => (
            <li key={p.clave} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <span className="min-w-52 flex-1 text-sm">
                <b className="block text-slate-900">{p.nombre}</b>
                <span className="text-slate-600">{p.queda}.</span>
              </span>
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <select className="entrada w-28" aria-label={p.nombre} disabled={!d.puede_borrar || ocupado} value={d.borrado.plazos[p.clave]} onChange={(e) => guardar({ plazos: { [p.clave]: Number(e.target.value) } })}>
                  {DIAS_PLAZO.filter((x) => x >= p.min).map((x) => (
                    <option key={x} value={x}>
                      {nombreDias(x)}
                    </option>
                  ))}
                </select>
                {p.desde}
              </label>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-500">Las ventas, los precios y los movimientos no se borran. Pregunta a tu contador y a tu abogado cuánto deben guardar.</p>
      </section>

      <section className="tarjeta p-4">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900">
          <Trash2 className="size-4 text-marca-700" /> Ya cumplió su plazo
        </h2>
        {fotos || clientes ? (
          <>
            <ul className="mt-2 space-y-1.5 text-sm text-slate-700">
              {d.por_borrar
                .filter((x) => x.n)
                .map((x) => (
                  <li key={x.clave}>
                    {x.clave === 'clientes' ? (
                      <>Nombre y teléfono en {cuantos(x.n, 'registro', 'registros')} de clientes</>
                    ) : (
                      <>
                        <b className="text-slate-900">{cuantos(x.n, 'foto', 'fotos')}</b> de {cuantos(x.de, ...DE[x.clave])} · {peso(x.bytes)}
                      </>
                    )}
                  </li>
                ))}
            </ul>
            {d.puede_borrar && (
              <button className="btn-peligro mt-3" disabled={ocupado} onClick={borrar}>
                {ocupado ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />} Borrar ahora
              </button>
            )}
          </>
        ) : (
          <p className="mt-2 text-sm text-slate-600">No hay nada por borrar.</p>
        )}
        {d.puede_borrar && (
          <label className="mt-4 flex items-start gap-3 border-t border-slate-100 pt-4 text-sm">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-marca-700" disabled={ocupado} checked={d.borrado.auto} onChange={(e) => guardar({ auto: e.target.checked })} />
            <span>
              <b className="block text-slate-900">Que se borre solo</b>
              <span className="text-slate-600">
                Avisa a Dirección {DIAS_AVISO_BORRADO} días antes. Un auto marcado «No borrar» en su ficha no se toca.
                {d.borrado.auto && d.borrado.aviso_at && ` Ya se avisó: se borra el ${fecha(new Date(Date.parse(d.borrado.aviso_at) + DIAS_AVISO_BORRADO * 86_400_000).toISOString())}.`}
              </span>
            </span>
          </label>
        )}
        {aviso && <p className="mt-3 text-sm font-medium text-exito-700">{aviso}</p>}
        {mal && <MensajeError texto={mal} />}
      </section>
    </>
  );
}

interface RespuestaAccesos {
  eventos: { id: string; kind: string; detail: string; device: string | null; created_at: string; name: string | null }[];
  sesiones: SesionAbierta[];
  exige: QuienDosPasos;
  gente: { id: string; name: string; role: string; dos: boolean }[];
  puede_exigir: boolean;
}

function Accesos() {
  const { preguntar, dialogo } = useConfirmar();
  const { datos: d, error, recargar } = useDatos(() => api<RespuestaAccesos>('/datos/accesos'), []);
  const [mal, setMal] = useState<string | null>(null);
  const [todos, setTodos] = useState(false);
  if (error) return <MensajeError texto={error} />;
  if (!d) return <Cargando />;
  const con = d.gente.filter((x) => x.dos).length;
  const hacer = (p: Promise<unknown>) => {
    setMal(null);
    return p.catch((e) => setMal((e as Error).message)).then(() => recargar());
  };
  async function cerrar(s: SesionAbierta) {
    if (await preguntar('Cerrar sesión', `${s.name} tendrá que volver a entrar en ${s.device ?? 'ese equipo'}.`, 'Cerrar sesión', true)) await hacer(api(`/datos/sesiones/${s.id}`, { method: 'DELETE' }));
  }
  return (
    <>
      {dialogo}
      {mal && <MensajeError texto={mal} />}
      <section className="tarjeta p-4">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900">
          <ShieldCheck className="size-4 text-marca-700" /> Verificación en dos pasos
        </h2>
        <p className="mt-1 mb-3 text-sm text-slate-600">
          Contraseña y un código del celular. La tienen {con} de {d.gente.length} personas. ¿A quién se le pide?
        </p>
        <div className="max-w-md">
          {d.puede_exigir ? <Opciones valor={d.exige} opciones={DOS_PASOS} elegir={(quien) => hacer(api('/datos/dos-pasos', { method: 'PUT', body: { quien } }))} /> : <b className="text-sm">{DOS_PASOS.find((x) => x.valor === d.exige)?.nombre}</b>}
        </div>
      </section>
      <section className="tarjeta p-4">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900">
          <MonitorSmartphone className="size-4 text-marca-700" /> Con la sesión abierta <span className="text-sm text-slate-400">{d.sesiones.length}</span>
        </h2>
        <p className="mt-1 text-sm text-slate-600">Si alguien pierde su celular o ya no trabaja aquí, ciérrala.</p>
        <ul className="mt-1 divide-y divide-slate-100">
          {d.sesiones.slice(0, todos ? undefined : 6).map((s) => (
            <li key={s.id} className="flex items-center gap-3 py-2.5 text-sm">
              <span className="min-w-0 flex-1">
                <b className="block text-slate-900">{s.name}</b>
                <span className="text-slate-500">
                  {s.device ?? 'Equipo sin identificar'} · {s.actual ? 'este equipo' : hace(s.last_seen_at)}
                </span>
              </span>
              {!s.actual && (
                <button className="btn-secundario px-3" onClick={() => cerrar(s)} aria-label={`Cerrar la sesión de ${s.name}`}>
                  Cerrar
                </button>
              )}
            </li>
          ))}
        </ul>
        {d.sesiones.length > 6 && (
          <button className="mt-2 text-sm font-semibold text-marca-700" onClick={() => setTodos(!todos)}>
            {todos ? 'Ver menos' : `Ver las ${d.sesiones.length}`}
          </button>
        )}
      </section>
      <section className="tarjeta p-4">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900">
          <History className="size-4 text-marca-700" /> Lo último
        </h2>
        <ul className="mt-1 divide-y divide-slate-100">
          {d.eventos.slice(0, 20).map((e) => (
            <li key={e.id} className="flex items-start gap-3 py-2.5 text-sm">
              <span className={`mt-1.5 size-2 shrink-0 rounded-full ${e.kind === 'fallo' || e.kind === 'equipo' ? 'bg-amber-500' : e.kind === 'borro' ? 'bg-red-500' : 'bg-slate-300'}`} />
              <span className="min-w-0 flex-1 text-slate-700">
                <b className="text-slate-900">{e.name ?? 'La app'}.</b> {e.detail}
                <span className="block text-xs text-slate-500">
                  {fecha(e.created_at)}
                  {e.device ? ` · ${e.device}` : ''}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function Respaldo() {
  const [va, setVa] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState(false);
  async function correr(f: () => Promise<void>) {
    setError(null);
    setListo(false);
    setVa('Preparando…');
    try {
      await f();
      setListo(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setVa(null);
    }
  }
  const todo = () =>
    correr(async () => {
      const { tablas } = await api<{ tablas: string[] }>('/datos/respaldo');
      const datos: Record<string, unknown[]> = {};
      for (const [i, t] of tablas.entries()) {
        setVa(`${Math.round((i / tablas.length) * 100)} %`);
        datos[t] = [];
        for (let desde: number | null = 0; desde !== null; ) {
          const r: { filas: unknown[]; sigue: number | null } = await api(`/datos/respaldo?tabla=${t}&desde=${desde}`);
          datos[t].push(...r.filas);
          desde = r.sigue;
        }
      }
      await guardarArchivo(`respaldo-${CLAVE}-${diaMx()}.json`, new Blob([JSON.stringify({ hecho: new Date().toISOString(), datos })], { type: 'application/json' }));
    });
  return (
    <section className="tarjeta p-4">
      <h2 className="flex items-center gap-2 font-semibold text-slate-900">
        <Database className="size-4 text-marca-700" /> Respaldo
      </h2>
      <p className="mt-1 mb-3 text-sm text-slate-600">
        El respaldo completo trae todo lo escrito en la app, sin fotos ni contraseñas. El de Excel trae el inventario y los traslados. Guárdalos en un lugar seguro: tienen datos de tus clientes.
      </p>
      <div className="flex flex-wrap gap-2">
        <button className="btn-primario" disabled={!!va} onClick={todo}>
          {va ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />} {va ?? 'Bajar respaldo completo'}
        </button>
        <button className="btn-secundario" disabled={!!va} onClick={() => correr(exportarExcel)}>
          Inventario en Excel
        </button>
      </div>
      {listo && <p className="mt-2 text-sm font-medium text-exito-700">Listo, ya se descargó.</p>}
      {error && <MensajeError texto={error} />}
    </section>
  );
}

function Clientes() {
  const { preguntar, dialogo } = useConfirmar();
  const [q, setQ] = useState('');
  const [lista, setLista] = useState<Registro[] | null>(null);
  const [marcados, setMarcados] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const clave = (r: Registro) => `${r.tipo} ${r.id}`;
  async function buscar(e?: FormEvent) {
    e?.preventDefault();
    setOcupado(true);
    setError(null);
    setAviso(null);
    try {
      setLista(await api<Registro[]>(`/datos/clientes?q=${encodeURIComponent(q)}`));
      setMarcados([]);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  async function borrar() {
    const elegidos = lista!.filter((r) => marcados.includes(clave(r)));
    if (!(await preguntar('Borrar estos datos', `Se borran el nombre, el teléfono y las notas de ${elegidos.length} ${elegidos.length === 1 ? 'registro' : 'registros'} (${[...new Set(elegidos.map((r) => r.nombre))].join(', ')}). No se puede deshacer.`, 'Borrar', true))) return;
    setOcupado(true);
    setError(null);
    try {
      await api('/datos/clientes/borrar', { body: { registros: elegidos.map(({ tipo, id }) => ({ tipo, id })) } });
      await buscar();
      setAviso('Se borraron. Quedó anotado que se hizo, sin el nombre del cliente.');
    } catch (err) {
      setError((err as Error).message);
      setOcupado(false);
    }
  }
  const bajar = () => guardarArchivo('datos-del-cliente.json', new Blob([JSON.stringify(lista!.filter((r) => marcados.includes(clave(r))).map(({ id: _id, conserva: _c, ...r }) => ({ ...r, tipo: TIPO[r.tipo] })), null, 2)], { type: 'application/json' })).catch((e) => setError((e as Error).message));
  return (
    <section className="tarjeta p-4">
      {dialogo}
      <h2 className="flex items-center gap-2 font-semibold text-slate-900">
        <ShieldCheck className="size-4 text-marca-700" /> Datos de un cliente
      </h2>
      <p className="mt-1 mb-3 text-sm text-slate-600">
        Si un cliente pide saber qué datos suyos tienes, o que los borres, búscalo aquí. El aviso de privacidad se llena en{' '}
        <Link to="/configuracion" className="font-semibold text-marca-700 underline">
          Configuración
        </Link>
        .
      </p>
      <form onSubmit={buscar} className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Campo etiqueta="Nombre o teléfono">
            <input className="entrada" required minLength={3} value={q} onChange={(e) => setQ(e.target.value)} />
          </Campo>
        </div>
        <button className="btn-secundario" disabled={ocupado}>
          {ocupado ? <LoaderCircle className="size-4 animate-spin" /> : <Search className="size-4" />} Buscar
        </button>
      </form>
      {error && <MensajeError texto={error} />}
      {aviso && <p className="mt-2 text-sm font-medium text-exito-700">{aviso}</p>}
      {lista && !lista.length && !aviso && <p className="mt-3 text-sm text-slate-600">No hay datos de nadie con ese nombre o teléfono.</p>}
      {!!lista?.length && (
        <>
          <p className="mt-3 text-sm text-slate-600">Marca solo lo que es de esa persona: puede haber otras con el mismo nombre.</p>
          <ul className="mt-2 divide-y divide-slate-100">
            {lista.map((r) => (
              <li key={clave(r)}>
                <label className="flex items-start gap-3 py-2.5">
                  <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-marca-700" checked={marcados.includes(clave(r))} onChange={(e) => setMarcados(e.target.checked ? [...marcados, clave(r)] : marcados.filter((x) => x !== clave(r)))} />
                  <span className="min-w-0 text-sm">
                    <b className="text-slate-900">{r.nombre}</b> {r.tel && <span className="text-slate-600">· {r.tel}</span>}
                    <span className="block text-slate-600">
                      {TIPO[r.tipo]}
                      {r.detalle ? `: ${r.detalle}` : ''} · {fecha(r.fecha)}
                    </span>
                    {r.conserva && <span className="block text-xs font-medium text-amber-800">No se borra. {r.conserva}</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn-secundario" disabled={!marcados.length || ocupado} onClick={bajar}>
              <Download className="size-4" /> Bajar lo marcado
            </button>
            <button className="btn-peligro" disabled={!marcados.length || ocupado || lista.some((r) => r.conserva && marcados.includes(clave(r)))} onClick={borrar}>
              <Trash2 className="size-4" /> Borrar lo marcado
            </button>
          </div>
        </>
      )}
    </section>
  );
}
