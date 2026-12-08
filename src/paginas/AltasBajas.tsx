import { ArrowDownCircle, ArrowUpCircle, ClipboardList, LoaderCircle, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api';
import { Cargando, Encabezado, InsigniaCondicion, MensajeError, Vacio, useConfirmar } from '../componentes/ui';
import { useAgencias, useDirectorio } from '../datos';
import { useSesion } from '../sesion';
import { fecha, hace, useDatos } from '../util';
import { InsigniaRol } from './Usuarios';

interface Registro {
  id: string;
  type: 'creado' | 'eliminado' | 'restaurado';
  message: string;
  created_at: string;
  car_id: string;
  user_name: string | null;
  user_role: string | null;
  brand: string;
  model: string;
  year: number | null;
  version: string | null;
  color: string | null;
  plates: string | null;
  vin: string | null;
  stock_number: string | null;
  condition: 'nuevo' | 'seminuevo';
  quitado: boolean;
  agency_name: string | null;
}

const ESTILO = {
  creado: { icono: <ArrowUpCircle className="size-5" />, clase: 'bg-trebol-100 text-trebol-700', nombre: 'Alta' },
  eliminado: { icono: <ArrowDownCircle className="size-5" />, clase: 'bg-red-100 text-red-700', nombre: 'Baja' },
  restaurado: { icono: <RotateCcw className="size-5" />, clase: 'bg-sky-100 text-sky-700', nombre: 'Devuelto' },
};

export function AltasBajas() {
  const { puede } = useSesion();
  const agencias = useAgencias().filter((a) => a.kind === 'agencia' || a.kind === 'bodega');
  const personas = useDirectorio();
  const [tipo, setTipo] = useState('');
  const [agencia, setAgencia] = useState('');
  const [persona, setPersona] = useState('');
  const [dias, setDias] = useState('30');
  const [restaurando, setRestaurando] = useState<string | null>(null);
  const { preguntar, dialogo } = useConfirmar();
  const { datos, error, cargando, recargar } = useDatos(
    () => api<Registro[]>(`/altas-bajas?${new URLSearchParams({ tipo, agencia, persona, dias })}`),
    [tipo, agencia, persona, dias],
  );

  async function restaurar(r: Registro) {
    if (!(await preguntar('Devolver al inventario', `${r.brand} ${r.model} ${r.year ?? ''} volverá a aparecer en el inventario.`, 'Devolver'))) return;
    setRestaurando(r.car_id);
    await api(`/carros/${r.car_id}/restaurar`, { method: 'POST' }).catch(() => {});
    setRestaurando(null);
    recargar(true);
  }

  const altas = datos?.filter((r) => r.type === 'creado').length ?? 0;
  const bajas = datos?.filter((r) => r.type === 'eliminado').length ?? 0;

  return (
    <div className="space-y-4">
      {dialogo}
      <Encabezado titulo="Altas y bajas" subtitulo="Quién dio de alta cada carro y quién lo quitó del inventario, cuándo y por qué." />

      <div className="tarjeta space-y-2.5 p-3">
        <div className="grid grid-cols-3 rounded-2xl bg-slate-200/70 p-1">
          {[
            ['', 'Todo'],
            ['alta', 'Altas'],
            ['baja', 'Bajas'],
          ].map(([v, n]) => (
            <button key={v} onClick={() => setTipo(v)} className={`h-10 rounded-xl text-sm font-semibold ${tipo === v ? 'bg-white text-marca-900 shadow-sm' : 'text-slate-600'}`}>
              {n}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
          <select className="entrada h-10 py-0 text-sm" value={agencia} onChange={(e) => setAgencia(e.target.value)} aria-label="Agencia">
            <option value="">Todas las agencias</option>
            {agencias.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <select className="entrada h-10 py-0 text-sm" value={persona} onChange={(e) => setPersona(e.target.value)} aria-label="Persona">
            <option value="">Todas las personas</option>
            {personas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select className="entrada col-span-2 h-10 py-0 text-sm md:col-span-1" value={dias} onChange={(e) => setDias(e.target.value)} aria-label="Periodo">
            <option value="7">Últimos 7 días</option>
            <option value="30">Últimos 30 días</option>
            <option value="90">Últimos 3 meses</option>
            <option value="0">Todo</option>
          </select>
        </div>
      </div>

      {error && <MensajeError texto={error} reintentar={() => recargar()} />}
      {cargando && !datos ? (
        <Cargando />
      ) : datos?.length === 0 ? (
        <Vacio icono={<ClipboardList className="size-7" />} titulo="Sin registros" texto="No hay altas ni bajas con esos filtros." />
      ) : (
        <>
          <p className="text-xs font-medium text-slate-500">
            {altas} {altas === 1 ? 'alta' : 'altas'} · {bajas} {bajas === 1 ? 'baja' : 'bajas'}
          </p>
          <ul className="space-y-2">
            {datos?.map((r) => {
              const e = ESTILO[r.type];
              const titulo = `${r.brand} ${r.model} ${r.year ?? ''}`.trim();
              const motivo = r.type === 'eliminado' ? r.message.split('Motivo: ')[1] : null;
              return (
                <li key={r.id} className="tarjeta flex gap-3 p-3.5">
                  <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${e.clase}`}>{e.icono}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-xs font-bold text-slate-500 uppercase">{e.nombre}</span>
                      {r.quitado || r.type === 'eliminado' ? (
                        <span className="font-semibold text-slate-900">{titulo}</span>
                      ) : (
                        <Link to={`/carros/${r.car_id}`} className="font-semibold text-slate-900 hover:underline">
                          {titulo}
                        </Link>
                      )}
                      <InsigniaCondicion condicion={r.condition} />
                    </div>
                    <p className="truncate text-xs text-slate-500">
                      {[r.version, r.color, r.plates, r.stock_number, r.agency_name].filter(Boolean).join(' · ')}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-slate-700">
                      <b>{r.user_name ?? 'Alguien'}</b> {r.user_role && <InsigniaRol rol={r.user_role} />}
                      <span className="text-slate-500">
                        · {hace(r.created_at)} · {fecha(r.created_at)}
                      </span>
                    </p>
                    {motivo && <p className="mt-1 rounded-lg bg-red-50 px-2.5 py-1.5 text-sm text-red-900">Motivo: {motivo}</p>}
                    {r.type === 'eliminado' && r.quitado && puede('carros.eliminar') && (
                      <button className="btn-secundario mt-2 px-3 py-1.5 text-xs" onClick={() => restaurar(r)} disabled={restaurando === r.car_id}>
                        {restaurando === r.car_id ? <LoaderCircle className="size-3.5 animate-spin" /> : <RotateCcw className="size-3.5" />} Devolver al inventario
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
