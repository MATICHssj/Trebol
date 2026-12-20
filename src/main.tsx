import { lazy, StrictMode, Suspense, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter, MemoryRouter, Navigate, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router';
import { Marco } from './componentes/Marco';
import { Cargando } from './componentes/ui';
import './index.css';
import { Buscar } from './paginas/Buscar';
import { CarroDetalle } from './paginas/CarroDetalle';
import { CarroFormulario } from './paginas/CarroFormulario';
import { Cuenta } from './paginas/Cuenta';
import { Entrar, Registro } from './paginas/Acceso';
import { Instalar, PantallaInstalar } from './paginas/Instalar';
import { Mas } from './paginas/Mas';
import { Inicio } from './paginas/Inicio';
import { Portada } from './paginas/Portada';
import { Movimientos } from './paginas/Movimientos';
import { UbicacionFormulario } from './paginas/UbicacionFormulario';
import { Ubicaciones } from './paginas/Ubicaciones';
import { Resumen } from './paginas/Resumen';
import { Promociones } from './paginas/Promociones';
import { Catalogo, FichaPublica } from './publico/Publico';
import { Usuarios } from './paginas/Usuarios';
import { AltasBajas } from './paginas/AltasBajas';
import { Persona } from './paginas/Persona';
import { Panel } from './paginas/Panel';
import { Permisos } from './paginas/Permisos';
import { Registro as RegistroActividad } from './paginas/Registro';
import { comoApp, DEMO, ponerServidorDemo, rutaEquipo, SITIO_CLIENTES, WEB } from './modo';
import { AvisoActualizacion } from './componentes/Actualizacion';
import { ProveedorApartado, useApartado } from './espacio';
import { ProveedorSesion, useSesion } from './sesion';
import { Recorrido } from './demo/Recorrido';
import { iniciarPendientes } from './pendientes';
import { GRUPO } from './grupo';

const Escanear = lazy(() => import('./paginas/Escanear').then((m) => ({ default: m.Escanear })));
const Etiqueta = lazy(() => import('./paginas/Etiqueta').then((m) => ({ default: m.Etiqueta })));
const Conteo = lazy(() => import('./paginas/Conteo').then((m) => ({ default: m.Conteo })));
const ResultadoConteo = lazy(() => import('./paginas/Conteo').then((m) => ({ default: m.ResultadoConteo })));
const CartelCatalogo = lazy(() => import('./paginas/Etiqueta').then((m) => ({ default: m.CartelCatalogo })));

/** Después de iniciar sesión desde una ficha pública, vuelve a donde iba. */
function DespuesDeEntrar() {
  const [p] = useSearchParams();
  const ir = p.get('ir');
  return <Navigate to={ir && ir.startsWith('/') ? ir : '/'} replace />;
}

/** Enlace corto que llevan los códigos QR: /c/:id */
function RedireccionQR() {
  const { id } = useParams();
  return <Navigate to={`/carros/${id}`} replace />;
}

/** /agencia/:id abre el panel de esa agencia (con todo, o solo nuevos/seminuevos con ?tipo=). "mia" es la agencia de quien entra. */
function IrAAgencia() {
  const { id = 'general' } = useParams();
  const [p] = useSearchParams();
  const { yo } = useSesion();
  const { cambiar } = useApartado();
  const navegar = useNavigate();
  const t = p.get('tipo');
  useEffect(() => {
    // Una agencia se abre con todo; "mi agencia" abre con la línea de la persona (gerente de nuevos → sus nuevos).
    const linea = t ?? (id === 'mia' ? yo?.area : null);
    cambiar({ agencia: id === 'mia' ? (yo?.agency_id ?? 'general') : id, tipo: linea === 'nuevo' || linea === 'seminuevo' ? linea : '' });
    navegar('/agencia', { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, t]);
  return <Cargando />;
}

/** Trébol Agencias: el sitio para clientes, solo con el catálogo y la ficha de cada auto (también la que abre el QR). */
function SitioClientes() {
  return (
    <Routes>
      <Route path="/" element={<Catalogo />} />
      <Route path="/catalogo" element={<Catalogo />} />
      <Route path="/catalogo/:id" element={<FichaPublica />} />
      <Route path="/c/:id" element={<FichaPublica />} />
      <Route path="*" element={<Catalogo />} />
    </Routes>
  );
}

function Aplicacion() {
  const { yo, cargando } = useSesion();
  if (cargando) return <Cargando texto={`Abriendo ${GRUPO.corto}…`} />;

  if (!yo) {
    return (
      <Routes>
        <Route path="/registro" element={<Registro />} />
        {/* Catálogo para clientes: no necesita cuenta. El QR de un carro abre su ficha pública. */}
        <Route path="/catalogo" element={<Catalogo />} />
        <Route path="/catalogo/:id" element={<FichaPublica />} />
        <Route path="/c/:id" element={<FichaPublica />} />
        {/* Instalar la app no pide entrar: se puede compartir el enlace */}
        <Route path="/instalar" element={<PantallaInstalar />} />
        <Route path="*" element={<Entrar />} />
      </Routes>
    );
  }

  return (
    <ProveedorApartado>
    <Routes>
      <Route path="/c/:id" element={<RedireccionQR />} />
      <Route path="/registro" element={<Navigate to="/" replace />} />
      <Route path="/entrar" element={<DespuesDeEntrar />} />
      <Route path="/catalogo" element={<Catalogo />} />
      <Route path="/catalogo/:id" element={<FichaPublica />} />
      <Route element={<Marco />}>
        <Route index element={<Portada />} />
        <Route path="buscar" element={<Buscar />} />
        <Route path="agencia" element={<Inicio />} />
        <Route path="agencia/:id" element={<IrAAgencia />} />
        <Route path="carros/nuevo" element={<CarroFormulario />} />
        <Route path="carros/:id" element={<CarroDetalle />} />
        <Route path="carros/:id/editar" element={<CarroFormulario />} />
        <Route path="carros/:id/etiqueta" element={<Suspense fallback={<Cargando />}><Etiqueta /></Suspense>} />
        <Route path="escanear" element={<Suspense fallback={<Cargando />}><Escanear /></Suspense>} />
        <Route path="movimientos" element={<Movimientos />} />
        <Route path="actividad" element={<RegistroActividad />} />
        <Route path="personas/:id" element={<Persona />} />
        <Route path="panel" element={<Panel />} />
        <Route path="permisos" element={<Permisos />} />
        <Route path="conteo" element={<Navigate to="/conteo/mia" replace />} />
        <Route path="conteo/ver/:id" element={<Suspense fallback={<Cargando />}><ResultadoConteo /></Suspense>} />
        <Route path="conteo/:id" element={<Suspense fallback={<Cargando />}><Conteo /></Suspense>} />
        <Route path="resumen" element={<Resumen />} />
        <Route path="personal" element={<Usuarios />} />
        <Route path="usuarios" element={<Navigate to="/personal" replace />} />
        <Route path="altas-bajas" element={<AltasBajas />} />
        <Route path="ubicaciones" element={<Ubicaciones />} />
        <Route path="ubicaciones/nueva" element={<UbicacionFormulario />} />
        <Route path="ubicaciones/:id/editar" element={<UbicacionFormulario />} />
        <Route path="agencias" element={<Navigate to="/ubicaciones" replace />} />
        <Route path="cuenta" element={<Cuenta />} />
        <Route path="instalar" element={<Instalar />} />
        <Route path="mas" element={<Mas />} />
        <Route path="promociones" element={<Promociones />} />
        <Route path="cartel-catalogo" element={<Suspense fallback={<Cargando />}><CartelCatalogo /></Suspense>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
    </ProveedorApartado>
  );
}

const raiz = createRoot(document.getElementById('root')!);
// En el APK (Capacitor) se usa el historial real para que funcione el botón «atrás» del teléfono.
const nativo = !!(window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
// La demo como artefacto no tiene dirección propia (MemoryRouter); la versión web beta sí (BrowserRouter bajo su ruta).
const Enrutador = nativo ? HashRouter : WEB ? BrowserRouter : DEMO ? MemoryRouter : BrowserRouter;
const basename = WEB ? import.meta.env.BASE_URL.replace(/\/$/, '') : undefined;

if (WEB && SITIO_CLIENTES) {
  // La app del equipo antes vivía en esta dirección: si alguien la tenía instalada (y con sesión), se le lleva a la nueva
  let teniaSesion = false;
  try {
    teniaSesion = !!localStorage.getItem('trebol.demo.token');
  } catch {
    /* sin almacenamiento */
  }
  if (comoApp() && teniaSesion) window.location.replace(rutaEquipo('/'));
} else if (WEB) {
  // Un enlace directo a la app del equipo llega como ?ir=/ruta (lo manda la página 404 del sitio): se restaura la ruta
  const ir = new URLSearchParams(window.location.search).get('ir');
  if (ir?.startsWith('/')) window.history.replaceState(null, '', `${basename}${ir}`);
}

function montar() {
  // Lo que se registró sin señal se envía solo al volver la conexión
  if (!SITIO_CLIENTES) iniciarPendientes();
  raiz.render(
    <StrictMode>
      <Enrutador basename={basename}>
        <ProveedorSesion>
          {SITIO_CLIENTES ? (
            <SitioClientes />
          ) : (
            <>
              <Aplicacion />
              <AvisoActualizacion />
              {DEMO && <Recorrido />}
            </>
          )}
        </ProveedorSesion>
      </Enrutador>
    </StrictMode>,
  );
}

// La condición se escribe literal para que el build normal no incluya el servidor de la demo.
if (import.meta.env.MODE === 'demo') {
  // En la demostración el servidor y la base de datos corren dentro del navegador.
  raiz.render(<Cargando texto={SITIO_CLIENTES ? 'Cargando autos…' : 'Preparando la demostración…'} />);
  import('./demo/servidor')
    .then((m) => m.iniciarServidorDemo())
    .then((s) => {
      ponerServidorDemo(s);
      montar();
    })
    .catch((e) => {
      console.error(e);
      raiz.render(<p style={{ padding: 24, fontFamily: 'sans-serif' }}>No se pudo iniciar la demostración en este navegador.</p>);
    });
} else {
  montar();
}
