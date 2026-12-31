import { CalendarClock, GripVertical } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { cerrada, ETAPAS_CLIENTE, type EtapaCliente, type Prospecto } from '../../shared/clientes';
import { diaBreve, diaMx } from '../apoyo';
import { ModalAvance } from '../paginas/Prospectos';
import { useSesion } from '../sesion';
import { precio } from '../util';

const ABIERTAS = ETAPAS_CLIENTE.filter((e) => !cerrada(e.clave));

/** Los clientes abiertos en columnas, según en qué van. En la computadora se arrastran de una a otra. */
export function Embudo({ clientes, hecho }: { clientes: Prospecto[]; hecho: () => void }) {
  const { yo } = useSesion();
  const [sobre, setSobre] = useState<EtapaCliente | null>(null);
  const [mueve, setMueve] = useState<{ l: Prospecto; a: EtapaCliente } | null>(null);
  const hoy = diaMx();
  return (
    <>
      <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0">
        {ABIERTAS.map((e) => {
          const lista = clientes.filter((l) => l.stage === e.clave);
          const recibe = e.clave !== 'nuevo';
          return (
            <section
              key={e.clave}
              aria-label={`${e.nombre}: ${lista.length}`}
              className={`w-[78%] shrink-0 snap-start rounded-2xl p-2 md:w-auto ${sobre === e.clave ? 'bg-marca-100 ring-2 ring-marca-500' : 'bg-slate-200/60'}`}
              onDragOver={(ev) => {
                if (!recibe) return;
                ev.preventDefault();
                setSobre(e.clave);
              }}
              onDragLeave={(ev) => !ev.currentTarget.contains(ev.relatedTarget as Node | null) && setSobre(null)}
              onDrop={(ev) => {
                ev.preventDefault();
                setSobre(null);
                const l = clientes.find((x) => x.id === ev.dataTransfer.getData('text/plain'));
                if (l && l.stage !== e.clave) setMueve({ l, a: e.clave });
              }}
            >
              <h3 className="flex items-center justify-between px-1.5 pt-1 pb-2 text-sm font-bold text-slate-800">
                {e.nombre} <span className="text-slate-500 tabular-nums">{lista.length}</span>
              </h3>
              <ul className="space-y-2">
                {lista.slice(0, 8).map((l) => (
                  <li key={l.id}>
                    <Link
                      to={`/prospectos/${l.id}`}
                      draggable
                      onDragStart={(ev) => ev.dataTransfer.setData('text/plain', l.id)}
                      className="group block rounded-xl bg-white p-2.5 shadow-sm ring-1 ring-slate-200 hover:ring-marca-300 md:cursor-grab"
                    >
                      <span className="flex items-start gap-1">
                        <b className="min-w-0 flex-1 truncate text-sm text-slate-900">{l.client_name}</b>
                        <GripVertical className="hidden size-4 shrink-0 text-slate-300 group-hover:text-slate-500 md:block" aria-hidden />
                      </span>
                      <span className="block truncate text-[13px] text-slate-600">{l.car_label ?? l.want ?? 'Todavía no dice qué busca'}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                        {l.next_on && (
                          <span className={l.next_on < hoy ? 'font-semibold text-red-700' : l.next_on === hoy ? 'font-semibold text-slate-800' : ''}>
                            <CalendarClock className="mr-0.5 inline size-3.5" /> {diaBreve(l.next_on)}
                          </span>
                        )}
                        {l.budget && <span>{precio(l.budget)}</span>}
                        {l.seller_id !== yo?.id && <span className="truncate">{l.seller_name}</span>}
                      </span>
                      {l.coincidencias > 0 && <span className="mt-1.5 inline-block rounded-full bg-exito-100 px-2 py-0.5 text-xs font-semibold text-exito-800">Hay auto para esta persona</span>}
                    </Link>
                  </li>
                ))}
                {lista.length > 8 && (
                  <li>
                    <Link to="/prospectos" className="block px-1.5 py-1 text-sm font-semibold text-marca-700">
                      Ver los otros {lista.length - 8}
                    </Link>
                  </li>
                )}
                {!lista.length && <li className="px-1.5 pb-3 text-sm text-slate-500">Nadie por ahora</li>}
              </ul>
            </section>
          );
        })}
      </div>
      {mueve && (
        <ModalAvance
          l={mueve.l}
          etapa={mueve.a}
          cerrar={() => setMueve(null)}
          hecho={() => {
            setMueve(null);
            hecho();
          }}
        />
      )}
    </>
  );
}
