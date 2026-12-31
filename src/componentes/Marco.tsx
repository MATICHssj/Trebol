import { CLIENTE } from '../grupo';
import { ChevronDown, LayoutDashboard, LayoutGrid, LogOut, Menu, WifiOff } from 'lucide-react';
import { nombreRol } from '../../shared/roles';
import { USUARIOS_DEMO } from '../demo/datos';
import { useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { DEMO, PASSWORD_DEMO, servidorDemo } from '../modo';
import { BannerInstalar } from '../paginas/Instalar';
import { useSesion } from '../sesion';
import { useAvisos, useConsultaAvisos } from '../avisos';
import { GRUPOS, menuDe, pestanasDe, seccionesDe, type Seccion } from '../secciones';
import { AvisoNuevo, Campana } from './Avisos';
import { BotonNuevo, BuscadorGeneral, useMenu } from './BarraTrabajo';
import { Emblema, Logo } from './Marca';
import { useConfirmar } from './ui';
import { empezarRecorrido } from '../demo/Recorrido';
import { simularSinSenal } from '../api';
import { useSinSenal, vaciarPendientes } from '../pendientes';
import { AvisoPendientes } from './SinSenal';

export { Logo };

function Insignia({ n }: { n: number }) {
  if (!n) return null;
  return <span className="ml-auto rounded-full bg-red-500 px-1.5 py-0.5 text-[11px] leading-none font-bold text-white">{n}</span>;
}

function EnlaceLateral({ a, icono, children, extra, activoEn }: { a: string; icono: ReactNode; children: ReactNode; extra?: ReactNode; activoEn?: string }) {
  // activoEn: también se marca en esa sección (p. ej. «Mi agencia» lleva a /agencia/mia y se queda marcado en /agencia)
  const { pathname, search } = useLocation();
  const [ruta, consulta = ''] = a.split('?');
  // «Por entregar» es el inventario con un filtro: solo se marca el que corresponde
  const conFiltro = pathname === ruta && search.includes('estado=por_entregar') && ruta === '/buscar';
  const marcado = (isActive: boolean) => (activoEn ? pathname.startsWith(activoEn) : ruta === '/buscar' ? isActive && conFiltro === !!consulta : isActive);
  return (
    <NavLink
      to={a}
      end={a === '/'}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
          marcado(isActive) ? 'bg-white text-marca-900 shadow-sm' : 'text-white/80 hover:bg-white/10 hover:text-white'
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
  const { yo, salir, entrar } = useSesion();
  const navegar = useNavigate();
  const { preguntar, dialogo } = useConfirmar();
  const [ocupado, setOcupado] = useState(false);
  const { caja, abierto, setAbierto } = useMenu<HTMLDivElement>();
  const sinSenal = useSinSenal();
  async function reiniciar() {
    setAbierto(false);
    if (!(await preguntar('Reiniciar la demostración', 'Se borran los cambios que hiciste y vuelven los datos de ejemplo.', 'Reiniciar', true))) return;
    setOcupado(true);
    simularSinSenal(false);
    vaciarPendientes();
    await servidorDemo()?.reiniciar();
    await salir();
    navegar('/');
  }
  async function verComo(email: string) {
    setOcupado(true);
    try {
      await entrar(email, PASSWORD_DEMO);
      navegar('/');
    } finally {
      setOcupado(false);
    }
  }
  return (
    <div className="no-imprimir flex items-center gap-x-3 bg-marca-950 px-4 py-1.5 text-[13px] text-white md:px-6">
      {dialogo}
      <span className="min-w-0 flex-1 leading-tight text-white/75 md:flex-none">
        Datos de ejemplo{CLIENTE.aviso && ' · Propuesta, no es un sitio oficial'}
      </span>
      <span className="flex shrink-0 items-center gap-2 md:ml-auto">
        {sinSenal && (
          <button type="button" onClick={() => simularSinSenal(false)} className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-2.5 py-1 font-semibold text-marca-950">
            <WifiOff className="size-3.5" /> Sin señal (simulado)
          </button>
        )}
        <label className="hidden items-center gap-2 text-white/75 md:flex">
          Ver como
          <select className="max-w-72 rounded-lg bg-white/10 px-2 py-1 font-semibold text-white [&>option]:text-slate-900" value={yo?.email} disabled={ocupado} onChange={(e) => verComo(e.target.value)}>
            {USUARIOS_DEMO.filter((u) => u.status === 'activo').map((u) => (
              <option key={u.email} value={u.email}>
                {u.name}: {u.puesto}
              </option>
            ))}
            {!USUARIOS_DEMO.some((u) => u.email === yo?.email) && <option value={yo?.email}>{yo?.name}</option>}
          </select>
        </label>
        <span className="relative" ref={caja}>
          <button type="button" aria-expanded={abierto} aria-haspopup="menu" onClick={() => setAbierto(!abierto)} className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 font-semibold hover:bg-white/20">
            Demo <ChevronDown className="size-3.5" />
          </button>
          {abierto && (
            <span role="menu" className="absolute right-0 z-50 mt-1 block w-56 overflow-hidden rounded-xl bg-white py-1 text-sm text-slate-800 shadow-xl ring-1 ring-slate-200 [&>button]:block [&>button]:w-full [&>button]:px-4 [&>button]:py-2.5 [&>button]:text-left [&>button:hover]:bg-slate-50">
              <button role="menuitem" onClick={() => (setAbierto(false), empezarRecorrido())}>Recorrido guiado</button>
              <button role="menuitem" onClick={() => salir().then(() => navegar('/'))}>Cambiar de persona</button>
              <button role="menuitem" onClick={() => (setAbierto(false), simularSinSenal(!sinSenal))}>{sinSenal ? 'Volver a tener señal' : 'Simular sin señal'}</button>
              <button role="menuitem" onClick={reiniciar} disabled={ocupado}>Reiniciar datos</button>
            </span>
          )}
        </span>
      </span>
    </div>
  );
}

const TODO_ABIERTO = 'menu.todo';

export function Marco() {
  const { yo, salir } = useSesion();
  const { sin_leer } = useAvisos();
  useConsultaAvisos(yo?.id);
  const { pathname, search } = useLocation();
  const pendientes = yo?.usuarios_pendientes ?? 0;
  const enImpresion = pathname.endsWith('/etiqueta');
  const menu = menuDe(yo);
  const otras = seccionesDe(yo).filter((x) => !menu.includes(x));
  // Se abre solo cuando la pantalla actual está ahí adentro
  const aqui = `${pathname}${search}`;
  const actualEsOtra = otras.some((x) => (x.activoEn ? pathname.startsWith(x.activoEn) : x.a === aqui || x.a === pathname));
  const [todo, setTodo] = useState(() => localStorage.getItem(TODO_ABIERTO) === '1');
  const verTodo = todo || actualEsOtra;
  const extra = (a: string) => (a === '/personal' ? <Insignia n={pendientes} /> : a === '/avisos' ? <Insignia n={sin_leer} /> : undefined);
  const enlace = (x: Seccion) => (
    <EnlaceLateral key={x.a} a={x.a} activoEn={x.activoEn} icono={<x.icono className="size-[18px] shrink-0" />} extra={extra(x.a)}>
      {x.nombre}
    </EnlaceLateral>
  );
  const ancho = ['/', '/prospectos', '/ventas'].includes(pathname) ? 'max-w-[1400px]' : 'max-w-5xl';

  return (
    <div className="min-h-dvh md:flex">
      {/* Barra lateral (computadora) */}
      <aside className="no-imprimir sticky top-0 hidden h-dvh w-60 shrink-0 flex-col overflow-hidden bg-marca-900 p-4 md:flex">
        <svg viewBox="-50 -50 100 100" className="pointer-events-none absolute -right-16 -bottom-14 size-64 opacity-[0.07]" aria-hidden>
          <Emblema color="#fff" />
        </svg>
        <div className="mb-5 px-1">
          <Logo claro />
        </div>
        <nav aria-label="Menú" className="relative -mx-2 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2 pb-3 [scrollbar-color:rgba(255,255,255,.25)_transparent] [scrollbar-width:thin]">
          <EnlaceLateral a="/" icono={<LayoutDashboard className="size-[18px]" />}>
            Mi panel
          </EnlaceLateral>
          {menu.map(enlace)}
          {otras.length > 0 && (
            <button
              type="button"
              aria-expanded={verTodo}
              className="mt-3 flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-white/80 hover:bg-white/10 hover:text-white"
              onClick={() => {
                localStorage.setItem(TODO_ABIERTO, todo ? '0' : '1');
                setTodo(!todo);
              }}
            >
              <LayoutGrid className="size-[18px]" /> Más herramientas <ChevronDown className={`ml-auto size-4 transition ${verTodo ? 'rotate-180' : ''}`} />
            </button>
          )}
          {verTodo &&
            GRUPOS.map((g) => {
              const lista = otras.filter((x) => x.grupo === g.clave);
              if (!lista.length) return null;
              return (
                <div key={g.clave} className="mt-2 flex flex-col gap-0.5">
                  <div className="px-3 pb-1 text-xs font-semibold text-white/60">{g.nombre}</div>
                  {lista.map(enlace)}
                </div>
              );
            })}
        </nav>
        <div className="relative rounded-xl bg-white/10 p-3 text-white">
          <NavLink to={yo ? `/personas/${yo.id}` : '/cuenta'} className="block truncate text-sm font-semibold hover:underline">
            {yo?.name}
          </NavLink>
          <div className="truncate text-xs text-white/75">{nombreRol(yo?.role)}</div>
          <div className="truncate text-xs text-white/75">{yo?.agency_name ?? 'Sin agencia asignada'}</div>
          <button onClick={salir} className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-white/85 hover:text-white">
            <LogOut className="size-3.5" /> Cerrar sesión
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Encabezado (celular) */}
        {!enImpresion && (
          <header className="no-imprimir pt-seguro sticky top-0 z-30 bg-marca-800 md:hidden">
            <div className="flex h-14 items-center justify-between px-4">
              <Logo chico claro />
              <Campana className="-mr-2" />
            </div>
          </header>
        )}
        {DEMO && <BarraDemo />}
        {/* Buscar y crear desde cualquier pantalla (computadora) */}
        <div className="no-imprimir sticky top-0 z-30 hidden items-center gap-3 border-b border-slate-200 bg-white px-8 py-2.5 md:flex">
          <BuscadorGeneral key={yo?.id} />
          <BotonNuevo />
          <Campana className="shrink-0 text-slate-700! hover:bg-slate-100!" />
        </div>
        <AvisoNuevo />
        <BannerInstalar />
        <AvisoPendientes />

        {/* Al cambiar de persona (demo) se vuelve a abrir la pantalla con sus datos y permisos */}
        <main key={yo?.id} className={`mx-auto w-full ${ancho} px-4 pt-4 pb-28 md:px-8 md:pt-6 md:pb-12`}>
          <Outlet />
        </main>

        {/* Pestañas inferiores (celular) */}
        <nav aria-label="Pestañas" className="no-imprimir pb-seguro fixed inset-x-0 bottom-0 z-30 flex border-t border-slate-200 bg-white/95 backdrop-blur md:hidden">
          <Pestana a="/" icono={<LayoutDashboard className="size-5" />}>
            Mi panel
          </Pestana>
          {pestanasDe(yo).map((x) => (
            <Pestana key={x.a} a={x.a} icono={<x.icono className="size-5" />}>
              {x.corto ?? x.nombre}
            </Pestana>
          ))}
          <Pestana a="/mas" icono={<Menu className="size-5" />} punto={pendientes > 0}>
            Más
          </Pestana>
        </nav>
      </div>
    </div>
  );
}
