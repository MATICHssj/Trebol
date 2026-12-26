import { ArrowRightLeft, Check, ChevronLeft, ChevronRight, MoonStar, Plus, Scale, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { GUARDIAS, horasGuardia, nombreGuardia } from '../../shared/operacion';
import { administraPersonal, alcanceTotal } from '../../shared/roles';
import type { Guardia } from '../../shared/tipos';
import { api } from '../api';
import { Contacto, diaCercano, diaCorto, diaLargo, diaMx, hora12, hora24, lunesDe, PieFormulario, sumarDias, useEnviar } from '../apoyo';
import { Campo, Cargando, Encabezado, EnlacePersona, MensajeError, Modal, useConfirmar } from '../componentes/ui';
import { esDeAgencia, useAgencias, useDirectorio, type Persona } from '../datos';
import { useSesion, type Yo } from '../sesion';
import { useDatos } from '../util';

const COLOR: Record<string, string> = { cierre: 'bg-marca-100 text-marca-900', finde: 'bg-oro-100 text-slate-900', apertura: 'bg-sky-100 text-sky-900' };
const LETRA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const horas = (n: number) => `${n % 1 ? n.toFixed(1) : n} h`;
/** Quién organiza las guardias de una agencia (igual que el servidor). */
const organiza = (yo: Yo | null, agencia: string) => !!yo && administraPersonal(yo) && (alcanceTotal(yo) || yo.agencias.includes(agencia));
const enTurno = (g: Guardia) => g.day === diaMx() && hora24() >= g.starts && hora24() < g.ends;

/** Quién se queda más tiempo en cada agencia, cuándo, y cambios entre compañeros. */
export function Guardias() {
  const { yo } = useSesion();
  const [p, setP] = useSearchParams();
  const agencias = useAgencias().filter((a) => a.kind === 'agencia' || a.kind === 'bodega');
  const agencia = p.get('agencia') ?? yo?.agency_id ?? agencias[0]?.id ?? '';
  const hoy = diaMx();
  const lunes = lunesDe(p.get('dia') ?? hoy);
  const dias = Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i));
  const personal = useDirectorio();
  const gente = personal.filter((x) => esDeAgencia(x, agencia));
  const [nueva, setNueva] = useState<string | null>(null);
  const [cambio, setCambio] = useState<Guardia | null>(null);
  const { enviando, error: errorEnviar, enviar } = useEnviar();
  const { preguntar, dialogo } = useConfirmar();
  const jefe = organiza(yo, agencia);
  // Las últimas 4 semanas y lo que viene: para la cuenta de horas y el reparto parejo
  const desde = sumarDias(lunesDe(hoy), -28);
  const { datos, error, recargar } = useDatos(() => (agencia ? api<Guardia[]>(`/guardias?agencia=${agencia}&desde=${lunes < desde ? lunes : desde}&hasta=${sumarDias(lunes > hoy ? lunes : hoy, 35)}`) : Promise.resolve([])), [agencia, lunes], 60_000);
  const mias = useDatos(() => api<Guardia[]>(`/guardias?de=mias&desde=${hoy}&hasta=${sumarDias(hoy, 35)}`), [], 60_000);
  const semana = (datos ?? []).filter((g) => g.day >= dias[0] && g.day <= dias[6]);
  const peticiones = (mias.datos ?? []).filter((g) => g.swap_to === yo?.id);
  const proximas = (mias.datos ?? []).filter((g) => g.user_id === yo?.id).slice(0, 6);
  const nombreAg = agencias.find((a) => a.id === agencia)?.name ?? '';
  const poner = (x: Record<string, string>) => {
    const n = new URLSearchParams(p);
    for (const [k, v] of Object.entries(x)) n.set(k, v);
    setP(n, { replace: true });
  };
  const fin = () => {
    setNueva(null);
    setCambio(null);
    recargar(true);
    mias.recargar(true);
  };
  const responder = async (g: Guardia, acepta: boolean) => {
    if (await enviar(() => api(`/guardias/${g.id}/respuesta`, { body: { acepta } }))) fin();
  };

  const guardia = (g: Guardia) => {
    const mia = g.user_id === yo?.id;
    const pasada = g.day < hoy;
    return (
      <li key={g.id} className={`rounded-xl p-2.5 ${COLOR[g.kind] ?? 'bg-slate-100'} ${mia ? 'ring-2 ring-marca-700' : ''} ${pasada ? 'opacity-60' : ''}`}>
        <div className="flex items-start gap-2 lg:flex-col lg:gap-1">
          <span className="min-w-0 flex-1 lg:w-full">
            <EnlacePersona id={g.user_id} nombre={mia ? `${g.user_name} (tú)` : g.user_name} className="block truncate text-sm font-bold" />
            <span className="block text-xs">
              {nombreGuardia(g.kind)}, {hora12(g.starts)} a {hora12(g.ends)}
            </span>
            {g.note && <span className="block text-xs opacity-80">{g.note}</span>}
            {g.swap_to && <span className="mt-0.5 block text-xs font-semibold text-amber-900">Le pidió el cambio a {g.swap_to_name}</span>}
          </span>
          {!pasada && (mia || jefe) && (
            <span className="flex shrink-0 gap-0.5 lg:-mb-1 lg:-ml-2">
              <button className="grid size-8 place-items-center rounded-lg hover:bg-white/60" onClick={() => setCambio(g)} aria-label={`Cambiar la guardia de ${g.user_name}`}>
                <ArrowRightLeft className="size-4" />
              </button>
              {jefe && (
                <button
                  className="grid size-8 place-items-center rounded-lg hover:bg-white/60 hover:text-red-700"
                  aria-label={`Quitar la guardia de ${g.user_name}`}
                  onClick={async () => {
                    if (!(await preguntar('Quitar la guardia', `${g.user_name} ya no se queda el ${diaLargo(g.day)}. Se le avisa.`, 'Quitar', true))) return;
                    if (await enviar(() => api(`/guardias/${g.id}`, { method: 'DELETE' }))) fin();
                  }}
                >
                  <Trash2 className="size-4" />
                </button>
              )}
            </span>
          )}
        </div>
      </li>
    );
  };

  // Horas de cada quien en las últimas 4 semanas (hasta hoy) y lo que ya tiene puesto
  const cuenta = gente
    .map((x) => {
      const g = (datos ?? []).filter((y) => y.user_id === x.id && y.day >= desde);
      return { p: x, hechas: g.filter((y) => y.day <= hoy).reduce((s, y) => s + horasGuardia(y), 0), faltan: g.filter((y) => y.day > hoy).reduce((s, y) => s + horasGuardia(y), 0) };
    })
    .filter((x) => x.hechas || x.faltan)
    .sort((a, b) => b.hechas - a.hechas || b.faltan - a.faltan);
  const mayor = Math.max(1, ...cuenta.map((x) => x.hechas));

  return (
    <div className="space-y-5">
      {dialogo}
      <Encabezado
        titulo="Guardias"
        subtitulo="Quién abre, quién cierra y quién se queda el fin de semana en cada agencia."
        acciones={
          jefe && (
            <button className="btn-primario" onClick={() => setNueva(dias[0] < hoy ? hoy : dias[0])}>
              <Plus className="size-4" /> Poner guardias
            </button>
          )
        }
      />
      {(error || errorEnviar) && <MensajeError texto={(errorEnviar ?? error)!} />}

      {peticiones.map((g) => (
        <section key={g.id} className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-slate-900">
            <b>{g.user_name}</b> te pide que cubras su guardia: <b>{diaCercano(g.day)}</b>, {nombreGuardia(g.kind).toLowerCase()} en {g.agency_name}, de {hora12(g.starts)} a {hora12(g.ends)}
          </p>
          <div className="mt-3 flex gap-2">
            <button className="btn-secundario" disabled={enviando} onClick={() => responder(g, false)}>
              <X className="size-4" /> No puedo
            </button>
            <button className="btn-primario" disabled={enviando} onClick={() => responder(g, true)}>
              <Check className="size-4" /> Sí, yo la cubro
            </button>
          </div>
        </section>
      ))}

      <DeGuardiaHoy agencia={agencia} nombre={nombreAg} />

      {proximas.length > 0 && (
        <section className="tarjeta p-4">
          <h2 className="mb-2 font-semibold text-slate-900">Te toca</h2>
          <ul className="space-y-1.5">
            {proximas.map((g) => (
              <li key={g.id} className="flex items-center gap-2 text-sm">
                <MoonStar className="size-4 shrink-0 text-marca-700" />
                <span className="min-w-0 flex-1">
                  <b>{diaCercano(g.day)}</b>, {hora12(g.starts)} a {hora12(g.ends)} <span className="text-slate-500">· {g.agency_name}</span>
                  {g.swap_to && <span className="block text-xs font-semibold text-amber-800">Esperando a que {g.swap_to_name} acepte</span>}
                </span>
                {g.swap_to ? (
                  <button className="btn-secundario px-2.5 py-1.5 text-xs" onClick={() => responder(g, false)}>
                    Ya no pedirlo
                  </button>
                ) : (
                  <button className="btn-secundario px-2.5 py-1.5 text-xs" onClick={() => setCambio(g)}>
                    No puedo ir
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <select className="entrada w-auto" value={agencia} onChange={(e) => poner({ agencia: e.target.value })} aria-label="Agencia">
            {agencias.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <span className="ml-auto flex items-center gap-1">
            <button className="btn-secundario px-2.5" aria-label="Semana anterior" onClick={() => poner({ dia: sumarDias(lunes, -7) })}>
              <ChevronLeft className="size-4" />
            </button>
            <span className="min-w-32 text-center text-sm font-semibold text-slate-800">
              {lunes === lunesDe(hoy) ? 'Esta semana' : `${diaCorto(dias[0])} – ${diaCorto(dias[6])}`}
            </span>
            <button className="btn-secundario px-2.5" aria-label="Semana siguiente" onClick={() => poner({ dia: sumarDias(lunes, 7) })}>
              <ChevronRight className="size-4" />
            </button>
          </span>
        </div>
        {!datos ? (
          <Cargando />
        ) : (
          <div className="grid gap-2 lg:grid-cols-7">
            {dias.map((d, i) => {
              const del = semana.filter((g) => g.day === d);
              return (
                <div key={d} className={`tarjeta flex gap-3 p-2.5 lg:block ${d === hoy ? 'ring-2 ring-marca-600' : ''}`}>
                  <div className="w-12 shrink-0 lg:mb-2 lg:w-auto">
                    <div className={`text-xs font-bold ${d === hoy ? 'text-marca-700' : 'text-slate-500'}`}>{d === hoy ? 'Hoy' : LETRA[i]}</div>
                    <div className="text-lg leading-tight font-extrabold text-slate-900">{Number(d.slice(8))}</div>
                  </div>
                  <ul className="min-w-0 flex-1 space-y-1.5">
                    {del.map(guardia)}
                    {!del.length && <li className="py-2 text-xs text-slate-400">Nadie</li>}
                    {jefe && d >= hoy && (
                      <li>
                        <button className="w-full rounded-lg py-1.5 text-xs font-semibold text-marca-700 hover:bg-marca-50" onClick={() => setNueva(d)} aria-label={`Poner guardia el ${diaLargo(d)}`}>
                          + Poner
                        </button>
                      </li>
                    )}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {cuenta.length > 0 && (
        <section className="tarjeta p-4">
          <h2 className="flex items-center gap-2 font-semibold text-slate-900">
            <Scale className="size-4 text-slate-500" /> Horas de guardia en las últimas 4 semanas
          </h2>
          <p className="mb-3 text-sm text-slate-500">Para repartir parejo: arriba están quienes más se han quedado en {nombreAg}.</p>
          <ul className="space-y-2.5">
            {cuenta.map((x) => (
              <li key={x.p.id}>
                <div className="flex justify-between gap-3 text-sm">
                  <span className="truncate font-medium text-slate-900">{x.p.name}</span>
                  {x.faltan > 0 && <span className="shrink-0 text-xs text-slate-500">y {horas(x.faltan)} por venir</span>}
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <span className="block h-3 rounded-r bg-marca-600" style={{ width: `calc((100% - 3.5rem) * ${x.hechas / mayor})`, minWidth: x.hechas ? 3 : 0 }} />
                  <b className="text-sm text-slate-900 tabular-nums">{horas(x.hechas)}</b>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ModalPoner dia={nueva} agencia={agencia} nombre={nombreAg} gente={gente} guardias={datos ?? []} cerrar={() => setNueva(null)} hecho={fin} />
      <ModalCambio guardia={cambio} gente={personal} ocupados={(datos ?? []).filter((g) => g.day === cambio?.day).map((g) => g.user_id)} directo={!!cambio && organiza(yo, cambio.agency_id)} cerrar={() => setCambio(null)} hecho={fin} />
    </div>
  );
}

/** Tarjeta «¿Quién está de guardia hoy?» con sus teléfonos. También sale en el panel de la agencia. */
export function DeGuardiaHoy({ agencia, nombre, enlace }: { agencia: string; nombre: string; enlace?: boolean }) {
  const hoy = diaMx();
  const { datos } = useDatos(() => (agencia ? api<Guardia[]>(`/guardias?agencia=${agencia}&desde=${hoy}&hasta=${hoy}`) : Promise.resolve([])), [agencia, hoy], 60_000);
  if (!datos) return null;
  return (
    <section className="rounded-2xl bg-marca-900 p-4 text-white">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-white/80">
        <MoonStar className="size-4 shrink-0 text-oro-300" />
        <span className="flex-1">
          Hoy se {datos.length === 1 ? 'queda' : 'quedan'} en {nombre}
        </span>
        {enlace && (
          <Link to={`/guardias?agencia=${agencia}`} className="text-oro-300 underline-offset-2 hover:underline">
            Ver la semana
          </Link>
        )}
      </h2>
      {datos.length === 0 ? (
        <p className="mt-1 text-white/70">Nadie tiene guardia hoy.</p>
      ) : (
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
          {datos.map((g) => (
            <li key={g.id} className="flex items-center gap-3 rounded-xl bg-white/10 p-3">
              <span className="min-w-0 flex-1">
                <EnlacePersona id={g.user_id} nombre={g.user_name} className="block truncate font-bold text-white" />
                <span className="block text-sm text-white/80">
                  {nombreGuardia(g.kind)}, {hora12(g.starts)} a {hora12(g.ends)}
                </span>
                {enTurno(g) && <span className="mt-1 inline-block rounded-full bg-exito-500 px-2 py-0.5 text-[11px] font-bold">De guardia ahora</span>}
              </span>
              <span className="shrink-0 text-slate-900 [&_.inline-flex]:flex-col">
                <Contacto tel={g.user_phone} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ModalPoner({ dia, agencia, nombre, gente, guardias, cerrar, hecho }: { dia: string | null; agencia: string; nombre: string; gente: Persona[]; guardias: Guardia[]; cerrar: () => void; hecho: () => void }) {
  const { enviando, error, setError, enviar } = useEnviar();
  const hoy = diaMx();
  const [f, setF] = useState({ kind: 'cierre', starts: '18:00', ends: '21:00', note: '' });
  const [turnos, setTurnos] = useState<Record<string, string>>({});
  // De un día a dos semanas: «hasta» marca cuántos se llenan de una vez
  const [hasta, setHasta] = useState('');
  useEffect(() => {
    if (!dia) return;
    setError(null);
    setHasta(dia);
    setTurnos({});
    const finde = [0, 6].includes(new Date(`${dia}T12:00:00Z`).getUTCDay());
    elegir(finde ? 'finde' : 'cierre');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dia]);
  const elegir = (kind: string) => {
    const g = GUARDIAS.find((x) => x.clave === kind)!;
    setF((x) => ({ ...x, kind, starts: g.inicia, ends: g.termina }));
  };
  const dias = useMemo(() => {
    if (!dia) return [];
    const l: string[] = [];
    for (let d = dia; d <= (hasta || dia) && l.length < 14; d = sumarDias(d, 1)) l.push(d);
    return l;
  }, [dia, hasta]);
  const ocupado = (u: string, d: string) => guardias.some((g) => g.user_id === u && g.day === d);

  /** A cada día le toca quien menos horas lleva (contando lo que se va repartiendo) y no se quedó el día anterior. */
  function repartir() {
    const llevan = new Map(gente.map((p) => [p.id, guardias.filter((g) => g.user_id === p.id).reduce((s, g) => s + horasGuardia(g), 0)]));
    // Entra el personal de piso y quien ya hace guardias en esta agencia, aunque sea gerente
    const candidatos = gente.filter((p) => ['vendedor', 'valuador', 'patio'].includes(p.role) || guardias.some((g) => g.user_id === p.id));
    const base = candidatos.length ? candidatos : gente;
    const nuevos: Record<string, string> = {};
    let ayer = '';
    for (const d of dias) {
      const libres = base.filter((p) => !ocupado(p.id, d)).sort((a, b) => Number(a.id === ayer) - Number(b.id === ayer) || (llevan.get(a.id) ?? 0) - (llevan.get(b.id) ?? 0) || a.name.localeCompare(b.name));
      if (!libres.length) continue;
      ayer = libres[0].id;
      nuevos[d] = ayer;
      llevan.set(ayer, (llevan.get(ayer) ?? 0) + horasGuardia(f));
    }
    setTurnos(nuevos);
  }
  const elegidos = dias.filter((d) => turnos[d]);
  return (
    <Modal titulo={`Poner guardias en ${nombre}`} abierto={!!dia} cerrar={cerrar}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await enviar(() => api('/guardias', { body: { ...f, agency_id: agencia, turnos: elegidos.map((d) => ({ user_id: turnos[d], day: d })) } }))) hecho();
        }}
      >
        <div className="grid grid-cols-3 gap-1.5">
          {GUARDIAS.map((g) => (
            <button
              key={g.clave}
              type="button"
              aria-pressed={f.kind === g.clave}
              onClick={() => elegir(g.clave)}
              className={`rounded-xl p-2 text-sm font-semibold ring-1 ring-inset ${f.kind === g.clave ? 'bg-marca-800 text-white ring-marca-800' : 'bg-white text-slate-700 ring-slate-300'}`}
            >
              {g.nombre}
            </button>
          ))}
        </div>
        <p className="text-sm text-slate-600">{GUARDIAS.find((g) => g.clave === f.kind)?.detalle}.</p>
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta="De">
            <input className="entrada" type="time" required value={f.starts} onChange={(e) => setF({ ...f, starts: e.target.value })} />
          </Campo>
          <Campo etiqueta="A">
            <input className="entrada" type="time" required value={f.ends} onChange={(e) => setF({ ...f, ends: e.target.value })} />
          </Campo>
        </div>
        <div className="flex items-end gap-2">
          <Campo etiqueta="Hasta el día">
            <input className="entrada" type="date" min={dia ?? hoy} max={dia ? sumarDias(dia, 13) : undefined} value={hasta} onChange={(e) => setHasta(e.target.value || dia!)} />
          </Campo>
          <button type="button" className="btn-secundario" onClick={() => dia && setHasta(sumarDias(lunesDe(dia), 6))}>
            Toda la semana
          </button>
        </div>
        <button type="button" className="btn-secundario w-full" onClick={repartir} disabled={!gente.length}>
          <Scale className="size-4" /> Repartir parejo
        </button>
        <ul className="space-y-2">
          {dias.map((d) => (
            <li key={d} className="flex items-center gap-2">
              <span className="w-28 shrink-0 text-sm font-medium text-slate-700">{diaCercano(d).split(' de ')[0]}</span>
              <select className="entrada" value={turnos[d] ?? ''} onChange={(e) => setTurnos({ ...turnos, [d]: e.target.value })} aria-label={`Quién se queda el ${diaLargo(d)}`}>
                <option value="">Nadie</option>
                {gente.map((p) => (
                  <option key={p.id} value={p.id} disabled={ocupado(p.id, d)}>
                    {p.name}
                    {ocupado(p.id, d) ? ' (ya tiene)' : ''}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
        <Campo etiqueta="Nota (opcional)">
          <input className="entrada" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Ej. Llega un traslado a las 7" maxLength={200} />
        </Campo>
        <PieFormulario error={error} enviando={enviando} cancelar={cerrar} desactivado={!elegidos.length} boton={elegidos.length > 1 ? `Poner ${elegidos.length} guardias` : 'Poner la guardia'} />
      </form>
    </Modal>
  );
}

function ModalCambio({ guardia: g, gente, ocupados, directo, cerrar, hecho }: { guardia: Guardia | null; gente: Persona[]; ocupados: string[]; directo: boolean; cerrar: () => void; hecho: () => void }) {
  const { enviando, error, setError, enviar } = useEnviar();
  const [a, setA] = useState('');
  useEffect(() => {
    setA('');
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g?.id]);
  const lista = g ? gente.filter((p) => p.id !== g.user_id && esDeAgencia(p, g.agency_id)) : [];
  return (
    <Modal titulo={directo ? 'Cambiar quién se queda' : 'Pedir que te cubran'} abierto={!!g} cerrar={cerrar}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await enviar(() => api(`/guardias/${g!.id}/cambio`, { body: { a } }))) hecho();
        }}
      >
        {g && (
          <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
            <b className="text-slate-900">{diaCercano(g.day)}</b>, {nombreGuardia(g.kind).toLowerCase()} de {hora12(g.starts)} a {hora12(g.ends)} en {g.agency_name}. La tiene {g.user_name}.
          </p>
        )}
        <Campo etiqueta={directo ? '¿Quién se queda en su lugar?' : '¿A quién se lo pides?'} ayuda={directo ? 'El cambio queda de una vez y se les avisa a los dos.' : 'Le llega un aviso. La guardia sigue siendo tuya hasta que acepte.'}>
          <select className="entrada" required value={a} onChange={(e) => setA(e.target.value)}>
            <option value="" disabled>
              Elegir…
            </option>
            {lista.map((p) => (
              <option key={p.id} value={p.id} disabled={ocupados.includes(p.id)}>
                {p.name}
                {ocupados.includes(p.id) ? ' (ya tiene guardia ese día)' : ''}
              </option>
            ))}
          </select>
        </Campo>
        <PieFormulario error={error} enviando={enviando} cancelar={cerrar} boton={directo ? 'Hacer el cambio' : 'Pedir el cambio'} />
      </form>
    </Modal>
  );
}
