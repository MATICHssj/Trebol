import type { AjustesPrivacidad } from '../../shared/clientes';
import { api } from '../api';
import { Logo } from '../componentes/Marca';
import { Cargando, MensajeError } from '../componentes/ui';
import { GRUPO } from '../grupo';
import { useDatos } from '../util';

/** Aviso de privacidad para los clientes. Se abre sin cuenta. */
export function Privacidad() {
  const { datos: p, error, cargando, recargar } = useDatos(() => api<AjustesPrivacidad | null>('/publico/privacidad'), []);
  return (
    <div className="min-h-dvh bg-fondo text-slate-800">
      <header className="pt-seguro bg-marca-900">
        <div className="mx-auto flex h-16 max-w-2xl items-center px-4">
          <Logo claro />
        </div>
      </header>
      <main className="mx-auto max-w-2xl space-y-4 px-4 py-6 leading-relaxed">
        <h1 className="text-2xl font-extrabold text-slate-900">Aviso de privacidad</h1>
        {cargando ? (
          <Cargando />
        ) : error ? (
          <MensajeError texto={error} reintentar={() => recargar()} />
        ) : !p ? (
          <p>{GRUPO.nombre} todavía no publica su aviso aquí. Pídelo en la agencia.</p>
        ) : (
          <>
            <p>
              <b>{p.responsable}</b>, con domicilio en {p.domicilio}, es responsable de cuidar los datos personales que nos das.
            </p>
            <Punto t="Qué datos guardamos">
              Tu nombre, tu teléfono, el auto que buscas, las citas, pruebas de manejo y cotizaciones que pediste. Si dejas un auto a cuenta, sus datos y fotos. Al recibir un auto, tu firma.
            </Punto>
            <Punto t="Para qué los usamos">Para atenderte, agendar tus citas, prepararte cotizaciones y avalúos, avisarte de autos como el que buscas, y vender y entregarte tu auto.</Punto>
            <Punto t="Con quién se comparten">Con las agencias de {GRUPO.nombre} que te atienden y con quien les da el servicio de esta aplicación, solo para operarla.</Punto>
            <Punto t="Tus derechos">
              Puedes pedir ver tus datos, corregirlos, que los borremos o que dejemos de usarlos. También puedes retirar tu permiso. Escribe o llama a <b>{p.contacto}</b>. Lo que la ley nos obliga a guardar, como los datos de una venta, se conserva el tiempo que ella marca.
            </Punto>
            <Punto t="Cambios">Si este aviso cambia, la versión nueva estará en esta misma página.</Punto>
          </>
        )}
      </main>
    </div>
  );
}

const Punto = ({ t, children }: { t: string; children: React.ReactNode }) => (
  <section>
    <h2 className="font-bold text-slate-900">{t}</h2>
    <p>{children}</p>
  </section>
);
