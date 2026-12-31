import { Key, KeyRound, Search, User } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { HORAS_LLAVES } from '../../shared/control';
import type { Carro } from '../../shared/tipos';
import { normalizar } from '../../shared/texto';
import { api } from '../api';
import { useEnviar } from '../apoyo';
import { Cargando, EnlacePersona, Encabezado, FotoCarro, MensajeError, Vacio } from '../componentes/ui';
import { useAgencias } from '../datos';
import { useSesion } from '../sesion';
import { hace, horasDesde, tituloCarro, useDatos } from '../util';

/** Dónde están las llaves de cada auto, y en qué cajón está estacionado. */
export function Llaves() {
  const { yo } = useSesion();
  const [p, setP] = useSearchParams();
  const agencias = useAgencias().filter((a) => a.kind === 'agencia' || a.kind === 'bodega');
  const mias = p.get('de') === 'mias';
  const agencia = p.get('agencia') ?? yo?.agency_id ?? '';
  const [texto, setTexto] = useState('');
  const { enviando, error: errorGuardar, enviar } = useEnviar();
  const { datos, error, cargando, recargar } = useDatos(
    () => api<Carro[]>(`/carros?limite=1000&estado=${mias ? 'todos' : 'activos'}${mias ? '&llaves=mias' : agencia ? `&agencia=${agencia}` : ''}`),
    [mias, agencia],
    30_000,
  );
  const q = normalizar(texto);
  const lista = (datos ?? []).filter((c) => !c.delivered_at && (!q || normalizar([tituloCarro(c), c.color, c.plates, c.stock_number, c.spot, c.key_place, c.key_holder_name].filter(Boolean).join(' ')).includes(q)));
  const grupos = new Map<string, { nombre: string; persona: string | null; carros: Carro[] }>();
  for (const c of lista) {
    const clave = c.key_holder_id ?? (!c.key_place ? '' : c.transito ? `en ${normalizar(c.key_place)}` : 'guardadas');
    const g = grupos.get(clave) ?? { nombre: c.key_holder_name ?? (clave === 'guardadas' ? 'Guardadas en la agencia' : c.key_place ? `Las trae ${c.key_place}` : 'Sin anotar'), persona: c.key_holder_id, carros: [] };
    g.carros.push(c);
    grupos.set(clave, g);
  }
  // Primero las que trae alguien (son las que hay que recuperar), luego las guardadas y al final las que no se anotaron
  const orden = [...grupos.entries()].sort(([a, x], [b, z]) => Number(!!z.persona) - Number(!!x.persona) || Number(!a) - Number(!b) || z.carros.length - x.carros.length);

  async function dejar(ids: string[]) {
    await enviar(async () => {
      for (const id of ids) await api(`/carros/${id}/llaves`, { body: { place: 'Tablero de llaves' } });
    });
    recargar(true);
  }
  const libres = lista.filter((c) => c.key_holder_id === yo?.id && !c.transito && !c.prueba);

  return (
    <div>
      <Encabezado titulo="Llaves y lugares" subtitulo="Quién trae las llaves de cada auto y en qué cajón está. Se cambian desde la ficha del auto." />
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <input type="search" className="entrada pl-9" placeholder="Auto, placas, cajón o persona" value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Buscar" />
        </div>
        <select
          className="entrada w-auto"
          aria-label="Qué ver"
          value={mias ? 'mias' : agencia}
          onChange={(e) => setP(e.target.value === 'mias' ? { de: 'mias' } : { agencia: e.target.value }, { replace: true })}
        >
          <option value="mias">Las que traigo yo</option>
          <option value="">Todas las agencias</option>
          {agencias.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>
      {(error || errorGuardar) && <MensajeError texto={(error ?? errorGuardar)!} />}
      {mias && libres.length > 1 && (
        <button className="btn-primario mb-4" disabled={enviando} onClick={() => dejar(libres.map((c) => c.id))}>
          <KeyRound className="size-4" /> Ya las dejé todas en el tablero ({libres.length})
        </button>
      )}
      {cargando && !datos ? (
        <Cargando />
      ) : !lista.length ? (
        <Vacio icono={<Key className="size-7" />} titulo={mias ? 'No traes llaves de ningún auto' : 'No hay autos con esa búsqueda'} />
      ) : (
        <div className="space-y-5">
          {orden.map(([clave, g]) => (
            <section key={clave || 'sin'}>
              <h2 className={`mb-2 flex items-center gap-2 text-sm font-bold ${g.persona ? 'text-slate-900' : clave ? 'text-slate-700' : 'text-slate-500'}`}>
                {g.persona ? <User className="size-4 text-oro-700" /> : <Key className="size-4 text-slate-400" />}
                {g.persona ? (
                  <span>
                    Las trae <EnlacePersona id={g.persona} nombre={g.persona === yo?.id ? `${g.nombre} (tú)` : g.nombre} />
                  </span>
                ) : (
                  g.nombre
                )}
                <span className="text-xs font-semibold text-slate-400">{g.carros.length}</span>
              </h2>
              <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
                {g.carros.map((c) => (
                  <li key={c.id}>
                    <Link to={`/carros/${c.id}`} className="flex items-center gap-3 px-3 py-2 hover:bg-slate-50">
                      <FotoCarro fotoId={c.cover_photo_id} color={c.color} className="h-10 w-14 shrink-0 rounded-lg" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold text-slate-900">
                          {tituloCarro(c)} <span className="font-normal text-slate-500">{c.color}</span>
                        </span>
                        <span className="block truncate text-xs text-slate-500">
                          {c.transito ? `En camino a ${c.transito.to_agency_name}` : c.prueba ? 'En prueba de manejo' : c.agency_name}
                          {c.key_holder_id && c.key_at && !c.transito && !c.prueba && horasDesde(c.key_at) > HORAS_LLAVES ? <b className="text-red-700"> · {hace(c.key_at)}: pídelas</b> : c.key_holder_id && c.key_at ? ` · desde ${hace(c.key_at)}` : !c.transito && c.key_place ? ` · ${c.key_place}` : ''}
                        </span>
                      </span>
                      <span className={`shrink-0 rounded-lg px-2 py-1 text-xs font-bold ${c.spot ? 'bg-marca-50 text-marca-800' : 'text-slate-300'}`}>{c.spot ?? 'Sin lugar'}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
