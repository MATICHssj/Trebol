import { createRoot } from 'react-dom/client';
import { leerToken } from './api';
import './index.css';
import { DEMO, ponerServidorDemo, WEB } from './modo';
import { traeFicha } from './publico/enlaces';

const raiz = createRoot(document.getElementById('root')!);

/**
 * Auto que abrió un código QR (/c/<id>), si quien lo escaneó no es del personal. Con sesión iniciada se abre la app,
 * que lleva a la ficha interna. En la demo solo si el enlace trae los datos del auto (no hay servidor a quién pedirlos).
 */
function autoEscaneado(): string | null {
  if (DEMO && !WEB) return null;
  const ruta = window.location.pathname.slice(import.meta.env.BASE_URL.length - 1);
  const id = /^\/c\/([a-z0-9]{7,32})\/?$/i.exec(ruta)?.[1];
  return id && !leerToken() && (!DEMO || traeFicha(window.location.hash)) ? id : null;
}

async function abrir() {
  const auto = autoEscaneado();
  if (auto) return (await import('./publico/entrada')).montarFicha(raiz, auto);
  // La condición se escribe literal para que el build normal no incluya el servidor de la demo.
  if (import.meta.env.MODE === 'demo') {
    // En la demostración el servidor y la base de datos corren dentro del navegador.
    raiz.render(<p style={{ padding: 32, textAlign: 'center' }}>Preparando la demostración…</p>);
    ponerServidorDemo(await (await import('./demo/servidor')).iniciarServidorDemo());
  }
  (await import('./app')).montarApp(raiz);
}

abrir().catch((e) => {
  console.error(e);
  raiz.render(
    <div style={{ padding: 32, textAlign: 'center' }}>
      <p>No se pudo abrir la página. Revisa tu conexión e intenta de nuevo.</p>
      <button className="btn-primario mt-4" onClick={() => window.location.reload()}>
        Intentar de nuevo
      </button>
    </div>,
  );
});
