import { CarFront, CircleCheck, CirclePlus, LoaderCircle, ScanLine } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { digitoVin, limpiarVin, type RespuestaCodigo } from '../../shared/vin';
import { agregaAutos } from '../../shared/reglas';
import type { Carro } from '../../shared/tipos';
import { api } from '../api';
import { buscarCodigo } from '../codigos';
import { LectorQR } from '../componentes/LectorQR';
import { PorPlacas } from '../componentes/PorPlacas';
import { Encabezado, MensajeError } from '../componentes/ui';
import { DEMO } from '../modo';
import { useSesion } from '../sesion';

/** Escanear un auto: con la etiqueta QR o su número de serie. Si ya está, abre su ficha; si no, se agrega con lo que trae el código. */
export function Escanear() {
  const navegar = useNavigate();
  const { yo } = useSesion();
  const [params] = useSearchParams();
  const porPlacas = params.has('placas');
  const [nuevo, setNuevo] = useState<RespuestaCodigo | null>(null);
  /** El modelo que eligió la persona, si el número de serie no lo dijo */
  const [modelo, setModelo] = useState('');
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function resolver(codigo: string) {
    setBuscando(true);
    setError(null);
    setNuevo(null);
    setModelo('');
    try {
      const r = await buscarCodigo(codigo);
      if (r.carro) navegar(`/carros/${r.carro.id}`);
      else if (r.tipo === 'otro') navegar(`/buscar?q=${encodeURIComponent(codigo)}&estado=todos`);
      else setNuevo(r);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBuscando(false);
    }
  }
  /** Demo: un auto del inventario, u otro igual que acaba de llegar (mismo modelo, otra serie). */
  async function ejemplo(que: 'esta' | 'llega') {
    const autos = await api<Carro[]>('/carros?tipo=seminuevo&limite=20').catch(() => []);
    const vin = limpiarVin(autos.find((c) => limpiarVin(c.vin).length === 17)?.vin);
    if (!vin) return;
    if (que === 'esta') return resolver(vin);
    const otro = `${vin.slice(0, 11)}${String(100000 + Math.floor(Math.random() * 899999))}`;
    resolver(`${otro.slice(0, 8)}${digitoVin(otro)}${otro.slice(9)}`);
  }

  const d = nuevo?.datos;
  const cual = d?.model ?? modelo;
  const detalles = d
    ? ([['Marca', d.brand], ['Modelo', cual], ['Año', d.year], ['Versión', d.version], ['Motor', d.motor], ['Carrocería', d.carroceria], ['Transmisión', d.transmission]] as const).filter(([, v]) => v)
    : [];
  const alta = nuevo ? new URLSearchParams({ [nuevo.tipo === 'vin' ? 'vin' : 'placas']: nuevo.codigo, ...(modelo ? { modelo } : {}) }) : null;
  return (
    <div className="mx-auto max-w-lg">
      <Encabezado titulo={porPlacas ? 'Buscar por placas' : 'Escanear un auto'} subtitulo={porPlacas ? 'Con unas letras o números basta. Desde aquí le das salida, entrada o lo que haga falta.' : 'La etiqueta QR, o el código del número de serie: está en el marco de la puerta del chofer, en el parabrisas o en la factura.'} />
      {nuevo ? (
        <section className="tarjeta p-5" role="status">
          <p className="flex items-center gap-2 text-sm font-semibold text-marca-700">
            <CarFront className="size-5" /> {nuevo.antes ? 'Ya estuvo en el inventario, pero ahora no está' : 'No está en el inventario'}
          </p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">{[d?.brand, cual, d?.year].filter(Boolean).join(' ') || (nuevo.tipo === 'vin' ? 'Auto sin identificar' : nuevo.codigo)}</h2>
          <p className="mt-1 text-sm text-slate-600">
            {nuevo.tipo === 'vin' ? 'Número de serie' : 'Placas'} <span className="font-mono font-semibold break-all text-slate-900">{nuevo.codigo}</span>
          </p>
          {d?.fuente && (
            <p className="mt-3 flex items-start gap-2 text-sm font-medium text-exito-700">
              <CircleCheck className="mt-px size-4 shrink-0" /> {d.fuente === 'inventario' ? 'Identificado por otro auto igual que ya registraron.' : 'Identificado en un catálogo público de números de serie.'}
            </p>
          )}
          {nuevo.tipo === 'vin' && detalles.length > 0 && (
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl bg-slate-50 p-3.5">
              {detalles.map(([k, v]) => (
                <div key={k} className="min-w-0">
                  <dt className="text-[13px] text-slate-600">{k}</dt>
                  <dd className="font-semibold text-slate-900">{v}</dd>
                </div>
              ))}
            </dl>
          )}
          {d && !d.model && d.opciones.length > 0 && (
            <fieldset className="mt-4">
              <legend className="font-semibold text-slate-900">¿Qué {d.brand} es?</legend>
              <p className="mt-0.5 text-sm text-slate-600">Este número todavía no se conoce. Elígelo y guarda el auto: los siguientes iguales saldrán solos.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {d.opciones.map((m) => (
                  <button key={m} type="button" aria-pressed={modelo === m} onClick={() => setModelo(modelo === m ? '' : m)} className={`rounded-full px-3.5 py-2 text-sm font-semibold ring-1 ${modelo === m ? 'bg-marca-800 text-white ring-marca-800' : 'bg-white text-slate-800 ring-slate-300 hover:ring-marca-400'}`}>
                    {m}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          {d?.aviso && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{d.aviso}</p>}
          {!!yo && agregaAutos(yo.permissions) ? (
            <Link to={`/carros/nuevo?${alta}`} className="btn-primario mt-4 w-full py-3">
              <CirclePlus className="size-5" /> Agregar este auto
            </Link>
          ) : (
            <p className="mt-4 rounded-xl bg-slate-100 p-3 text-sm text-slate-700">Para agregarlo, avísale a un asesor, a un valuador o a tu gerente.</p>
          )}
          <button className="btn-secundario mt-2 w-full" onClick={() => setNuevo(null)}>
            <ScanLine className="size-4" /> Escanear otro
          </button>
        </section>
      ) : buscando ? (
        <p className="flex aspect-[4/3] items-center justify-center gap-3 rounded-3xl bg-slate-900 font-semibold text-white" role="status">
          <LoaderCircle className="size-6 animate-spin" /> Identificando el auto…
        </p>
      ) : (
        <div className="flex flex-col gap-6">
          <div className={porPlacas ? 'order-last' : ''}>
            {porPlacas && <h2 className="mb-2 font-semibold text-slate-900">O escanéalo</h2>}
            <LectorQR className="aspect-[4/3]" alLeer={(id) => navegar(`/carros/${id}`)} alVin={resolver} />
          </div>
          <PorPlacas alEnviar={resolver} enfocar={porPlacas} />
        </div>
      )}
      {error && (
        <div className="mt-3">
          <MensajeError texto={error} />
        </div>
      )}

      {DEMO && (
        <div className="mt-5 rounded-2xl bg-slate-100 p-3">
          <p className="text-sm font-semibold text-slate-700">Para la demostración, sin un auto enfrente:</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <button className="btn-secundario" disabled={buscando} onClick={() => ejemplo('esta')}>
              Serie de un auto que ya está
            </button>
            <button className="btn-secundario" disabled={buscando} onClick={() => ejemplo('llega')}>
              Serie de uno que va llegando
            </button>
            <button className="btn-secundario sm:col-span-2" disabled={buscando} onClick={() => resolver('3GNAXKEV5PS100234')}>
              Serie que nunca se ha registrado
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
