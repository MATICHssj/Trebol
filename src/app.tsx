// La app del personal. La carga src/main.tsx (quien escanea un QR sin cuenta no la descarga).
import { lazy, StrictMode, Suspense, useEffect } from 'react';
import type { Root } from 'react-dom/client';
import { BrowserRouter, HashRouter, MemoryRouter, Navigate, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router';
import { Marco } from './componentes/Marco';
import { Cargando } from './componentes/ui';
import { Buscar } from './paginas/Buscar';
import { CarroDetalle } from './paginas/CarroDetalle';
import { CarroFormulario } from './paginas/CarroFormulario';
import { Cuenta } from './paginas/Cuenta';
import { Entrar, PonerContrasena, PonerDosPasos, Registro } from './paginas/Acceso';
import { Instalar, PantallaInstalar } from './paginas/Instalar';
import { Mas } from './paginas/Mas';
import { Inicio } from './paginas/Inicio';
import { Mesa } from './paginas/Mesa';
import { Movimientos } from './paginas/Movimientos';
import { UbicacionFormulario } from './paginas/UbicacionFormulario';
import { Ubicaciones } from './paginas/Ubicaciones';
import { Resumen } from './paginas/Resumen';
import { FichaQR } from './publico/FichaQR';
import { Usuarios } from './paginas/Usuarios';
import { AltasBajas } from './paginas/AltasBajas';
import { Persona } from './paginas/Persona';
import { Panel } from './paginas/Panel';
import { AvaluoPagina, Avaluos } from './paginas/Avaluos';
import { Avisos } from './paginas/Avisos';
import { Citas } from './paginas/Citas';
import { CotizacionHoja, Cotizaciones } from './paginas/Cotizaciones';
import { Cotizar } from './paginas/Cotizar';
import { Guardias } from './paginas/Guardias';
import { Importar } from './paginas/Importar';
import { Llaves } from './paginas/Llaves';
import { Caseta } from './paginas/Caseta';
import { Configuracion } from './paginas/Configuracion';
import { Preparacion } from './paginas/Preparacion';
import { Resultados } from './paginas/Resultados';
import { Rotacion } from './paginas/Rotacion';
import { Ayuda } from './paginas/Ayuda';
import { Danos } from './paginas/Danos';
import { Datos } from './paginas/Datos';
import { Privacidad } from './paginas/Privacidad';
import { ProspectoPagina, Prospectos } from './paginas/Prospectos';
import { Solicitudes } from './paginas/Solicitudes';
import { Papeles } from './paginas/Papeles';
import { Taller } from './paginas/Taller';
import { Ventas } from './paginas/Ventas';
import { Permisos } from './paginas/Permisos';
import { Registro as RegistroActividad } from './paginas/Registro';
import { DEMO, WEB } from './modo';
import { AvisoActualizacion } from './componentes/Actualizacion';
import { ProveedorApartado, useApartado } from './espacio';
import { ProveedorSesion, useSesion } from './sesion';
import { Recorrido } from './demo/Recorrido';
import { iniciarPendientes } from './pendientes';
import { GRUPO } from './grupo';

const Escanear = lazy(() => import('./paginas/Escanear').then((m) => ({ default: m.Escanear })));
const Etiqueta = lazy(() => import('./paginas/Etiqueta').then((m) => ({ default: m.Etiqueta })));
const Conteo = lazy(() => import('./paginas/Conteo').then((m) => ({ default: m.Conteo })));
const EtiquetasLote = lazy(() => import('./paginas/EtiquetasLote').then((m) => ({ default: m.EtiquetasLote })));
const ResultadoConteo = lazy(() => import('./paginas/Conteo').then((m) => ({ default: m.ResultadoConteo })));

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

/** La página del QR, dentro de la app: la ve quien no ha entrado, o el personal que quiere revisar cómo se ve. */
function Ficha({ previa }: { previa?: boolean }) {
  const { id = '' } = useParams();
  const navegar = useNavigate();
  return (
    <>
      {previa && (
        <div className="sticky top-0 z-10 flex items-center justify-center gap-3 bg-slate-900 px-4 py-2 text-sm text-white">
          <span>Así la ve quien escanea el QR</span>
          <button className="font-semibold text-oro-300 underline underline-offset-2" onClick={() => (window.history.state?.idx === 0 ? navegar(`/carros/${id}`) : navegar(-1))}>
            Volver
          </button>
        </div>
      )}
      <FichaQR key={id} id={id} />
      {!previa && (
        <p className="bg-fondo pb-6 text-center text-xs text-slate-500">
          ¿Trabajas aquí?{' '}
          <button className="font-semibold text-marca-700 underline" onClick={() => navegar(`/entrar?ir=/carros/${id}`)}>
            Entra para ver todo de este auto
          </button>
        </p>
      )}
    </>
  );
}

function Aplicacion() {
  const { yo, cargando } = useSesion();
  if (cargando) return <Cargando texto={`Abriendo ${GRUPO.corto}…`} />;

  if (!yo) {
    return (
      <Routes>
        <Route path="/registro" element={<Registro />} />
        {/* Lo único que se ve sin cuenta: la ficha del auto que se escaneó */}
        <Route path="/c/:id" element={<Ficha />} />
        {/* Instalar la app no pide entrar: se puede compartir el enlace */}
        <Route path="/instalar" element={<PantallaInstalar />} />
        <Route path="/privacidad" element={<Privacidad />} />
        <Route path="*" element={<Entrar />} />
      </Routes>
    );
  }
  if (yo.temp_until) return <PonerContrasena />;
  if (yo.falta_dos_pasos) return <PonerDosPasos />;

  return (
    <ProveedorApartado>
    <Routes>
      <Route path="/c/:id" element={<RedireccionQR />} />
      <Route path="/registro" element={<Navigate to="/" replace />} />
      <Route path="/entrar" element={<DespuesDeEntrar />} />
      <Route path="/privacidad" element={<Privacidad />} />
      <Route path="/ficha/:id" element={<Ficha previa />} />
      <Route element={<Marco />}>
        <Route index element={<Mesa />} />
        <Route path="buscar" element={<Buscar />} />
        <Route path="agencia" element={<Inicio />} />
        <Route path="agencia/:id" element={<IrAAgencia />} />
        <Route path="carros/nuevo" element={<CarroFormulario />} />
        <Route path="carros/:id" element={<CarroDetalle />} />
        <Route path="carros/:id/editar" element={<CarroFormulario />} />
        <Route path="carros/:id/etiqueta" element={<Suspense fallback={<Cargando />}><Etiqueta /></Suspense>} />
        <Route path="carros/:id/cotizar" element={<Cotizar />} />
        <Route path="etiquetas" element={<Suspense fallback={<Cargando />}><EtiquetasLote /></Suspense>} />
        <Route path="importar" element={<Importar />} />
        <Route path="citas" element={<Citas />} />
        <Route path="cotizaciones" element={<Cotizaciones />} />
        <Route path="cotizaciones/:id" element={<CotizacionHoja />} />
        <Route path="avaluos" element={<Avaluos />} />
        <Route path="avaluos/:id" element={<AvaluoPagina />} />
        <Route path="prospectos" element={<Prospectos />} />
        <Route path="prospectos/:id" element={<ProspectoPagina />} />
        <Route path="solicitudes" element={<Solicitudes />} />
        <Route path="danos" element={<Danos />} />
        <Route path="datos" element={<Datos />} />
        <Route path="ayuda" element={<Ayuda />} />
        <Route path="taller" element={<Taller />} />
        <Route path="papeles" element={<Papeles />} />
        <Route path="llaves" element={<Llaves />} />
        <Route path="guardias" element={<Guardias />} />
        <Route path="caseta" element={<Caseta />} />
        <Route path="preparacion" element={<Preparacion />} />
        <Route path="rotacion" element={<Rotacion />} />
        <Route path="resultados" element={<Resultados />} />
        <Route path="configuracion" element={<Configuracion />} />
        <Route path="ventas" element={<Ventas />} />
        <Route path="avisos" element={<Avisos />} />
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
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
    </ProveedorApartado>
  );
}

// En el APK (Capacitor) se usa el historial real para que funcione el botón «atrás» del teléfono.
const nativo = !!(window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
// La demo en un archivo no tiene dirección propia (MemoryRouter); la versión web beta sí (BrowserRouter bajo su ruta).
const Enrutador = nativo ? HashRouter : WEB ? BrowserRouter : DEMO ? MemoryRouter : BrowserRouter;
const basename = WEB ? import.meta.env.BASE_URL.replace(/\/$/, '') : undefined;

export function montarApp(raiz: Root) {
  // Lo que se registró sin señal se envía solo al volver la conexión
  iniciarPendientes();
  raiz.render(
    <StrictMode>
      <Enrutador basename={basename}>
        <ProveedorSesion>
          <Aplicacion />
          <AvisoActualizacion />
          {DEMO && <Recorrido />}
        </ProveedorSesion>
      </Enrutador>
    </StrictMode>,
  );
}
