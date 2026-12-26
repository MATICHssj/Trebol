import { useEffect, useState } from 'react';
import type { Agencia } from '../shared/tipos';
import { api } from './api';

let cacheAgencias: Agencia[] | null = null;
const oyentes = new Set<(a: Agencia[]) => void>();

export async function refrescarAgencias(): Promise<Agencia[]> {
  cacheAgencias = await api<Agencia[]>('/agencias');
  oyentes.forEach((fn) => fn(cacheAgencias!));
  return cacheAgencias;
}

/** Lista de agencias compartida por toda la app. */
export function useAgencias(soloActivas = true): Agencia[] {
  const [lista, setLista] = useState<Agencia[]>(cacheAgencias ?? []);
  useEffect(() => {
    oyentes.add(setLista);
    if (!cacheAgencias) refrescarAgencias().catch(() => {});
    return () => {
      oyentes.delete(setLista);
    };
  }, []);
  return soloActivas ? lista.filter((a) => a.active) : lista;
}

export interface Persona {
  id: string;
  name: string;
  agency_name: string | null;
  role: string;
  agency_id: string | null;
  /** Ids de sus agencias, separados por comas */
  agencias: string | null;
}

/** ¿Trabaja en esa agencia? */
export const esDeAgencia = (p: Persona, agencia: string) => p.agency_id === agencia || (p.agencias ?? '').split(',').includes(agencia);

export function useDirectorio(): Persona[] {
  const [lista, setLista] = useState<Persona[]>([]);
  useEffect(() => {
    api<Persona[]>('/usuarios/directorio').then(setLista).catch(() => {});
  }, []);
  return lista;
}
