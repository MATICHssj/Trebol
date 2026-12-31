import { Bell, ChevronRight, Download, FileSpreadsheet, LoaderCircle, LogOut, User } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { nombreRol } from '../../shared/roles';
import { Encabezado, MensajeError } from '../componentes/ui';
import { GRUPOS, seccionesDe } from '../secciones';
import { useSesion } from '../sesion';
import { Version } from './Instalar';

function Fila({ a, icono, children, extra, onClick }: { a?: string; icono: ReactNode; children: ReactNode; extra?: ReactNode; onClick?: () => void }) {
  const contenido = (
    <>
      <span className="grid size-9 place-items-center rounded-xl bg-slate-100 text-slate-700">{icono}</span>
      <span className="flex-1 text-[15px] font-medium text-slate-900">{children}</span>
      {extra}
      <ChevronRight className="size-4 text-slate-400" />
    </>
  );
  const clase = 'flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50';
  return a ? (
    <Link to={a} className={clase}>
      {contenido}
    </Link>
  ) : (
    <button onClick={onClick} className={clase}>
      {contenido}
    </button>
  );
}

export function Mas() {
  const { yo, puede, salir } = useSesion();
  const [exportando, setExportando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pendientes = yo?.usuarios_pendientes ?? 0;

  async function exportar() {
    setExportando(true);
    setError(null);
    try {
      const { exportarExcel } = await import('../exportar');
      await exportarExcel();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setExportando(false);
    }
  }

  return (
    <div className="space-y-4">
      <Encabezado titulo={yo?.name ?? 'Más'} subtitulo={[nombreRol(yo?.role), yo?.agency_name ?? 'Sin agencia asignada'].join(' · ')} />
      {GRUPOS.filter((g) => g.clave !== 'cuenta').map((g) => {
        const lista = seccionesDe(yo).filter((x) => x.grupo === g.clave);
        if (!lista.length) return null;
        return (
          <section key={g.clave}>
            <h2 className="mb-1.5 px-1 text-sm font-semibold text-slate-600">{g.nombre}</h2>
            <div className="tarjeta divide-y divide-slate-100 overflow-hidden">
              {lista.map((x) => (
                <Fila
                  key={x.a}
                  a={x.a}
                  icono={<x.icono className="size-[18px]" />}
                  extra={x.a === '/personal' && pendientes > 0 && <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">{pendientes}</span>}
                >
                  {x.nombre}
                </Fila>
              ))}
              {g.clave === 'control' && puede('exportar') && (
                <Fila onClick={exportar} icono={exportando ? <LoaderCircle className="size-[18px] animate-spin" /> : <FileSpreadsheet className="size-[18px]" />}>
                  Exportar inventario a Excel
                </Fila>
              )}
            </div>
          </section>
        );
      })}
      {error && <MensajeError texto={error} />}
      <div className="tarjeta divide-y divide-slate-100 overflow-hidden">
        <Fila a={yo ? `/personas/${yo.id}` : '/cuenta'} icono={<User className="size-[18px]" />}>
          Mi ficha y lo que he hecho
        </Fila>
        <Fila a="/avisos" icono={<Bell className="size-[18px]" />}>
          Avisos
        </Fila>
        <Fila a="/cuenta" icono={<User className="size-[18px]" />}>
          Mi cuenta y contraseña
        </Fila>
        <Fila a="/instalar" icono={<Download className="size-[18px]" />}>
          Instalar la app
        </Fila>
        <Fila onClick={salir} icono={<LogOut className="size-[18px]" />}>
          Cerrar sesión
        </Fila>
      </div>
      <Version />
    </div>
  );
}
