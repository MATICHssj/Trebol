import { CircleAlert, CircleCheck, Copy, Download, FileSpreadsheet, LoaderCircle, Printer, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api';
import { Opciones, useEnviar } from '../apoyo';
import { Campo, Encabezado, MensajeError } from '../componentes/ui';
import { useAgencias } from '../datos';
import type { FilaExcel, Lectura } from '../importar';
import { useSesion } from '../sesion';
import { precio } from '../util';

interface FilaRevisada {
  n: number;
  label: string;
  errores: string[];
  repetido: string | null;
  agencia: string | null;
}
type Vista = 'listas' | 'repetidos' | 'errores';

/** Dar de alta muchos autos desde una hoja de Excel: se revisan antes de guardar. */
export function Importar() {
  const { yo, puede } = useSesion();
  const agencias = useAgencias().filter((a) => a.kind === 'agencia' || a.kind === 'bodega');
  const [agencia, setAgencia] = useState(yo?.agency_id ?? '');
  const [tipo, setTipo] = useState<'nuevo' | 'seminuevo'>(yo?.area === 'nuevo' ? 'nuevo' : 'seminuevo');
  const [lectura, setLectura] = useState<(Lectura & { nombre: string }) | null>(null);
  const [revision, setRevision] = useState<FilaRevisada[] | null>(null);
  const [vista, setVista] = useState<Vista>('listas');
  const [hecho, setHecho] = useState<{ n: number; ids: string[] } | null>(null);
  const [encima, setEncima] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const { enviando, error, setError, enviar } = useEnviar();

  // La columna «Tipo» es opcional: lo que no la traiga lleva el que se eligió arriba
  const paraEnviar = (l: Lectura, t = tipo): FilaExcel[] => l.filas.map((f) => ({ ...f, condition: f.condition ?? t }));
  async function revisar(l: Lectura & { nombre: string }, a = agencia, t = tipo) {
    const r = await api<{ filas: FilaRevisada[]; listas: number }>('/carros/importar', { body: { agency_id: a, filas: paraEnviar(l, t), revisar: true } });
    setLectura(l);
    setRevision(r.filas);
    setVista(r.listas ? 'listas' : r.filas.some((f) => f.errores.length) ? 'errores' : 'repetidos');
  }
  async function abrir(archivo: File | undefined) {
    if (!archivo) return;
    setHecho(null);
    setRevision(null);
    await enviar(async () => {
      const { leerArchivo } = await import('../importar');
      await revisar({ ...(await leerArchivo(archivo)), nombre: archivo.name });
    });
    if (entrada.current) entrada.current.value = '';
  }
  const cambiar = (a: string, t: typeof tipo) => {
    setAgencia(a);
    setTipo(t);
    if (lectura) enviar(() => revisar(lectura, a, t));
  };

  const grupos: Record<Vista, FilaRevisada[]> = {
    listas: (revision ?? []).filter((f) => !f.errores.length && !f.repetido),
    repetidos: (revision ?? []).filter((f) => !f.errores.length && f.repetido),
    errores: (revision ?? []).filter((f) => f.errores.length),
  };
  const porN = new Map((lectura?.filas ?? []).map((f) => [f.n, f]));

  return (
    <div className="space-y-4">
      <Encabezado titulo="Cargar autos desde Excel" subtitulo="Sube la lista de la agencia. Primero se revisa todo; nada se guarda hasta que tú digas." atras />
      {hecho ? (
        <section className="tarjeta p-6 text-center">
          <CircleCheck className="mx-auto size-12 text-exito-600" />
          <h2 className="mt-2 text-xl font-extrabold text-slate-900">{hecho.n === 1 ? 'Se dio de alta 1 auto' : `Se dieron de alta ${hecho.n} autos`}</h2>
          <p className="mt-1 text-slate-600">Ya están en el inventario. Falta tomarles fotos e imprimir sus etiquetas.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link className="btn-primario" to="/etiquetas" state={{ ids: hecho.ids }}>
              <Printer className="size-4" /> Imprimir sus etiquetas
            </Link>
            <Link className="btn-secundario" to="/buscar">
              Ver el inventario
            </Link>
            <button className="btn-secundario" onClick={() => (setHecho(null), setLectura(null), setRevision(null))}>
              Subir otro archivo
            </button>
          </div>
        </section>
      ) : (
        <>
          <section className="tarjeta grid gap-4 p-4 sm:grid-cols-2">
            <Campo etiqueta="¿A qué agencia entran?" ayuda="Si el archivo trae una columna «Agencia», se respeta esa.">
              <select className="entrada" value={agencia} onChange={(e) => cambiar(e.target.value, tipo)}>
                <option value="" disabled>
                  Elegir agencia…
                </option>
                {agencias.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Campo>
            <div>
              <span className="etiqueta">Si no trae la columna «Tipo», son</span>
              <Opciones
                valor={tipo}
                columnas="grid-cols-2"
                opciones={[
                  { valor: 'seminuevo', nombre: 'Seminuevos' },
                  { valor: 'nuevo', nombre: 'Nuevos' },
                ]}
                elegir={(t) => cambiar(agencia, t)}
              />
            </div>
          </section>
          <section
            className={`rounded-2xl border-2 border-dashed p-6 text-center transition ${encima ? 'border-marca-600 bg-marca-50' : 'border-slate-300 bg-white'}`}
            onDragOver={(e) => (e.preventDefault(), setEncima(true))}
            onDragLeave={() => setEncima(false)}
            onDrop={(e) => {
              e.preventDefault();
              setEncima(false);
              if (agencia) abrir(e.dataTransfer.files[0]);
            }}
          >
            <FileSpreadsheet className="mx-auto size-10 text-exito-600" />
            <p className="mt-2 font-semibold text-slate-900">{lectura ? lectura.nombre : 'Archivo de Excel (.xlsx) o .csv'}</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">La primera fila lleva los títulos. Solo «Marca» y «Modelo» son obligatorias; las demás columnas ayudan, en cualquier orden.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button className={lectura ? 'btn-secundario' : 'btn-primario'} disabled={enviando || !agencia} onClick={() => entrada.current?.click()}>
                {enviando && !revision ? <LoaderCircle className="size-4 animate-spin" /> : <Upload className="size-4" />} {lectura ? 'Elegir otro archivo' : 'Elegir archivo'}
              </button>
              <button
                className="btn-secundario"
                onClick={() => enviar(async () => (await import('../importar')).descargarPlantilla(puede('costos.ver'), agencias.find((a) => a.id === agencia)?.name ?? ''))}
              >
                <Download className="size-4" /> Bajar plantilla
              </button>
            </div>
            <input ref={entrada} type="file" hidden accept=".xlsx,.csv,.xls,.txt" onChange={(e) => abrir(e.target.files?.[0])} />
          </section>
        </>
      )}
      {error && <MensajeError texto={error} />}

      {revision && lectura && !hecho && (
        <>
          <div className="grid grid-cols-3 gap-2" role="tablist">
            {(
              [
                ['listas', 'Listos', <CircleCheck key="i" className="size-5 text-exito-600" />],
                ['repetidos', 'Repetidos', <Copy key="i" className="size-5 text-amber-600" />],
                ['errores', 'Con errores', <CircleAlert key="i" className="size-5 text-red-600" />],
              ] as const
            ).map(([v, n, i]) => (
              <button key={v} role="tab" aria-selected={vista === v} onClick={() => setVista(v)} className={`tarjeta flex flex-col items-center gap-0.5 p-3 ${vista === v ? 'ring-2 ring-marca-600' : ''}`}>
                {i}
                <span className="text-2xl font-extrabold text-slate-900 tabular-nums">{grupos[v].length}</span>
                <span className="text-xs font-semibold text-slate-600">{n}</span>
              </button>
            ))}
          </div>
          {vista !== 'listas' && grupos[vista].length > 0 && (
            <p className="text-sm text-slate-600">
              {vista === 'repetidos' ? 'Estos no se suben, para no tener el mismo auto dos veces.' : 'Estos no se suben. Corrígelos en tu archivo y vuelve a elegirlo: los que ya se subieron saldrán como repetidos si traen placas, VIN o número de inventario.'}
            </p>
          )}
          {grupos[vista].length > 0 && (
            <ul className="tarjeta max-h-[28rem] divide-y divide-slate-100 overflow-y-auto">
              {grupos[vista].map((f) => {
                const x = porN.get(f.n);
                return (
                  <li key={f.n} className="flex items-start gap-3 px-3 py-2.5">
                    <span className="mt-0.5 w-14 shrink-0 text-xs font-semibold text-slate-400">Fila {f.n}</span>
                    <span className="min-w-0 flex-1">
                      <b className="block truncate text-[15px] text-slate-900">{f.label}</b>
                      <span className="block truncate text-xs text-slate-500">{[x?.version, x?.color, x?.plates, x?.stock_number, f.agencia].filter(Boolean).join(' · ')}</span>
                      {f.errores.map((e) => (
                        <span key={e} className="block text-sm text-red-700">
                          {e}
                        </span>
                      ))}
                      {f.repetido && !f.errores.length && <span className="block text-sm text-amber-800">{f.repetido}</span>}
                    </span>
                    {x?.price && <span className="shrink-0 text-sm font-semibold text-slate-700 tabular-nums">{precio(Number(x.price.replace(/[\s,$]/g, ''))) ?? x.price}</span>}
                  </li>
                );
              })}
            </ul>
          )}
          {lectura.ignoradas.length > 0 && <p className="text-xs text-slate-500">Columnas que no se usan: {lectura.ignoradas.join(', ')}.</p>}
          <button
            className="btn-primario w-full py-3 text-base"
            disabled={enviando || !grupos.listas.length}
            onClick={() =>
              enviar(async () => {
                const r = await api<{ ids: string[] }>('/carros/importar', { body: { agency_id: agencia, filas: paraEnviar(lectura) } });
                setHecho({ n: r.ids.length, ids: r.ids });
                setError(null);
              })
            }
          >
            {enviando && <LoaderCircle className="size-4 animate-spin" />}
            {grupos.listas.length ? `Dar de alta ${grupos.listas.length} ${grupos.listas.length === 1 ? 'auto' : 'autos'}` : 'No hay autos listos para subir'}
          </button>
        </>
      )}
    </div>
  );
}
