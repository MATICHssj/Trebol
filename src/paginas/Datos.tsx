import { Database, Download, LoaderCircle, Search, ShieldCheck, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api } from '../api';
import { diaMx } from '../apoyo';
import { Campo, Encabezado, MensajeError, useConfirmar } from '../componentes/ui';
import { guardarArchivo } from '../descargar';
import { exportarExcel } from '../exportar';
import { CLAVE } from '../grupo';
import { useSesion } from '../sesion';
import { fecha } from '../util';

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

/** Respaldos y datos personales de los clientes. */
export function Datos() {
  const { yo } = useSesion();
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Encabezado titulo="Respaldo y privacidad" subtitulo="Guarda una copia de todo y atiende a los clientes que piden ver o borrar sus datos." />
      {yo?.role === 'director' && <Respaldo />}
      <Clientes />
    </div>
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
