import { Download, FileSpreadsheet, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import type { CierreMes } from '../../shared/datos';
import { api } from '../api';
import { diaMx } from '../apoyo';
import { fecha, useDatos } from '../util';
import { Cargando, MensajeError } from './ui';

const MES = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', month: 'long', year: 'numeric' });
export const nombreDelMes = (m: string) => MES.format(new Date(`${m}-15T12:00:00Z`)).replace(/^./, (x) => x.toUpperCase());

/** El Excel de cada mes cerrado. */
export function HojasMes({ limite = 12 }: { limite?: number }) {
  const { datos, error, cargando } = useDatos(() => api<{ mes: string; hecho_at: string }[]>('/ventas/cierres'), []);
  const [bajando, setBajando] = useState<string | null>(null);
  const [mal, setMal] = useState<string | null>(null);
  async function bajar(mes: string) {
    setBajando(mes);
    setMal(null);
    try {
      const [c, { exportarCierre }] = await Promise.all([api<CierreMes>(`/ventas/cierres/${mes}`), import('../exportar')]);
      await exportarCierre(c);
    } catch (e) {
      setMal((e as Error).message);
    } finally {
      setBajando(null);
    }
  }
  if (cargando && !datos) return <Cargando />;
  if (error) return <MensajeError texto={error} />;
  return (
    <>
      {mal && <MensajeError texto={mal} />}
      {!datos?.length && <p className="text-sm text-slate-600">La primera hoja se hace el día 1 del próximo mes.</p>}
      <ul className="divide-y divide-slate-100">
        {datos?.slice(0, limite).map((x) => (
          <li key={x.mes} className="flex items-center gap-3 py-2.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-exito-50 text-exito-700">
              <FileSpreadsheet className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <b className="block text-slate-900">{nombreDelMes(x.mes)}</b>
              <span className="block text-xs text-slate-500">Se hizo el {fecha(x.hecho_at)}</span>
            </span>
            <button className="btn-secundario shrink-0 px-3" disabled={!!bajando} onClick={() => bajar(x.mes)} aria-label={`Bajar ${nombreDelMes(x.mes)}`}>
              {bajando === x.mes ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />} Excel
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
/** Cuándo se hace la siguiente. */
export const proximaHoja = () => {
  const [a, m] = diaMx().split('-').map(Number);
  return new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', day: 'numeric', month: 'long' }).format(new Date(Date.UTC(a, m, 1, 12)));
};
