import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Condicion } from '../shared/tipos';
import { CLAVE } from './grupo';
import { useSesion } from './sesion';

/** Apartado que la persona está viendo: todo el grupo o una agencia, y nuevos/seminuevos. */
export interface Apartado {
  agencia: 'general' | string;
  tipo: '' | Condicion;
}

interface CtxApartado extends Apartado {
  cambiar: (a: Partial<Apartado>) => void;
}

const Ctx = createContext<CtxApartado | null>(null);

function leer(clave: string): Partial<Apartado> {
  try {
    return JSON.parse(localStorage.getItem(clave) ?? '{}');
  } catch {
    return {};
  }
}

export function ProveedorApartado({ children }: { children: ReactNode }) {
  const { yo } = useSesion();
  const clave = `${CLAVE}.apartado.${yo?.id ?? 'nadie'}`;
  // Por omisión, cada quien ve su propia agencia (Dirección y el gerente general, todo el grupo)
  // y su línea si es de nuevos o de seminuevos.
  const deTodoElGrupo = yo?.role === 'director' || yo?.role === 'gerente_general';
  const inicial = (): Apartado => ({
    agencia: deTodoElGrupo ? 'general' : (yo?.agency_id ?? 'general'),
    tipo: yo?.area === 'nuevo' || yo?.area === 'seminuevo' ? yo.area : '',
    ...leer(clave),
  });
  const [ap, setAp] = useState<Apartado>(inicial);

  useEffect(() => {
    setAp(inicial());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);

  const cambiar = useCallback(
    (a: Partial<Apartado>) =>
      setAp((x) => {
        const n = { ...x, ...a };
        try {
          localStorage.setItem(clave, JSON.stringify(n));
        } catch {
          /* sin almacenamiento */
        }
        return n;
      }),
    [clave],
  );

  return <Ctx.Provider value={{ ...ap, cambiar }}>{children}</Ctx.Provider>;
}

export function useApartado(): CtxApartado {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApartado fuera del proveedor');
  return c;
}
