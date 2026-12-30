import { CarFront, CirclePlus, LoaderCircle, ScanLine, Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { digitoVin, limpiarVin, type RespuestaCodigo } from '../../shared/vin';
import type { Carro } from '../../shared/tipos';
import { api } from '../api';
import { buscarCodigo } from '../codigos';
import { LectorQR } from '../componentes/LectorQR';
import { Encabezado, MensajeError } from '../componentes/ui';
import { DEMO } from '../modo';
import { useSesion } from '../sesion';

/** Escanear un auto: con la etiqueta QR o su número de serie. Si ya está, abre su ficha; si no, se agrega con lo que trae el código. */
export function Escanear() {
  const navegar = useNavigate();
  const { puede } = useSesion();
  const [texto, setTexto] = useState('');
  const [nuevo, setNuevo] = useState<RespuestaCodigo | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function resolver(codigo: string) {
    setBuscando(true);
    setError(null);
    setNuevo(null);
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
  function buscar(e: FormEvent) {
    e.preventDefault();
    if (texto.trim()) resolver(texto.trim());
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
  return (
    <div className="mx-auto max-w-lg">
      <Encabezado titulo="Escanear un auto" subtitulo="La etiqueta QR, o el código del número de serie: está en el marco de la puerta del chofer, en el parabrisas o en la factura." />
      {nuevo ? (
        <section className="tarjeta p-5" role="status">
          <p className="flex items-center gap-2 text-sm font-semibold text-marca-700">
            <CarFront className="size-5" /> {nuevo.antes ? 'Ya estuvo en el inventario, pero ahora no está' : 'No está en el inventario'}
          </p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">{[d?.brand, d?.model, d?.year].filter(Boolean).join(' ') || (nuevo.tipo === 'vin' ? 'Auto sin identificar' : nuevo.codigo)}</h2>
          <p className="mt-1 text-sm text-slate-600">
            {nuevo.tipo === 'vin' ? 'Número de serie' : 'Placas'} <span className="font-mono font-semibold break-all text-slate-900">{nuevo.codigo}</span>
          </p>
          {d?.aviso && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{d.aviso}</p>}
          {puede('carros.agregar') ? (
            <Link to={`/carros/nuevo?${nuevo.tipo === 'vin' ? 'vin' : 'placas'}=${encodeURIComponent(nuevo.codigo)}`} className="btn-primario mt-4 w-full py-3">
              <CirclePlus className="size-5" /> Agregar este auto
            </Link>
          ) : (
            <p className="mt-4 rounded-xl bg-slate-100 p-3 text-sm text-slate-700">Para agregarlo, avísale a un valuador o a tu gerente.</p>
          )}
          <button className="btn-secundario mt-2 w-full" onClick={() => setNuevo(null)}>
            <ScanLine className="size-4" /> Escanear otro
          </button>
        </section>
      ) : buscando ? (
        <p className="flex aspect-[4/3] items-center justify-center gap-3 rounded-3xl bg-slate-900 font-semibold text-white" role="status">
          <LoaderCircle className="size-6 animate-spin" /> Buscando el auto…
        </p>
      ) : (
        <LectorQR className="aspect-[4/3]" alLeer={(id) => navegar(`/carros/${id}`)} alVin={resolver} />
      )}
      {error && (
        <div className="mt-3">
          <MensajeError texto={error} />
        </div>
      )}

      <form onSubmit={buscar} className="mt-6">
        <label className="etiqueta" htmlFor="codigo">
          ¿No se deja leer? Escribe el número de serie, las placas o el número de inventario
        </label>
        <div className="flex gap-2">
          <input id="codigo" className="entrada uppercase placeholder:normal-case" autoCapitalize="characters" autoCorrect="off" maxLength={60} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ej. ABC-123-D" />
          <button className="btn-primario shrink-0 px-3" aria-label="Buscar" disabled={buscando}>
            <Search className="size-4" />
          </button>
        </div>
      </form>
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
          </div>
        </div>
      )}
    </div>
  );
}
