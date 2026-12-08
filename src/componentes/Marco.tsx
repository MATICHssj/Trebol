import { BadgePercent, CarFront, ClipboardList, Sparkles, Download, House, LayoutDashboard, LogOut, Store, Map as IconoMapa, Menu, Plus, Route, ScanLine, Search, User, Users } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { DEMO, servidorDemo } from '../modo';
import { useSesion } from '../sesion';
import { HojasTrebol, Logo } from './Marca';
import { useConfirmar } from './ui';

export { Logo };

function Insignia({ n }: { n: number }) {
  if (!n) return null;
  return <span className="ml-auto rounded-full bg-red-500 px-1.5 py-0.5 text-[11px] leading-none font-bold text-white">{n}</span>;
}

function EnlaceLateral({ a, icono, children, extra }: { a: string; icono: ReactNode; children: ReactNode; extra?: ReactNode }) {
  return (
    <NavLink
      to={a}
      end={a === '/'}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
          isActive ? 'bg-white text-marca-900 shadow-sm' : 'text-white/80 hover:bg-white/10 hover:text-white'
        }`
      }
    >
      {icono}
      {children}
      {extra}
    </NavLink>
  );
}

function Pestana({ a, icono, children, punto }: { a: string; icono: ReactNode; children: ReactNode; punto?: boolean }) {
  return (
    <NavLink
      to={a}
      end={a === '/'}
      className={({ isActive }) =>
        `relative flex min-w-0 flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${isActive ? 'text-marca-800' : 'text-slate-500'}`
      }
    >
      {({ isActive }) => (
        <>
          <span className={`grid h-8 w-12 place-items-center rounded-full transition ${isActive ? 'bg-marca-100' : ''}`}>{icono}</span>
          {children}
          {punto && <span className="absolute top-1.5 right-[calc(50%-20px)] size-2.5 rounded-full bg-red-600 ring-2 ring-white" />}
        </>
      )}
    </NavLink>
  );
}

/** Barra de la demostración: quién eres, cambiar de persona y reiniciar los datos. */
function BarraDemo() {
  const { yo, salir } = useSesion();
  const navegar = useNavigate();
  const { preguntar, dialogo } = useConfirmar();
  const [reiniciando, setReiniciando] = useState(false);
  async function reiniciar() {
    if (!(await preguntar('Reiniciar la demostración', 'Se borran los cambios que hiciste y vuelven los datos de ejemplo.', 'Reiniciar', true))) return;
    setReiniciando(true);
    await servidorDemo()?.reiniciar();
    await salir();
    navegar('/');
  }
  return (
    <div className="no-imprimir flex flex-wrap items-center gap-x-3 gap-y-1 bg-marca-950 px-4 py-2 text-[13px] text-white md:px-8">
      {dialogo}
      <span className="rounded bg-trebol-500 px-1.5 py-0.5 text-[11px] font-bold">DEMO</span>
      <span className="text-white/75">
        Entraste como <b className="text-white">{yo?.name}</b>
      </span>
      <span className="ml-auto flex gap-3">
        <button onClick={() => salir().then(() => navegar('/'))} className="font-semibold underline-offset-2 hover:underline">
          Cambiar de persona
        </button>
        <button onClick={reiniciar} disabled={reiniciando} className="text-white/75 underline-offset-2 hover:text-white hover:underline">
          {reiniciando ? 'Reiniciando…' : 'Reiniciar datos'}
        </button>
      </span>
    </div>
  );
}

export function Marco() {
  const { yo, puede, salir } = useSesion();
  const ubicacion = useLocation();
  const pendientes = yo?.usuarios_pendientes ?? 0;
  const enImpresion = ubicacion.pathname.endsWith('/etiqueta');

  return (
    <div className="min-h-dvh md:flex">
      {/* Barra lateral (computadora) */}
      <aside className="no-imprimir sticky top-0 hidden h-dvh w-64 shrink-0 flex-col overflow-hidden bg-marca-900 p-4 md:flex">
        <svg viewBox="-50 -50 100 100" className="pointer-events-none absolute -right-16 -bottom-14 size-64 opacity-[0.07]" aria-hidden>
          <HojasTrebol color="#fff" />
        </svg>
        <div className="mb-6 px-1">
          <Logo claro />
        </div>
        <nav className="relative flex flex-col gap-1">
          <EnlaceLateral a="/" icono={<Sparkles className="size-[18px]" />}>
            Inicio
          </EnlaceLateral>
          <EnlaceLateral a="/buscar" icono={<CarFront className="size-[18px]" />}>
            Inventario
          </EnlaceLateral>
          <EnlaceLateral a="/agencia" icono={<House className="size-[18px]" />}>
            Mi agencia
          </EnlaceLateral>
          {puede('carros.agregar') && (
            <EnlaceLateral a="/carros/nuevo" icono={<Plus className="size-[18px]" />}>
              Agregar carro
            </EnlaceLateral>
          )}
          <EnlaceLateral a="/escanear" icono={<ScanLine className="size-[18px]" />}>
            Escanear QR
          </EnlaceLateral>
          <EnlaceLateral a="/ubicaciones" icono={<IconoMapa className="size-[18px]" />}>
            Agencias y talleres
          </EnlaceLateral>
          <EnlaceLateral a="/movimientos" icono={<Route className="size-[18px]" />}>
            Movimientos
          </EnlaceLateral>
          <EnlaceLateral a="/resumen" icono={<LayoutDashboard className="size-[18px]" />}>
            Resumen general
          </EnlaceLateral>
          <div className="my-3 border-t border-white/15" />
          <EnlaceLateral a="/catalogo" icono={<Store className="size-[18px]" />}>
            Catálogo para clientes
          </EnlaceLateral>
          {puede('catalogo.gestionar') && (
            <EnlaceLateral a="/promociones" icono={<BadgePercent className="size-[18px]" />}>
              Promociones
            </EnlaceLateral>
          )}
          {(puede('usuarios.gestionar') || puede('usuarios.agencia')) && (
            <EnlaceLateral a="/personal" icono={<Users className="size-[18px]" />} extra={<Insignia n={pendientes} />}>
              Personal
            </EnlaceLateral>
          )}
          {(puede('usuarios.gestionar') || puede('usuarios.agencia') || puede('carros.eliminar')) && (
            <EnlaceLateral a="/altas-bajas" icono={<ClipboardList className="size-[18px]" />}>
              Altas y bajas
            </EnlaceLateral>
          )}
          <EnlaceLateral a="/instalar" icono={<Download className="size-[18px]" />}>
            Instalar la app
          </EnlaceLateral>
          <EnlaceLateral a="/cuenta" icono={<User className="size-[18px]" />}>
            Mi cuenta
          </EnlaceLateral>
        </nav>
        <div className="relative mt-auto rounded-xl bg-white/10 p-3 text-white">
          <div className="truncate text-sm font-semibold">{yo?.name}</div>
          <div className="truncate text-xs text-white/70">{yo?.agency_name ?? 'Sin agencia asignada'}</div>
          <button onClick={salir} className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-white/80 hover:text-white">
            <LogOut className="size-3.5" /> Cerrar sesión
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {DEMO && <BarraDemo />}
        {/* Encabezado (celular) */}
        {!enImpresion && (
          <header className="no-imprimir pt-seguro sticky top-0 z-30 bg-marca-800 md:hidden">
            <div className="flex h-14 items-center justify-between px-4">
              <Logo chico claro />
              {!DEMO && <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase">Prueba</span>}
            </div>
          </header>
        )}

        <main className="mx-auto w-full max-w-5xl px-4 pt-4 pb-28 md:px-8 md:pt-8 md:pb-12">
          <Outlet />
        </main>

        {/* Pestañas inferiores (celular) */}
        <nav className="no-imprimir pb-seguro fixed inset-x-0 bottom-0 z-30 flex border-t border-slate-200 bg-white/95 backdrop-blur md:hidden">
          <Pestana a="/" icono={<Sparkles className="size-5" />}>
            Inicio
          </Pestana>
          <Pestana a="/buscar" icono={<CarFront className="size-5" />}>
            Inventario
          </Pestana>
          <Pestana a="/ubicaciones" icono={<IconoMapa className="size-5" />}>
            Mapa
          </Pestana>
          <Pestana a="/movimientos" icono={<Route className="size-5" />}>
            Movimientos
          </Pestana>
          <Pestana a="/mas" icono={<Menu className="size-5" />} punto={pendientes > 0}>
            Más
          </Pestana>
        </nav>
      </div>
    </div>
  );
}
