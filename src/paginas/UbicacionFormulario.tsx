import { CLIENTE } from '../grupo';
import { Crosshair, ExternalLink, Link2, LoaderCircle, Power, Search, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { enlaceVerEnMapa, esEnlaceCorto, leerEnlaceMapa, TIPOS_UBICACION, type Punto, type TipoUbicacion } from '../../shared/mapas';
import type { Agencia } from '../../shared/tipos';
import { api } from '../api';
import { IconoUbicacion, MapaUbicaciones } from '../componentes/Ubicaciones';
import { Campo, Cargando, Encabezado, MensajeError, useConfirmar } from '../componentes/ui';
import { useDatos } from '../util';
import { refrescarAgencias, useAgencias } from '../datos';
import { DEMO } from '../modo';
import { useSesion } from '../sesion';

interface Resultado {
  nombre: string;
  lat: number;
  lng: number;
}

export function UbicacionFormulario() {
  const { id } = useParams();
  const editando = !!id;
  const navegar = useNavigate();
  const { puede } = useSesion();
  const todas = useAgencias(false);
  const [f, setF] = useState({ name: '', kind: 'agencia' as TipoUbicacion, brand: '', address: '', phone: '', notes: '', maps_url: '', active: 1 });
  const [punto, setPunto] = useState<Punto | null>(null);
  const [cargando, setCargando] = useState(editando);
  const [enlace, setEnlace] = useState('');
  const [leyendo, setLeyendo] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [resultados, setResultados] = useState<Resultado[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    api<Agencia[]>('/agencias')
      .then((lista) => {
        const a = lista.find((x) => x.id === id);
        if (!a) throw new Error('No existe ese lugar');
        setF({ name: a.name, kind: a.kind, brand: a.brand ?? '', address: a.address ?? '', phone: a.phone ?? '', notes: a.notes ?? '', maps_url: a.maps_url ?? '', active: a.active });
        if (a.lat !== null && a.lng !== null) setPunto({ lat: a.lat, lng: a.lng });
      })
      .catch((e) => setError(e.message))
      .finally(() => setCargando(false));
  }, [id]);

  if (!puede('agencias.gestionar')) {
    return (
      <>
        <Encabezado titulo="Lugar" atras />
        <MensajeError texto="Solo quien tiene el permiso «Gestionar agencias» puede registrar lugares." />
      </>
    );
  }
  if (cargando) return <Cargando />;

  async function usarEnlace() {
    setAviso(null);
    const t = enlace.trim();
    if (!t) return;
    let p: (Punto & { nombre?: string }) | null = leerEnlaceMapa(t);
    let url = /^https:\/\//i.test(t) ? t : '';
    if (!p && esEnlaceCorto(t)) {
      if (DEMO) {
        setAviso({ tipo: 'error', texto: 'En la demostración no se pueden abrir enlaces cortos (maps.app.goo.gl). Abre el enlace, copia la dirección completa del navegador y pégala aquí, o toca el mapa.' });
        return;
      }
      setLeyendo(true);
      try {
        const r = await api<Punto & { nombre?: string; url: string | null }>('/agencias/leer-enlace', { body: { url: t } });
        p = r;
        url = r.url ?? url;
      } catch (e) {
        setAviso({ tipo: 'error', texto: (e as Error).message });
        return;
      } finally {
        setLeyendo(false);
      }
    }
    if (!p) {
      setAviso({ tipo: 'error', texto: 'No encontré coordenadas en eso. En Google Maps toca el lugar → «Compartir» → «Copiar vínculo», o marca el punto en el mapa.' });
      return;
    }
    setPunto({ lat: p.lat, lng: p.lng });
    setF((x) => ({ ...x, maps_url: url || x.maps_url, name: x.name || p.nombre || '' }));
    setAviso({ tipo: 'ok', texto: `Listo: ${p.nombre ? `«${p.nombre}» ` : ''}quedó marcado en el mapa. Revisa que el punto esté bien.` });
  }

  async function buscar(e?: { preventDefault(): void }) {
    e?.preventDefault();
    if (busqueda.trim().length < 3) return;
    setBuscando(true);
    setResultados(null);
    try {
      setResultados(await api<Resultado[]>(`/agencias/buscar-direccion?q=${encodeURIComponent(busqueda.trim())}`));
    } catch (err) {
      setAviso({ tipo: 'error', texto: (err as Error).message });
    } finally {
      setBuscando(false);
    }
  }

  function miUbicacion() {
    setAviso(null);
    if (!navigator.geolocation) return setAviso({ tipo: 'error', texto: 'Este dispositivo no comparte su ubicación.' });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPunto({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setAviso({ tipo: 'ok', texto: `Se usó tu ubicación actual (precisión de unos ${Math.round(pos.coords.accuracy)} m).` });
      },
      () => setAviso({ tipo: 'error', texto: 'No se pudo obtener tu ubicación. Revisa el permiso de ubicación del navegador.' }),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    try {
      const { active: _activo, ...datos } = f;
      const cuerpo = { ...datos, brand: datos.brand.trim() || null, lat: punto?.lat ?? null, lng: punto?.lng ?? null };
      if (editando) await api(`/agencias/${id}`, { method: 'PUT', body: cuerpo });
      else await api('/agencias', { body: cuerpo });
      await refrescarAgencias();
      navegar('/ubicaciones', { replace: true });
    } catch (err) {
      setError((err as Error).message);
      setGuardando(false);
    }
  }

  const otras = todas.filter((a) => a.id !== id && a.active);

  return (
    <form onSubmit={guardar} className="mx-auto max-w-3xl space-y-4 pb-24 md:pb-4">
      <Encabezado titulo={editando ? f.name || 'Editar lugar' : 'Nuevo lugar'} subtitulo={editando ? 'Cambia su nombre o sus datos. Todos lo ven al momento.' : 'Agencia, taller, bodega o cualquier lugar donde pueda estar un carro.'} atras />

      <section className="tarjeta space-y-4 p-4 sm:p-5">
        <div>
          <span className="etiqueta">¿Qué es?</span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {TIPOS_UBICACION.map((t) => (
              <button
                key={t.valor}
                type="button"
                onClick={() => setF({ ...f, kind: t.valor })}
                aria-pressed={f.kind === t.valor}
                className={`flex h-12 items-center justify-center gap-2 rounded-xl text-sm font-semibold ring-1 ring-inset transition ${
                  f.kind === t.valor ? 'bg-marca-800 text-white ring-marca-800' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'
                }`}
              >
                <IconoUbicacion tipo={t.valor} className="size-5" /> {t.nombre}
              </button>
            ))}
          </div>
        </div>
        <Campo etiqueta="Nombre *">
          <input
            className="entrada"
            required
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
            placeholder={f.kind === 'taller' ? 'Ej. Taller de hojalatería' : 'Ej. Agencia Universidad'}
          />
        </Campo>
        {f.kind === 'agencia' && (
          <Campo etiqueta="Marca que vende" ayuda="Si la agencia vende una sola marca de nuevos (Toyota, Honda…), los autos nuevos de otra marca no se le pueden traspasar. Déjalo vacío si vende de todas, como un lote de seminuevos.">
            <input className="entrada" list="marcas-agencia" value={f.brand} onChange={(e) => setF({ ...f, brand: e.target.value })} placeholder={`Ej. ${CLIENTE.marcaInicial ?? 'Toyota'}`} />
            <datalist id="marcas-agencia">
              {['Toyota', 'Honda', 'Hyundai', 'Kia', 'BYD', 'Chirey', 'Mazda', 'Nissan', 'Chevrolet', 'Volkswagen', 'Seminuevos'].map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </Campo>
        )}
      </section>

      <section className="tarjeta space-y-4 p-4 sm:p-5">
        <div>
          <h2 className="font-semibold text-slate-900">¿Dónde está?</h2>
          <p className="text-sm text-slate-500">
            La forma más fácil: en Google Maps busca el lugar, toca <b>Compartir</b> → <b>Copiar vínculo</b> y pégalo aquí. También puedes tocar el mapa.
          </p>
        </div>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Link2 className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <input
              className="entrada pl-9"
              value={enlace}
              onChange={(e) => setEnlace(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), usarEnlace())}
              placeholder="Pega el enlace de Google Maps"
              aria-label="Enlace de Google Maps"
            />
          </div>
          <button type="button" className="btn-primario shrink-0" onClick={usarEnlace} disabled={leyendo || !enlace.trim()}>
            {leyendo && <LoaderCircle className="size-4 animate-spin" />} Usar
          </button>
        </div>

        {!DEMO && (
          <div className="flex flex-wrap gap-2">
            <div className="flex min-w-0 flex-1 gap-2">
              <input
                className="entrada"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && buscar(e)}
                placeholder="O busca la dirección"
                aria-label="Buscar dirección"
              />
              <button type="button" className="btn-secundario shrink-0 px-3" onClick={() => buscar()} disabled={buscando} aria-label="Buscar dirección">
                {buscando ? <LoaderCircle className="size-4 animate-spin" /> : <Search className="size-4" />}
              </button>
            </div>
            <button type="button" className="btn-secundario" onClick={miUbicacion}>
              <Crosshair className="size-4" /> Estoy aquí
            </button>
          </div>
        )}
        {resultados && (
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl ring-1 ring-slate-200">
            {resultados.length === 0 && <li className="p-3 text-sm text-slate-500">Sin resultados. Prueba con otra forma de escribirla.</li>}
            {resultados.map((r) => (
              <li key={`${r.lat},${r.lng}`}>
                <button
                  type="button"
                  className="w-full p-3 text-left text-sm hover:bg-slate-50"
                  onClick={() => {
                    setPunto({ lat: r.lat, lng: r.lng });
                    setF((x) => ({ ...x, address: x.address || r.nombre }));
                    setResultados(null);
                  }}
                >
                  {r.nombre}
                </button>
              </li>
            ))}
          </ul>
        )}
        {aviso && (
          <p className={`rounded-xl p-3 text-sm ${aviso.tipo === 'ok' ? 'bg-exito-50 text-exito-800' : 'bg-amber-50 text-amber-900'}`} role="status">
            {aviso.texto}
          </p>
        )}

        <MapaUbicaciones ubicaciones={otras} conteos={false} punto={punto} alMarcar={setPunto} className="h-80 md:h-96" />
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          {punto ? (
            <>
              <span className="text-slate-600">
                Punto marcado: <span className="font-mono">{punto.lat.toFixed(5)}, {punto.lng.toFixed(5)}</span> · arrástralo para ajustarlo
              </span>
              <span className="flex gap-3">
                <a href={enlaceVerEnMapa(punto)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-marca-700">
                  Revisar en Google Maps <ExternalLink className="size-3.5" />
                </a>
                <button type="button" className="text-slate-500 hover:text-red-700" onClick={() => setPunto(null)}>
                  Quitar
                </button>
              </span>
            </>
          ) : (
            <span className="text-amber-700">Todavía no hay punto en el mapa. Toca el mapa para marcarlo.</span>
          )}
        </div>
      </section>

      <section className="tarjeta grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
        <div className="sm:col-span-2">
          <Campo etiqueta="Dirección">
            <input className="entrada" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} placeholder="Calle, número, colonia" />
          </Campo>
        </div>
        <Campo etiqueta="Teléfono">
          <input className="entrada" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        </Campo>
        <Campo etiqueta="Notas" ayuda="Horario, a quién preguntar, etc.">
          <input className="entrada" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
        </Campo>
      </section>

      {editando && id && <QuitarLugar id={id} otros={otras.filter((a) => a.kind === 'agencia' || a.kind === 'bodega')} nombre={f.name} activo={!!f.active} alCambiar={(activo) => setF({ ...f, active: activo ? 1 : 0 })} />}

      {error && <MensajeError texto={error} />}
      <div className="pb-seguro fixed inset-x-0 bottom-[60px] z-20 border-t border-slate-200 bg-white/95 p-3 backdrop-blur md:static md:border-0 md:bg-transparent md:p-0">
        <button className="btn-primario w-full py-3 md:w-auto md:px-8" disabled={guardando}>
          {guardando && <LoaderCircle className="size-4 animate-spin" />} {editando ? 'Guardar cambios' : 'Guardar lugar'}
        </button>
      </div>
    </form>
  );
}

interface Uso {
  aqui: number;
  suyos_fuera: number;
  llegando: number;
  personas: number;
  historial: boolean;
  motivo_no_desactivar: string | null;
  motivo_no_cerrar: string | null;
}

/** Quitar un lugar (pasando a otro lo que tenga), volver a ponerlo o eliminarlo si nunca se usó. */
function QuitarLugar({ id, nombre, activo, otros, alCambiar }: { id: string; nombre: string; activo: boolean; otros: Agencia[]; alCambiar: (activo: boolean) => void }) {
  const navegar = useNavigate();
  const { hash } = useLocation();
  const { puede, recargar: recargarYo } = useSesion();
  const { preguntar, dialogo } = useConfirmar();
  const { datos: uso, recargar } = useDatos(() => api<Uso>(`/agencias/${id}/uso`), [id]);
  const [destino, setDestino] = useState('');
  const [yaEstan, setYaEstan] = useState(false);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Se llega aquí con «Quitar» desde la lista
  useEffect(() => {
    if (uso && hash === '#quitar') document.getElementById('quitar')?.scrollIntoView({ block: 'center' });
  }, [uso, hash]);

  async function hacer(accion: () => Promise<unknown>, despues?: () => void) {
    setTrabajando(true);
    setError(null);
    try {
      await accion();
      await refrescarAgencias();
      if (despues) return despues();
      recargar(true);
    } catch (e) {
      setError((e as Error).message);
      recargar(true);
    }
    setTrabajando(false);
  }
  const salir = () => navegar('/ubicaciones', { replace: true });

  async function quitar() {
    if (!(await preguntar(`Quitar ${nombre}`, 'Dejará de aparecer para mover carros y asignar personal. Su historial se conserva y la puedes volver a poner cuando quieras.', 'Quitar', true))) return;
    await hacer(() => api(`/agencias/${id}/activa`, { body: { active: false } }), salir);
  }
  async function cerrar() {
    const d = otros.find((a) => a.id === destino);
    if (!d || !uso) return;
    const que = [uso.aqui && `${uso.aqui} ${uso.aqui === 1 ? 'carro' : 'carros'}`, uso.personas && `${uso.personas} ${uso.personas === 1 ? 'persona' : 'personas'}`].filter(Boolean).join(', ');
    if (!(await preguntar(`Quitar ${nombre}`, `Pasa a ${d.name}: ${que ? `${que}, y ` : ''}las citas, clientes, avalúos y guardias pendientes. El historial de ${nombre} se conserva. Si después la vuelves a poner, lo que pasaste no regresa solo.`, 'Quitar y pasar todo', true))) return;
    await hacer(
      () => api(`/agencias/${id}/cerrar`, { body: { destino, ya_estan: yaEstan } }),
      () => {
        recargarYo();
        salir();
      },
    );
  }
  async function reactivar() {
    await hacer(async () => {
      await api(`/agencias/${id}/activa`, { body: { active: true } });
      alCambiar(true);
    });
  }
  async function eliminar() {
    if (!(await preguntar(`Eliminar ${nombre}`, 'Se borra para siempre. Solo es posible porque nunca se usó.', 'Eliminar', true))) return;
    await hacer(() => api(`/agencias/${id}`, { method: 'DELETE' }), salir);
  }

  const conCosas = !!uso?.motivo_no_desactivar;
  const pasar = activo && conCosas && !uso?.motivo_no_cerrar && puede('usuarios.gestionar');
  return (
    <section id="quitar" className="tarjeta space-y-3 border-red-100 p-4 sm:p-5">
      {dialogo}
      <div>
        <h2 className="font-semibold text-slate-900">{activo ? `Quitar ${nombre}` : 'Este lugar está quitado'}</h2>
        <p className="text-sm text-slate-600">
          {!activo
            ? 'No aparece para mover carros ni asignar personal. Su historial se conserva.'
            : pasar
              ? 'Todavía tiene cosas. Elige a dónde pasan y se mueven todas de una vez. Su historial se conserva.'
              : 'Úsalo si cerró o ya no trabajan con ese lugar. Su historial se conserva y lo puedes volver a poner.'}
        </p>
      </div>
      {activo && uso && conCosas && (
        <ul className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          {[
            [uso.aqui, 'carros ahí'],
            [uso.llegando, 'llegando'],
            [uso.suyos_fuera, 'suyos en otro lugar'],
            [uso.personas, 'personas asignadas'],
          ].map(([n, t]) => (
            <li key={t as string} className={`rounded-xl p-2.5 ring-1 ${n ? 'bg-amber-50 ring-amber-200' : 'bg-slate-50 ring-slate-200'}`}>
              <b className="block text-lg tabular-nums">{n}</b>
              <span className="text-xs text-slate-600">{t}</span>
            </li>
          ))}
        </ul>
      )}
      {activo && conCosas && !pasar && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">{uso?.motivo_no_cerrar ?? uso?.motivo_no_desactivar}</p>
      )}
      {pasar && uso && (
        <>
          <Campo etiqueta="Pasar todo a">
            <select className="entrada" value={destino} onChange={(e) => (setDestino(e.target.value), setYaEstan(false))}>
              <option value="">Elige una agencia…</option>
              {otros.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </Campo>
          {uso.aqui > 0 && destino && (
            <label className="flex items-start gap-3 text-[15px] text-slate-800">
              <input type="checkbox" className="mt-0.5 size-5 shrink-0" checked={yaEstan} onChange={(e) => setYaEstan(e.target.checked)} />
              <span>
                {uso.aqui === 1 ? 'El carro ya está' : `Los ${uso.aqui} carros ya están`} en {otros.find((a) => a.id === destino)?.name}
              </span>
            </label>
          )}
        </>
      )}
      {error && <MensajeError texto={error} />}
      <div className="flex flex-wrap gap-2">
        {!activo ? (
          <button type="button" className="btn-secundario" disabled={trabajando} onClick={reactivar}>
            <Power className="size-4" /> Volver a ponerlo
          </button>
        ) : pasar ? (
          <button type="button" className="btn-secundario text-red-700" disabled={trabajando || !destino || (!!uso?.aqui && !yaEstan)} onClick={cerrar}>
            {trabajando && <LoaderCircle className="size-4 animate-spin" />} <Power className="size-4" /> Quitar y pasar todo
          </button>
        ) : (
          <button type="button" className="btn-secundario text-red-700" disabled={trabajando || !uso || conCosas} onClick={quitar}>
            {trabajando && <LoaderCircle className="size-4 animate-spin" />} <Power className="size-4" /> Quitar
          </button>
        )}
        {uso && !uso.historial && (
          <button type="button" className="btn-secundario text-red-700" disabled={trabajando} onClick={eliminar}>
            <Trash2 className="size-4" /> Eliminar para siempre
          </button>
        )}
      </div>
    </section>
  );
}
