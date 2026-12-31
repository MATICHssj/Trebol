import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Permiso } from '../shared/permisos';
import { motivoNoLinea } from '../shared/reglas';
import { apagarTelefono } from './avisos';
import { PASSWORD_DEMO, servidorDemo } from './modo';
import { alExpirarSesion, api, guardarToken, leerToken } from './api';

export interface Yo {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  permissions: Permiso[];
  agency_id: string | null;
  agency_name: string | null;
  /** Puesto: director, gerente_general, gerente, gerente_nuevos, gerente_seminuevos, valuador, vendedor o patio */
  role: string;
  /** Línea: 'nuevo', 'seminuevo' o null (las dos) */
  area: string | null;
  /** Agencias a las que pertenece */
  agencias: string[];
  usuarios_pendientes: number;
  /** Módulos que este grupo no usa (Configuración) */
  apagados: string[];
  /** Entró con una contraseña temporal: antes de seguir pone la suya */
  temp_until: string | null;
  /** Verificación en dos pasos: la tiene encendida, y si su grupo se la pide y le falta */
  dos_pasos: boolean;
  falta_dos_pasos: boolean;
}

interface Sesion {
  yo: Yo | null;
  cargando: boolean;
  /** «codigo»: la contraseña está bien y falta el código de su celular */
  entrar: (email: string, password: string, codigo?: string) => Promise<'listo' | 'codigo'>;
  /** Demostración: cambia de persona de un toque, con su código si lo usa */
  entrarDemo: (email: string) => Promise<void>;
  salir: () => Promise<void>;
  recargar: () => Promise<void>;
  puede: (p: Permiso) => boolean;
  /** El grupo usa ese módulo */
  usa: (modulo: string) => boolean;
  /** Tiene el permiso y el carro es de su línea (nuevos o seminuevos) */
  puedeCarro: (p: Permiso, condicion: string) => boolean;
}

const Ctx = createContext<Sesion | null>(null);

export function ProveedorSesion({ children }: { children: ReactNode }) {
  const [yo, setYo] = useState<Yo | null>(null);
  const [cargando, setCargando] = useState(true);

  const recargar = useCallback(async () => {
    if (!leerToken()) {
      setYo(null);
      setCargando(false);
      return;
    }
    try {
      setYo(await api<Yo>('/yo'));
    } catch (e) {
      if ((e as { status?: number }).status === 401 || (e as { status?: number }).status === 403) {
        guardarToken(null);
        setYo(null);
      }
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    alExpirarSesion(() => setYo(null));
    recargar();
  }, [recargar]);

  const entrar = useCallback(
    async (email: string, password: string, codigo?: string) => {
      const r = await api<{ token?: string }>('/auth/entrar', { body: { email, password, codigo } });
      if (!r.token) return 'codigo' as const;
      guardarToken(r.token);
      await recargar();
      return 'listo' as const;
    },
    [recargar],
  );
  const entrarDemo = useCallback(
    async (email: string) => {
      await entrar(email, PASSWORD_DEMO, (await servidorDemo()?.codigo(email)) ?? undefined);
    },
    [entrar],
  );

  const salir = useCallback(async () => {
    await apagarTelefono().catch(() => {});
    await api('/auth/salir', { method: 'POST' }).catch(() => {});
    guardarToken(null);
    setYo(null);
  }, []);

  const puede = useCallback((p: Permiso) => !!yo?.permissions.includes(p), [yo]);
  const usa = useCallback((m: string) => !yo?.apagados.includes(m), [yo]);
  const puedeCarro = useCallback((p: Permiso, condicion: string) => !!yo?.permissions.includes(p) && !motivoNoLinea(yo, condicion), [yo]);

  return <Ctx.Provider value={{ yo, cargando, entrar, entrarDemo, salir, recargar, puede, usa, puedeCarro }}>{children}</Ctx.Provider>;
}

export function useSesion(): Sesion {
  const s = useContext(Ctx);
  if (!s) throw new Error('useSesion fuera del proveedor');
  return s;
}
