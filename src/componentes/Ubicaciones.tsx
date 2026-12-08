import { Building2, MapPin, Warehouse, Wrench } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { TIPOS_UBICACION, type TipoUbicacion } from '../../shared/mapas';
import type { Agencia } from '../../shared/tipos';
import type { PropsMapa } from '../mapa/Mapa';
import { IconoTrebol } from './Marca';

const MapaDiferido = lazy(() => import('../mapa/Mapa'));

/** Mapa que se carga solo cuando se necesita. */
export function MapaUbicaciones(props: PropsMapa) {
  return (
    <Suspense fallback={<div className={`animate-pulse rounded-2xl bg-slate-200/70 ${props.className ?? 'h-80'}`} />}>
      <MapaDiferido {...props} />
    </Suspense>
  );
}

/** Opciones de un <select> de ubicaciones, agrupadas por tipo. */
export function OpcionesUbicacion({ lista, excluir }: { lista: Agencia[]; excluir?: string | null }) {
  return (
    <>
      {TIPOS_UBICACION.map((t) => {
        const deTipo = lista.filter((a) => a.kind === t.valor && a.id !== excluir);
        if (!deTipo.length) return null;
        return (
          <optgroup key={t.valor} label={t.plural}>
            {deTipo.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </optgroup>
        );
      })}
    </>
  );
}

export function IconoUbicacion({ tipo, className = 'size-4' }: { tipo: TipoUbicacion | null | undefined; className?: string }) {
  if (tipo === 'agencia') return <IconoTrebol className={className} fondo="transparent" hojas="currentColor" />;
  if (tipo === 'taller') return <Wrench className={className} />;
  if (tipo === 'bodega') return <Warehouse className={className} />;
  if (tipo === 'otro') return <MapPin className={className} />;
  return <Building2 className={className} />;
}

export const nombreTipo = (t: TipoUbicacion | null | undefined) => TIPOS_UBICACION.find((x) => x.valor === t)?.nombre ?? 'Lugar';

export const COLOR_TIPO: Record<TipoUbicacion, string> = {
  agencia: 'bg-marca-700 text-white',
  taller: 'bg-orange-600 text-white',
  bodega: 'bg-slate-600 text-white',
  otro: 'bg-violet-600 text-white',
};
