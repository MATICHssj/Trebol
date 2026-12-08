import { Building2, Download, LayoutDashboard, LogOut, Menu, Plus, Route, ScanLine, Search, User, Users } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { DEMO, servidorDemo } from '../modo';
import { useConfirmar } from './ui';
import { useSesion } from '../sesion';

function Trebol({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" rx="14" fill="#0f5132" />
      <g fill="#7ddc9f">
        <circle cx="25" cy="22" r="9" />
        <circle cx="39" cy="22" r="9" />
        <circle cx="25" cy="36" r="9" />
        <circle cx="39" cy="36" r="9" />
      </g>
      <path d="M32 40 C33 47 36 52 41 55" stroke="#7ddc9f" strokeWidth="4" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ chico }: { chico?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <Trebol className={chico ? 'size-8' : 'size-10'} />
      <div className="leading-tight">
        <div className={`font-extrabold tracking-tight text-marca-900 ${chico ? 'text-base' : 'text-lg'}`}>Trébol</div>
        <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Inventario de carros</div>
      </div>
    </div>
  );
}

function Insignia({ n }: { n: number }) {
  if (!n) return null;
  return <span className="ml-auto rounded-full bg-red-600 px-1.5 py-0.5 text-[11px] font-bold leading-none text-white">{n}</span>;
}

function EnlaceLateral({ a, icono, children, extra }: { a: string; icono: ReactNode; children: ReactNode; extra?: ReactNode }) {
  return (
    <NavLink
      to={a}
      end={a === '/'}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
          isActive ? 'bg-marca-800 text-white' : 'text-slate-700 hover:bg-slate-200/60'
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
    <div className="no-imprimir flex flex-wrap items-center gap-x-3 gap-y-1 bg-marca-900 px-4 py-2 text-[13px] text-white md:px-8">
      {dialogo}
      <span className="font-semibold">Demostración</span>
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
      <aside className="no-imprimir sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-slate-200 bg-white/70 p-4 md:flex">
        <div className="mb-6 px-1">
          <Logo />
        </div>
        <nav className="flex flex-col gap-1">
          <EnlaceLateral a="/" icono={<Search className="size-[18px]" />}>
            Buscar carros
          </EnlaceLateral>
          {puede('carros.agregar') && (
            <EnlaceLateral a="/carros/nuevo" icono={<Plus className="size-[18px]" />}>
              Agregar carro
            </EnlaceLateral>
          )}
          <EnlaceLateral a="/escanear" icono={<ScanLine className="size-[18px]" />}>
            Escanear QR
          </EnlaceLateral>
          <EnlaceLateral a="/movimientos" icono={<Route className="size-[18px]" />}>
            Movimientos
          </EnlaceLateral>
          <EnlaceLateral a="/resumen" icono={<LayoutDashboard className="size-[18px]" />}>
            Resumen
          </EnlaceLateral>
          <div className="my-3 border-t border-slate-200" />
          {puede('usuarios.gestionar') && (
            <EnlaceLateral a="/usuarios" icono={<Users className="size-[18px]" />} extra={<Insignia n={pendientes} />}>
              Usuarios y permisos
            </EnlaceLateral>
          )}
          <EnlaceLateral a="/agencias" icono={<Building2 className="size-[18px]" />}>
            Agencias
          </EnlaceLateral>
          <EnlaceLateral a="/instalar" icono={<Download className="size-[18px]" />}>
            Instalar la app
          </EnlaceLateral>
          <EnlaceLateral a="/cuenta" icono={<User className="size-[18px]" />}>
            Mi cuenta
          </EnlaceLateral>
        </nav>
        <div className="mt-auto rounded-xl bg-slate-100 p-3">
          <div className="truncate text-sm font-semibold text-slate-800">{yo?.name}</div>
          <div className="truncate text-xs text-slate-500">{yo?.agency_name ?? 'Sin agencia asignada'}</div>
          <button onClick={salir} className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-red-700">
            <LogOut className="size-3.5" /> Cerrar sesión
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {DEMO && <BarraDemo />}
        {/* Encabezado (celular) */}
        {!enImpresion && (
          <header className="no-imprimir pt-seguro sticky top-0 z-30 border-b border-slate-200/70 bg-fondo/90 backdrop-blur md:hidden">
            <div className="flex h-14 items-center justify-between px-4">
              <Logo chico />
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800">{DEMO ? 'Demo' : 'Prueba'}</span>
            </div>
          </header>
        )}

        <main className="mx-auto w-full max-w-5xl px-4 pt-4 pb-28 md:px-8 md:pt-8 md:pb-12">
          <Outlet />
        </main>

        {/* Pestañas inferiores (celular) */}
        <nav className="no-imprimir pb-seguro fixed inset-x-0 bottom-0 z-30 flex border-t border-slate-200 bg-white/95 backdrop-blur md:hidden">
          <Pestana a="/" icono={<Search className="size-5" />}>
            Buscar
          </Pestana>
          <Pestana a="/escanear" icono={<ScanLine className="size-5" />}>
            Escanear
          </Pestana>
          <Pestana a="/movimientos" icono={<Route className="size-5" />}>
            Movimientos
          </Pestana>
          <Pestana a="/resumen" icono={<LayoutDashboard className="size-5" />}>
            Resumen
          </Pestana>
          <Pestana a="/mas" icono={<Menu className="size-5" />} punto={pendientes > 0}>
            Más
          </Pestana>
        </nav>
      </div>
    </div>
  );
}
