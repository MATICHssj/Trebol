import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router';
import { Marco } from './componentes/Marco';
import { Cargando } from './componentes/ui';
import './index.css';
import { Agencias } from './paginas/Agencias';
import { Buscar } from './paginas/Buscar';
import { CarroDetalle } from './paginas/CarroDetalle';
import { CarroFormulario } from './paginas/CarroFormulario';
import { Cuenta } from './paginas/Cuenta';
import { Entrar, Registro } from './paginas/Acceso';
import { Instalar } from './paginas/Instalar';
import { Mas } from './paginas/Mas';
import { Resumen } from './paginas/Resumen';
import { Usuarios } from './paginas/Usuarios';
import { ProveedorSesion, useSesion } from './sesion';

const Escanear = lazy(() => import('./paginas/Escanear').then((m) => ({ default: m.Escanear })));
const Etiqueta = lazy(() => import('./paginas/Etiqueta').then((m) => ({ default: m.Etiqueta })));

/** Enlace corto que llevan los códigos QR: /c/:id */
function RedireccionQR() {
  const { id } = useParams();
  return <Navigate to={`/carros/${id}`} replace />;
}

function Aplicacion() {
  const { yo, cargando } = useSesion();
  if (cargando) return <Cargando texto="Abriendo Trébol…" />;

  if (!yo) {
    return (
      <Routes>
        <Route path="/registro" element={<Registro />} />
        <Route path="*" element={<Entrar />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/c/:id" element={<RedireccionQR />} />
      <Route path="/registro" element={<Navigate to="/" replace />} />
      <Route element={<Marco />}>
        <Route index element={<Buscar />} />
        <Route path="carros/nuevo" element={<CarroFormulario />} />
        <Route path="carros/:id" element={<CarroDetalle />} />
        <Route path="carros/:id/editar" element={<CarroFormulario />} />
        <Route path="carros/:id/etiqueta" element={<Suspense fallback={<Cargando />}><Etiqueta /></Suspense>} />
        <Route path="escanear" element={<Suspense fallback={<Cargando />}><Escanear /></Suspense>} />
        <Route path="resumen" element={<Resumen />} />
        <Route path="usuarios" element={<Usuarios />} />
        <Route path="agencias" element={<Agencias />} />
        <Route path="cuenta" element={<Cuenta />} />
        <Route path="instalar" element={<Instalar />} />
        <Route path="mas" element={<Mas />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <ProveedorSesion>
        <Aplicacion />
      </ProveedorSesion>
    </BrowserRouter>
  </StrictMode>,
);
