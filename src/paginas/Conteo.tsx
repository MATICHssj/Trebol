import { Check, ChevronRight, CircleAlert, CircleHelp, History, ListChecks, LoaderCircle, RotateCcw, ScanLine, Search, Undo2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { Carro, Conteo as TConteo } from '../../shared/tipos';
import { api, ErrorApi } from '../api';
import { buscarCodigo } from '../codigos';
import { LectorQR } from '../componentes/LectorQR';
import { Campo, Cargando, EnlacePersona, Encabezado, FotoCarro, InsigniaCondicion, MensajeError, Modal, Vacio } from '../componentes/ui';
import { useAgencias } from '../datos';
import { CLAVE } from '../grupo';
import { useSesion } from '../sesion';
import { fecha, hace, tituloCarro, useDatos } from '../util';

interface Avance {
  started_at: string;
  vistos: string[];
  /** Carros que se escanearon aquí aunque la app dice que están en otro lado */
  extras: { id: string; label: string; donde: string }[];
}

const clave = (agencia: string) => `${CLAVE}.conteo.${agencia}`;
function leerAvance(agencia: string): Avance | null {
  try {
    const a = JSON.parse(localStorage.getItem(clave(agencia)) ?? 'null');
    return a && Array.isArray(a.vistos) ? a : null;
  } catch {
    return null;
  }
}
function guardarAvance(agencia: string, a: Avance | null) {
  try {
    if (a) localStorage.setItem(clave(agencia), JSON.stringify(a));
    else localStorage.removeItem(clave(agencia));
  } catch {
    /* sin almacenamiento: el avance vive solo en la pantalla */
  }
}

const detalle = (c: Carro) => [c.version, c.color, c.plates, c.stock_number].filter(Boolean).join(' · ');

function FilaCarro({ c, accion }: { c: Carro; accion: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 px-3 py-2.5">
      <FotoCarro fotoId={c.cover_photo_id} color={c.color} className="h-11 w-14 shrink-0 rounded-lg" />
      <Link to={`/carros/${c.id}`} className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate font-semibold text-slate-900">{tituloCarro(c)}</span>
          <InsigniaCondicion condicion={c.condition} />
        </span>
        <span className="block truncate text-[13px] text-slate-500">{detalle(c) || 'Sin detalles'}</span>
      </Link>
      {accion}
    </li>
  );
}

/** Conteo de patio: pasar lista a los carros de una agencia escaneando sus etiquetas o marcándolos a mano. */
export function Conteo() {
  const { id = 'mia' } = useParams();
  const { yo, puede } = useSesion();
  const navegar = useNavigate();
  const agencias = useAgencias().filter((a) => a.active && (a.kind === 'agencia' || a.kind === 'bodega'));
  const agenciaId = id === 'mia' ? (yo?.agency_id ?? '') : id;
  const agencia = agencias.find((a) => a.id === agenciaId);

  const esperados = useDatos(
    () => (agenciaId ? api<Carro[]>(`/carros?agencia=${agenciaId}&estado=todos&limite=1000`) : Promise.resolve([])),
    [agenciaId],
  );
  const anteriores = useDatos(() => (agenciaId ? api<TConteo[]>(`/conteos?agencia=${agenciaId}`) : Promise.resolve([])), [agenciaId]);

  const [avance, setAvance] = useState<Avance | null>(() => (agenciaId ? leerAvance(agenciaId) : null));
  useEffect(() => setAvance(agenciaId ? leerAvance(agenciaId) : null), [agenciaId]);
  const cambiar = (f: (a: Avance) => Avance) =>
    setAvance((x) => {
      const n = f(x ?? { started_at: new Date().toISOString(), vistos: [], extras: [] });
      guardarAvance(agenciaId, n);
      return n;
    });

  const [escaneando, setEscaneando] = useState(false);
  const [ultimo, setUltimo] = useState<{ texto: string; tipo: 'ok' | 'mas' | 'error' } | null>(null);
  const [busca, setBusca] = useState('');
  const [terminando, setTerminando] = useState(false);

  const lista = useMemo(() => esperados.datos ?? [], [esperados.datos]);
  const vistos = new Set(avance?.vistos ?? []);
  const encontrados = lista.filter((c) => vistos.has(c.id));
  const faltan = lista.filter((c) => !vistos.has(c.id));
  const extras = avance?.extras ?? [];
  const filtro = busca.trim().toLowerCase();
  const coincide = (c: Carro) => !filtro || `${c.brand} ${c.model} ${c.version ?? ''} ${c.color ?? ''} ${c.plates ?? ''} ${c.stock_number ?? ''} ${c.vin ?? ''}`.toLowerCase().includes(filtro);

  function marcar(cid: string, si = true) {
    cambiar((a) => ({ ...a, vistos: si ? [...new Set([...a.vistos, cid])] : a.vistos.filter((x) => x !== cid) }));
  }

  async function alLeer(cid: string) {
    const c = lista.find((x) => x.id === cid);
    if (c) {
      if (vistos.has(cid)) setUltimo({ texto: `${tituloCarro(c)} ya estaba marcado.`, tipo: 'ok' });
      else setUltimo({ texto: `✓ ${tituloCarro(c)}${c.color ? ` ${c.color.toLowerCase()}` : ''}`, tipo: 'ok' });
      marcar(cid);
      return;
    }
    if (extras.some((x) => x.id === cid)) return;
    try {
      const otro = await api<Carro>(`/carros/${cid}`);
      const donde = otro.transito ? `iba en camino a ${otro.transito.to_agency_name}` : `la app dice que está en ${otro.agency_name ?? 'otro lugar'}`;
      cambiar((a) => ({ ...a, vistos: [...new Set([...a.vistos, cid])], extras: [...a.extras, { id: cid, label: tituloCarro(otro), donde }] }));
      setUltimo({ texto: `${tituloCarro(otro)} está de más aquí: ${donde}.`, tipo: 'mas' });
    } catch (e) {
      setUltimo({ texto: e instanceof ErrorApi && e.status === 404 ? 'Ese carro ya no está en el inventario.' : (e as Error).message, tipo: 'error' });
    }
  }

  async function alVin(vin: string) {
    try {
      const r = await buscarCodigo(vin);
      if (r.carro) await alLeer(r.carro.id);
      else setUltimo({ texto: 'Ese auto no está en el inventario.', tipo: 'error' });
    } catch (e) {
      setUltimo({ texto: (e as Error).message, tipo: 'error' });
    }
  }

  if (!puede('carros.mover')) {
    return (
      <>
        <Encabezado titulo="Conteo de patio" atras />
        <MensajeError texto="Necesitas permiso para mover carros para hacer conteos de patio." />
      </>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-24">
      <Encabezado
        titulo={agencia ? `Conteo de patio · ${agencia.name}` : 'Conteo de patio'}
        subtitulo="Recorre el patio y escanea la etiqueta de cada carro (o márcalo en la lista). Al terminar, la app te dice cuáles faltan y cuáles sobran."
        atras
      />

      <select
        className="entrada"
        value={agenciaId}
        onChange={(e) => navegar(`/conteo/${e.target.value}`, { replace: true })}
        aria-label="Agencia donde pasas lista"
      >
        {!agenciaId && <option value="">Elige la agencia donde vas a pasar lista</option>}
        {agencias.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
            {yo?.agencias.includes(a.id) ? ' (mía)' : ''}
          </option>
        ))}
      </select>

      {!agenciaId ? null : esperados.cargando && !esperados.datos ? (
        <Cargando />
      ) : esperados.error ? (
        <MensajeError texto={esperados.error} reintentar={() => esperados.recargar()} />
      ) : (
        <>
          {/* Avance */}
          <section className="sticky top-14 z-20 rounded-2xl bg-marca-900 p-4 text-white shadow-lg md:top-2">
            <div className="flex items-end justify-between gap-3">
              <div>
                <div className="text-3xl font-extrabold tabular-nums">
                  {encontrados.length} <span className="text-lg font-semibold text-white/60">de {lista.length}</span>
                </div>
                <div className="text-sm text-white/75">
                  encontrados{extras.length ? ` · ${extras.length} de más` : ''}
                  {avance ? ` · empezaste ${hace(avance.started_at)}` : ''}
                </div>
              </div>
              <button className={`btn h-11 px-4 ${escaneando ? 'bg-white text-marca-900' : 'bg-exito-500 text-white hover:bg-exito-600'}`} onClick={() => setEscaneando(!escaneando)}>
                {escaneando ? <X className="size-4" /> : <ScanLine className="size-4" />} {escaneando ? 'Cerrar cámara' : 'Escanear'}
              </button>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-exito-400 transition-all" style={{ width: `${lista.length ? (encontrados.length / lista.length) * 100 : 0}%` }} />
            </div>
            {ultimo && (
              <p
                className={`mt-3 rounded-lg px-3 py-2 text-sm font-medium ${
                  ultimo.tipo === 'ok' ? 'bg-exito-500/25 text-exito-100' : ultimo.tipo === 'mas' ? 'bg-amber-400/25 text-amber-100' : 'bg-red-500/25 text-red-100'
                }`}
                role="status"
              >
                {ultimo.texto}
              </p>
            )}
          </section>

          {escaneando && <LectorQR alLeer={alLeer} alVin={alVin} continuo className="aspect-[4/3]" />}

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <input className="entrada h-11 pl-9" type="search" placeholder="¿No tiene etiqueta? Búscalo: placas, modelo, color…" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>

          {lista.length === 0 && !extras.length ? (
            <Vacio icono={<ListChecks className="size-7" />} titulo={`La app dice que no hay carros en ${agencia?.name ?? 'esta agencia'}`} texto="Si encuentras alguno, escanéalo: quedará como «de más»." />
          ) : (
            <>
              <section>
                <h2 className="mb-1.5 flex items-center gap-2 px-1 text-sm font-bold text-slate-800">
                  <CircleHelp className="size-4 text-amber-600" /> Faltan por encontrar
                  <span className="rounded-full bg-amber-100 px-2 text-xs font-bold text-amber-800 tabular-nums">{faltan.length}</span>
                </h2>
                {faltan.length === 0 ? (
                  <p className="rounded-2xl bg-exito-50 p-3 text-sm font-medium text-exito-800 ring-1 ring-exito-200">¡Están todos! Ya puedes terminar el conteo.</p>
                ) : (
                  <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
                    {faltan.filter(coincide).map((c) => (
                      <FilaCarro
                        key={c.id}
                        c={c}
                        accion={
                          <button className="btn-secundario shrink-0 px-3 py-1.5 text-sm" onClick={() => alLeer(c.id)}>
                            <Check className="size-4" /> Aquí está
                          </button>
                        }
                      />
                    ))}
                  </ul>
                )}
              </section>

              {extras.length > 0 && (
                <section>
                  <h2 className="mb-1.5 flex items-center gap-2 px-1 text-sm font-bold text-slate-800">
                    <CircleAlert className="size-4 text-orange-600" /> Están aquí pero la app dice otra cosa
                    <span className="rounded-full bg-orange-100 px-2 text-xs font-bold text-orange-800 tabular-nums">{extras.length}</span>
                  </h2>
                  <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
                    {extras.map((x) => (
                      <li key={x.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                        <Link to={`/carros/${x.id}`} className="min-w-0 flex-1">
                          <b className="block truncate text-slate-900">{x.label}</b>
                          <span className="block truncate text-orange-700">{x.donde.charAt(0).toUpperCase() + x.donde.slice(1)}</span>
                        </Link>
                        <button
                          className="grid size-9 place-items-center rounded-full text-slate-400 hover:bg-slate-100"
                          aria-label={`Quitar ${x.label} de los de más`}
                          onClick={() => cambiar((a) => ({ ...a, vistos: a.vistos.filter((v) => v !== x.id), extras: a.extras.filter((e) => e.id !== x.id) }))}
                        >
                          <X className="size-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {encontrados.length > 0 && (
                <details className="group">
                  <summary className="mb-1.5 flex cursor-pointer list-none items-center gap-2 px-1 text-sm font-bold text-slate-800">
                    <Check className="size-4 text-exito-600" /> Encontrados
                    <span className="rounded-full bg-exito-100 px-2 text-xs font-bold text-exito-800 tabular-nums">{encontrados.length}</span>
                    <ChevronRight className="size-4 text-slate-400 transition group-open:rotate-90" />
                  </summary>
                  <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
                    {encontrados.filter(coincide).map((c) => (
                      <FilaCarro
                        key={c.id}
                        c={c}
                        accion={
                          <button className="grid size-9 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100" onClick={() => marcar(c.id, false)} aria-label={`Desmarcar ${tituloCarro(c)}`}>
                            <Undo2 className="size-4" />
                          </button>
                        }
                      />
                    ))}
                  </ul>
                </details>
              )}
            </>
          )}

          <div className="flex gap-2">
            {avance && (
              <button
                className="btn-secundario"
                onClick={() => {
                  guardarAvance(agenciaId, null);
                  setAvance(null);
                  setUltimo(null);
                }}
              >
                <RotateCcw className="size-4" /> Empezar de nuevo
              </button>
            )}
            <button className="btn-primario flex-1" onClick={() => setTerminando(true)} disabled={!avance?.vistos.length && lista.length > 0}>
              <ListChecks className="size-4" /> Terminar conteo
            </button>
          </div>

          {(anteriores.datos?.length ?? 0) > 0 && (
            <section>
              <h2 className="mb-1.5 flex items-center gap-2 px-1 text-sm font-bold text-slate-800">
                <History className="size-4 text-slate-500" /> Conteos anteriores en {agencia?.name}
              </h2>
              <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
                {anteriores.datos!.slice(0, 6).map((k) => (
                  <li key={k.id}>
                    <Link to={`/conteo/ver/${k.id}`} className="flex items-center gap-3 px-3.5 py-2.5 text-sm hover:bg-slate-50">
                      <span className="min-w-0 flex-1">
                        <b className="text-slate-900">
                          {k.found} de {k.expected}
                        </b>
                        {k.missing > 0 && <span className="text-amber-700"> · faltaron {k.missing}</span>}
                        {k.extra > 0 && <span className="text-orange-700"> · {k.extra} de más</span>}
                        <span className="block text-xs text-slate-500">
                          {k.user_name ?? 'Alguien'} · {fecha(k.created_at)}
                        </span>
                      </span>
                      <ChevronRight className="size-4 text-slate-400" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <ModalTerminar
            abierto={terminando}
            cerrar={() => setTerminando(false)}
            agenciaId={agenciaId}
            agenciaNombre={agencia?.name ?? ''}
            avance={avance}
            faltan={faltan}
            encontrados={encontrados.length}
            esperados={lista.length}
            hecho={(cid) => {
              guardarAvance(agenciaId, null);
              setAvance(null);
              navegar(`/conteo/ver/${cid}`, { replace: true });
            }}
          />
        </>
      )}
    </div>
  );
}

function ModalTerminar({
  abierto,
  cerrar,
  agenciaId,
  agenciaNombre,
  avance,
  faltan,
  encontrados,
  esperados,
  hecho,
}: {
  abierto: boolean;
  cerrar: () => void;
  agenciaId: string;
  agenciaNombre: string;
  avance: Avance | null;
  faltan: Carro[];
  encontrados: number;
  esperados: number;
  hecho: (id: string) => void;
}) {
  const [avisar, setAvisar] = useState(true);
  const [notas, setNotas] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const extras = avance?.extras.length ?? 0;
  async function guardar() {
    setGuardando(true);
    setError(null);
    try {
      const r = await api<{ id: string }>('/conteos', {
        body: { agency_id: agenciaId, started_at: avance?.started_at, encontrados: avance?.vistos ?? [], notas, avisar },
      });
      hecho(r.id);
    } catch (e) {
      setError((e as Error).message);
      setGuardando(false);
    }
  }
  return (
    <Modal titulo={`Terminar conteo en ${agenciaNombre}`} abierto={abierto} cerrar={cerrar}>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-exito-50 p-2.5">
          <div className="text-2xl font-extrabold text-exito-800 tabular-nums">{encontrados}</div>
          <div className="text-xs text-exito-800">de {esperados} encontrados</div>
        </div>
        <div className="rounded-xl bg-amber-50 p-2.5">
          <div className="text-2xl font-extrabold text-amber-800 tabular-nums">{faltan.length}</div>
          <div className="text-xs text-amber-800">no se encontraron</div>
        </div>
        <div className="rounded-xl bg-orange-50 p-2.5">
          <div className="text-2xl font-extrabold text-orange-800 tabular-nums">{extras}</div>
          <div className="text-xs text-orange-800">de más</div>
        </div>
      </div>
      {faltan.length > 0 && (
        <p className="mt-3 text-sm text-slate-700">
          <b>No se encontraron:</b> {faltan.map((c) => `${tituloCarro(c)}${c.color ? ` ${c.color.toLowerCase()}` : ''}`).join(', ')}.
        </p>
      )}
      {(faltan.length > 0 || extras > 0) && (
        <label className="mt-3 flex items-start gap-3 rounded-xl p-2.5 ring-1 ring-slate-200">
          <input type="checkbox" className="mt-0.5 size-5 accent-marca-700" checked={avisar} onChange={(e) => setAvisar(e.target.checked)} />
          <span className="text-sm">
            <b className="block text-slate-900">Dejar aviso de ubicación</b>
            <span className="text-slate-600">Los que no aparecieron y los que sobran quedan marcados «Ubicación en duda» hasta que un encargado los revise.</span>
          </span>
        </label>
      )}
      <div className="mt-3">
        <Campo etiqueta="Notas (opcional)">
          <textarea className="entrada min-h-20" value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Ej. El patio de atrás estaba cerrado" maxLength={500} />
        </Campo>
      </div>
      {error && (
        <div className="mt-3">
          <MensajeError texto={error} />
        </div>
      )}
      <div className="mt-4 flex gap-2">
        <button className="btn-secundario flex-1" onClick={cerrar}>
          Seguir contando
        </button>
        <button className="btn-primario flex-1" onClick={guardar} disabled={guardando}>
          {guardando && <LoaderCircle className="size-4 animate-spin" />} Guardar conteo
        </button>
      </div>
    </Modal>
  );
}

interface DetalleConteo extends TConteo {
  carros: {
    car_id: string;
    result: 'encontrado' | 'faltante' | 'de_mas';
    brand: string;
    model: string;
    year: number | null;
    version: string | null;
    color: string | null;
    plates: string | null;
    stock_number: string | null;
    condition: 'nuevo' | 'seminuevo';
    cover_photo_id: string | null;
    agency_name: string | null;
    en_transito: number;
    quitado: number;
  }[];
}

/** Resultado de un conteo ya guardado. */
export function ResultadoConteo() {
  const { id = '' } = useParams();
  const { datos: k, error, cargando, recargar } = useDatos(() => api<DetalleConteo>(`/conteos/${id}`), [id]);
  if (cargando && !k) return <Cargando />;
  if (error && !k) return <MensajeError texto={error} reintentar={() => recargar()} />;
  if (!k) return null;
  const grupos = [
    { r: 'faltante' as const, titulo: 'No se encontraron', color: 'text-amber-800', icono: <CircleHelp className="size-4 text-amber-600" /> },
    { r: 'de_mas' as const, titulo: 'Estaban aquí pero la app decía otra cosa', color: 'text-orange-800', icono: <CircleAlert className="size-4 text-orange-600" /> },
    { r: 'encontrado' as const, titulo: 'Encontrados', color: 'text-exito-800', icono: <Check className="size-4 text-exito-600" /> },
  ];
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Encabezado
        titulo={`Conteo en ${k.agency_name}`}
        subtitulo={
          <>
            Lo hizo <EnlacePersona id={k.user_id} nombre={k.user_name} className="font-semibold text-slate-700" /> el {fecha(k.created_at)}
          </>
        }
        atras
      />
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl bg-exito-50 p-3 ring-1 ring-exito-200">
          <div className="text-3xl font-extrabold text-exito-800 tabular-nums">{k.found}</div>
          <div className="text-xs text-exito-800">de {k.expected} encontrados</div>
        </div>
        <div className="rounded-2xl bg-amber-50 p-3 ring-1 ring-amber-200">
          <div className="text-3xl font-extrabold text-amber-800 tabular-nums">{k.missing}</div>
          <div className="text-xs text-amber-800">no se encontraron</div>
        </div>
        <div className="rounded-2xl bg-orange-50 p-3 ring-1 ring-orange-200">
          <div className="text-3xl font-extrabold text-orange-800 tabular-nums">{k.extra}</div>
          <div className="text-xs text-orange-800">de más</div>
        </div>
      </div>
      {k.notes && <p className="rounded-xl bg-slate-100 p-3 text-sm text-slate-700">“{k.notes}”</p>}
      {k.missing === 0 && k.extra === 0 && (
        <p className="rounded-2xl bg-exito-50 p-3 text-sm font-medium text-exito-800 ring-1 ring-exito-200">Todo cuadró: cada carro estaba donde dice la app.</p>
      )}
      {grupos.map((g) => {
        const cs = k.carros.filter((c) => c.result === g.r);
        if (!cs.length) return null;
        return (
          <section key={g.r}>
            <h2 className={`mb-1.5 flex items-center gap-2 px-1 text-sm font-bold ${g.color}`}>
              {g.icono} {g.titulo} <span className="rounded-full bg-slate-200 px-2 text-xs font-bold text-slate-600 tabular-nums">{cs.length}</span>
            </h2>
            <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
              {cs.map((c) => (
                <li key={c.car_id}>
                  <Link to={`/carros/${c.car_id}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-slate-50">
                    <FotoCarro fotoId={c.cover_photo_id} color={c.color} className="h-11 w-14 shrink-0 rounded-lg" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate font-semibold text-slate-900">{tituloCarro(c)}</span>
                        <InsigniaCondicion condicion={c.condition} />
                      </span>
                      <span className="block truncate text-[13px] text-slate-500">
                        {[c.version, c.color, c.plates, c.stock_number].filter(Boolean).join(' · ')}
                        {c.quitado ? ' · ya no está en el inventario' : g.r !== 'encontrado' ? ` · ahora: ${c.en_transito ? 'en camino' : (c.agency_name ?? '—')}` : ''}
                      </span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-slate-400" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <div className="flex flex-wrap gap-2">
        <Link to={`/conteo/${k.agency_id}`} className="btn-primario">
          <ListChecks className="size-4" /> Nuevo conteo en {k.agency_name}
        </Link>
        <Link to={`/actividad?tipo=conteos&agencia=${k.agency_id}`} className="btn-secundario">
          <History className="size-4" /> Conteos en el registro
        </Link>
      </div>
    </div>
  );
}
