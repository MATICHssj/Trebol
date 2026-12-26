import { ChevronRight, FileCheck2 } from 'lucide-react';
import { useState } from 'react';
import { diasEntre, PAPELES } from '../../shared/operacion';
import type { PapelPorArreglar } from '../../shared/tipos';
import { api } from '../api';
import { diaMx, Pestanas } from '../apoyo';
import { InsigniaPapel, ModalPapel } from '../carro/Secciones';
import { Cargando, Encabezado, FotoCarro, MensajeError, Vacio } from '../componentes/ui';
import { Link } from 'react-router';
import { useDatos } from '../util';

/** Papeles que faltan o están por vencer, de los autos de mis agencias. */
export function Papeles() {
  const [ver, setVer] = useState<'vencen' | 'faltan'>('vencen');
  const [editando, setEditando] = useState<PapelPorArreglar | null>(null);
  const { datos, error, cargando, recargar } = useDatos(() => api<PapelPorArreglar[]>('/papeles'), []);
  const vencen = (datos ?? []).filter((p) => p.status === 'si');
  const faltan = (datos ?? []).filter((p) => p.status !== 'si');
  const lista = ver === 'vencen' ? vencen : faltan;
  const vencidos = vencen.filter((p) => diasEntre(diaMx(), p.expires_on!) < 0).length;
  return (
    <div>
      <Encabezado titulo="Papeles" subtitulo="Lo que falta o está por vencer. Toca un papel para actualizarlo; toca el auto para ver su ficha." />
      <Pestanas
        valor={ver}
        elegir={setVer}
        opciones={[
          { valor: 'vencen', nombre: 'Por vencer', n: vencen.length },
          { valor: 'faltan', nombre: 'Faltan', n: faltan.length },
        ]}
      />
      {error && <MensajeError texto={error} reintentar={() => recargar()} />}
      {ver === 'vencen' && vencidos > 0 && <p className="mb-3 text-sm font-medium text-red-700">{vencidos === 1 ? '1 ya venció.' : `${vencidos} ya vencieron.`}</p>}
      {cargando && !datos ? (
        <Cargando />
      ) : !lista.length ? (
        <Vacio icono={<FileCheck2 className="size-7" />} titulo={ver === 'vencen' ? 'Nada vence en los próximos 30 días' : 'No falta ningún papel'} />
      ) : (
        <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
          {lista.map((p) => (
            <li key={p.id + p.kind} className="flex items-center gap-3 px-3 py-2.5">
              <Link to={`/carros/${p.id}`} className="shrink-0" aria-label={`Ver el ${p.car_label}`}>
                <FotoCarro fotoId={p.cover_photo_id} color={p.color} className="h-11 w-16 rounded-lg" />
              </Link>
              <button className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => setEditando(p)}>
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-[15px] text-slate-900">{PAPELES.find((x) => x.clave === p.kind)?.nombre}</b>
                  <span className="block truncate text-xs text-slate-500">{[p.car_label, p.stock_number, p.agency_name, p.note].filter(Boolean).join(' · ')}</span>
                </span>
                <InsigniaPapel status={p.status} expires_on={p.expires_on} />
                <ChevronRight className="hidden size-4 text-slate-300 sm:block" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <ModalPapel
        carroId={editando?.id ?? ''}
        papel={PAPELES.find((x) => x.clave === editando?.kind) ?? null}
        actual={editando ?? undefined}
        cerrar={() => setEditando(null)}
        hecho={() => {
          setEditando(null);
          recargar(true);
        }}
      />
    </div>
  );
}
