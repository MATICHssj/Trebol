import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router';
import type { Dano } from '../../shared/clientes';
import { api } from '../api';
import { TarjetaDano } from '../carro/Cuidado';
import { Cargando, Encabezado, MensajeError, Vacio } from '../componentes/ui';
import { useSesion } from '../sesion';
import { useDatos } from '../util';

/** Todo lo que falta por reparar en mis agencias. */
export function Danos() {
  const { puede } = useSesion();
  const { datos, error, cargando, recargar } = useDatos(() => api<Dano[]>('/danos'), [], 60_000);
  return (
    <div>
      <Encabezado titulo="Golpes y daños" subtitulo="Lo que falta por reparar en tus agencias, primero lo más grave. Se anotan desde la ficha de cada auto." />
      {error && <MensajeError texto={error} reintentar={() => recargar()} />}
      {cargando && !datos ? (
        <Cargando />
      ) : datos?.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {datos.map((d) => (
            <li key={d.id} className="tarjeta min-w-0 p-4">
              <Link to={`/carros/${d.car_id}`} className="mb-1 block truncate text-sm font-semibold text-marca-700 hover:underline">
                {[d.car_label, d.car_color, d.agency_name].filter(Boolean).join(' · ')}
              </Link>
              <TarjetaDano d={d} alCambiar={() => recargar(true)} puedeReparar={puede('carros.editar')} />
            </li>
          ))}
        </ul>
      ) : (
        !error && <Vacio icono={<ShieldAlert className="size-7" />} titulo="No hay daños por reparar" />
      )}
    </div>
  );
}
