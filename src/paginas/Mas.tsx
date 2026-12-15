import { BadgePercent, ChevronRight, ShieldCheck, ClipboardList, Download, FileSpreadsheet, History, House, LayoutDashboard, ListChecks, QrCode, Store, LoaderCircle, LogOut, Map as IconoMapa, Plus, ScanLine, User, Users } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Encabezado, MensajeError } from '../componentes/ui';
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
      <Encabezado titulo={yo?.name ?? 'Más'} subtitulo={yo?.agency_name ?? 'Sin agencia asignada'} />
      {(puede('usuarios.gestionar') || puede('usuarios.agencia') || puede('agencias.gestionar')) && (
        <div className="tarjeta overflow-hidden">
          <Fila a="/panel" icono={<ShieldCheck className="size-[18px]" />} extra={pendientes > 0 && <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">{pendientes}</span>}>
            Panel de administración
          </Fila>
        </div>
      )}
      <div className="tarjeta divide-y divide-slate-100 overflow-hidden">
        <Fila a="/agencia/mia" icono={<House className="size-[18px]" />}>
          Mi agencia
        </Fila>
        {puede('carros.mover') && (
          <Fila a="/conteo/mia" icono={<ListChecks className="size-[18px]" />}>
            Conteo de patio
          </Fila>
        )}
        <Fila a="/actividad" icono={<History className="size-[18px]" />}>
          Registro de actividad
        </Fila>
        {puede('carros.agregar') && (
          <Fila a="/carros/nuevo" icono={<Plus className="size-[18px]" />}>
            Agregar carro
          </Fila>
        )}
        {puede('exportar') && (
          <Fila onClick={exportar} icono={exportando ? <LoaderCircle className="size-[18px] animate-spin" /> : <FileSpreadsheet className="size-[18px]" />}>
            Exportar inventario a Excel
          </Fila>
        )}
        {(puede('usuarios.gestionar') || puede('usuarios.agencia')) && (
          <Fila
            a="/personal"
            icono={<Users className="size-[18px]" />}
            extra={pendientes > 0 && <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">{pendientes}</span>}
          >
            Personal
          </Fila>
        )}
        {(puede('usuarios.gestionar') || puede('usuarios.agencia') || puede('carros.eliminar')) && (
          <Fila a="/altas-bajas" icono={<ClipboardList className="size-[18px]" />}>
            Altas y bajas
          </Fila>
        )}
        <Fila a="/catalogo" icono={<Store className="size-[18px]" />}>
          Catálogo para clientes
        </Fila>
        {puede('catalogo.gestionar') && (
          <Fila a="/promociones" icono={<BadgePercent className="size-[18px]" />}>
            Promociones
          </Fila>
        )}
        <Fila a="/permisos" icono={<ShieldCheck className="size-[18px]" />}>
          ¿Quién puede hacer qué?
        </Fila>
        <Fila a="/cartel-catalogo" icono={<QrCode className="size-[18px]" />}>
          Cartel con QR del catálogo
        </Fila>
        <Fila a="/resumen" icono={<LayoutDashboard className="size-[18px]" />}>
          Resumen general
        </Fila>
        <Fila a="/ubicaciones" icono={<IconoMapa className="size-[18px]" />}>
          Agencias y talleres
        </Fila>
        <Fila a="/escanear" icono={<ScanLine className="size-[18px]" />}>
          Escanear código QR
        </Fila>
      </div>
      {error && <MensajeError texto={error} />}
      <div className="tarjeta divide-y divide-slate-100 overflow-hidden">
        <Fila a={yo ? `/personas/${yo.id}` : '/cuenta'} icono={<User className="size-[18px]" />}>
          Mi ficha y lo que he hecho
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
