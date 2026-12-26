import { Printer, QrCode } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import type { Carro } from '../../shared/tipos';
import { api } from '../api';
import { EtiquetaLlavero, EtiquetaParabrisas } from '../componentes/Etiquetas';
import { Cargando, Encabezado, MensajeError, Vacio } from '../componentes/ui';
import { useAgencias } from '../datos';
import { enlaceAuto, fichaDesdeCarro } from '../publico/enlaces';
import { useSesion } from '../sesion';
import { tituloCarro, useDatos } from '../util';

/** Imprimir de una vez las etiquetas de todos los autos de una agencia. */
export function EtiquetasLote() {
  const { yo } = useSesion();
  const [p, setP] = useSearchParams();
  const recien = (useLocation().state as { ids?: string[] } | null)?.ids;
  const agencias = useAgencias().filter((a) => a.kind === 'agencia' || a.kind === 'bodega');
  const agencia = p.get('agencia') ?? yo?.agency_id ?? agencias[0]?.id ?? '';
  const modo = p.get('tipo') === 'llavero' ? 'llavero' : 'parabrisas';
  const [condicion, setCondicion] = useState('');
  const [solo, setSolo] = useState(!!recien?.length);
  const [quitados, setQuitados] = useState<Set<string>>(new Set());
  const [svgs, setSvgs] = useState<Map<string, string>>(new Map());
  const { datos, error, cargando } = useDatos(
    () => (solo ? api<Carro[]>('/carros?estado=activos&limite=1000') : agencia ? api<Carro[]>(`/carros?estado=activos&limite=1000&agencia=${agencia}`) : Promise.resolve([])),
    [agencia, solo],
  );
  const autos = (datos ?? []).filter((c) => !c.transito && (solo ? recien!.includes(c.id) : !condicion || c.condition === condicion));
  // En el parabrisas solo tiene caso lo que un visitante puede ver
  const utiles = modo === 'parabrisas' ? autos.filter((c) => fichaDesdeCarro(c)) : autos;
  const ocultos = autos.length - utiles.length;
  const elegidos = utiles.filter((c) => !quitados.has(c.id));
  const clave = elegidos.map((c) => c.id).join();
  useEffect(() => {
    let vivo = true;
    Promise.all(
      elegidos.map(async (c) => {
        const texto = modo === 'parabrisas' ? enlaceAuto(c.id, fichaDesdeCarro(c)) : enlaceAuto(c.id);
        return [c.id, await QRCode.toString(texto, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' })] as const;
      }),
    ).then((x) => vivo && setSvgs(new Map(x)));
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, modo]);
  const poner = (k: string, v: string) => {
    const n = new URLSearchParams(p);
    n.set(k, v);
    setP(n, { replace: true });
  };
  const enApk = 'Capacitor' in window;
  const listo = elegidos.length > 0 && elegidos.every((c) => svgs.has(c.id));

  return (
    <div>
      <div className="no-imprimir">
        <Encabezado titulo="Imprimir etiquetas" subtitulo="Todas las de una agencia de una sola vez. En una hoja carta caben hasta 4 de parabrisas o 9 llaveros." atras />
        <div className="mb-3 grid max-w-md grid-cols-2 rounded-2xl bg-slate-200/70 p-1">
          {(
            [
              ['parabrisas', 'Parabrisas'],
              ['llavero', 'Llavero (interna)'],
            ] as const
          ).map(([v, n]) => (
            <button key={v} onClick={() => poner('tipo', v)} aria-pressed={modo === v} className={`h-10 rounded-xl text-sm font-semibold ${modo === v ? 'bg-white text-marca-900 shadow-sm' : 'text-slate-600'}`}>
              {n}
            </button>
          ))}
        </div>
        <div className="mb-3 flex flex-wrap gap-2">
          {solo ? (
            <span className="inline-flex items-center gap-2 rounded-full bg-marca-100 px-3 py-1.5 text-sm font-semibold text-marca-900">
              Los que acabas de subir ({recien!.length})
              <button className="underline" onClick={() => setSolo(false)}>
                Ver toda la agencia
              </button>
            </span>
          ) : (
            <>
              <select className="entrada w-auto" value={agencia} onChange={(e) => poner('agencia', e.target.value)} aria-label="Agencia">
                {agencias.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <select className="entrada w-auto" value={condicion} onChange={(e) => setCondicion(e.target.value)} aria-label="Nuevos o seminuevos">
                <option value="">Nuevos y seminuevos</option>
                <option value="nuevo">Solo nuevos</option>
                <option value="seminuevo">Solo seminuevos</option>
              </select>
            </>
          )}
          <button className="btn-primario" disabled={!listo || enApk} onClick={() => window.print()}>
            <Printer className="size-4" /> Imprimir {elegidos.length || ''}
          </button>
        </div>
        {enApk && <p className="mb-3 text-sm text-slate-600">Para imprimir, abre esta pantalla en una computadora.</p>}
        {ocultos > 0 && (
          <p className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
            {ocultos === 1 ? 'Falta 1 auto' : `Faltan ${ocultos} autos`} porque un visitante no puede ver su información: están apartados, vendidos, en taller u ocultos.
          </p>
        )}
        {error && <MensajeError texto={error} />}
        {utiles.length > 0 && (
          <details className="tarjeta mb-4 p-3">
            <summary className="cursor-pointer text-sm font-semibold text-slate-800">
              Elegir cuáles ({elegidos.length} de {utiles.length})
            </summary>
            <div className="mt-2 grid gap-1 sm:grid-cols-2">
              {utiles.map((c) => (
                <label key={c.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50">
                  <input
                    type="checkbox"
                    className="size-5 accent-marca-700"
                    checked={!quitados.has(c.id)}
                    onChange={() => {
                      const n = new Set(quitados);
                      if (!n.delete(c.id)) n.add(c.id);
                      setQuitados(n);
                    }}
                  />
                  <span className="truncate">
                    {tituloCarro(c)} <span className="text-slate-500">{[c.color, c.stock_number].filter(Boolean).join(' · ')}</span>
                  </span>
                </label>
              ))}
            </div>
          </details>
        )}
      </div>
      {cargando && !datos ? (
        <Cargando />
      ) : !elegidos.length ? (
        <Vacio icono={<QrCode className="size-7" />} titulo="No hay etiquetas para imprimir" texto="Elige otra agencia o el otro tipo de etiqueta." />
      ) : (
        <>
        {/* Hoja carta con márgenes de 1 cm: un poco más chicas que de una en una, para que quepan 4 de parabrisas o 9 llaveros */}
        <style>{'@page { size: letter; margin: 1cm }'}</style>
        <div className={`grid justify-center gap-4 print:block ${modo === 'llavero' ? 'grid-cols-[repeat(auto-fit,300px)]' : 'grid-cols-[repeat(auto-fit,340px)]'}`}>
          {elegidos.map((c) => (
            <div key={c.id} className={`break-inside-avoid print:inline-block print:p-[0.25cm] print:align-top ${modo === 'llavero' ? 'print:[zoom:0.84]' : 'print:[zoom:0.88]'}`}>
              {modo === 'parabrisas' ? <EtiquetaParabrisas carro={c} svg={svgs.get(c.id) ?? ''} /> : <EtiquetaLlavero carro={c} svg={svgs.get(c.id) ?? ''} />}
            </div>
          ))}
        </div>
        </>
      )}
    </div>
  );
}
