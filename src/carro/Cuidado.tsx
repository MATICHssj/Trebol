// Golpes y daños de un auto, y pedirlo para otra agencia.
import { ArrowRightLeft, Camera, Check, LoaderCircle, ShieldAlert, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { DANOS, GRAVEDAD, MAX_FOTOS_DANO, nombreDano, nombreZona, TANQUE, ZONAS, type Dano, type Gravedad, type Solicitud } from '../../shared/clientes';
import type { CarroDetalle } from '../../shared/tipos';
import { api, urlFoto } from '../api';
import { diaCorto, diaMx, Opciones, PieFormulario, useEnviar } from '../apoyo';
import { Campo, MensajeError, Modal } from '../componentes/ui';
import { useAgencias } from '../datos';
import { useSesion } from '../sesion';
import { fecha, hace, reducirImagen, tituloCarro, useDatos } from '../util';

const COLOR: Record<Gravedad, string> = { leve: 'bg-slate-200 text-slate-700', media: 'bg-amber-100 text-amber-900', grave: 'bg-red-100 text-red-800' };

/** Un daño, con sus fotos y quién traía el auto antes. */
export function TarjetaDano({ d, alCambiar, puedeReparar }: { d: Dano; alCambiar: () => void; puedeReparar: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [foto, setFoto] = useState<string | null>(null);
  const [nota, setNota] = useState('');
  const { enviando, error, enviar } = useEnviar();
  return (
    <div className={d.fixed_at ? 'opacity-70' : ''}>
      <div className="flex items-start justify-between gap-2">
        <b className="text-slate-900">
          {nombreDano(d.kind)}, {nombreZona(d.zone).toLowerCase()}
        </b>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${d.fixed_at ? 'bg-exito-100 text-exito-800' : COLOR[d.severity]}`}>{d.fixed_at ? 'Reparado' : GRAVEDAD.find((g) => g.clave === d.severity)?.nombre}</span>
      </div>
      {d.notes && <p className="text-sm text-slate-700">{d.notes}</p>}
      <p className="text-xs text-slate-500" title={fecha(d.found_at)}>
        Lo anotó {d.found_by_name ?? 'alguien'} {hace(d.found_at)}
        {d.fixed_at && `. Reparado ${hace(d.fixed_at)}${d.fix_notes ? `: ${d.fix_notes}` : ''}`}
      </p>
      {d.context && (
        <p className="mt-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">
          <b>Antes de anotarlo.</b> {d.context}
        </p>
      )}
      {d.fotos.length > 0 && (
        <div className="mt-2 flex gap-2 overflow-x-auto">
          {d.fotos.map((f) => (
            <button key={f} type="button" onClick={() => setFoto(f)} aria-label="Ver la foto grande">
              <img src={urlFoto(f)} alt={`${nombreDano(d.kind)}, ${nombreZona(d.zone)}`} loading="lazy" className="h-16 w-20 rounded-lg object-cover" />
            </button>
          ))}
        </div>
      )}
      {!d.fixed_at && puedeReparar && (
        <button className="btn-secundario mt-2 px-3 py-1.5 text-xs" onClick={() => setAbierto(true)}>
          <Check className="size-3.5" /> Ya se reparó
        </button>
      )}
      {foto && (
        <button className="fixed inset-0 z-50 grid place-items-center bg-black/90 p-4" onClick={() => setFoto(null)} aria-label="Cerrar foto">
          <img src={urlFoto(foto)} alt="" className="max-h-full max-w-full rounded-lg object-contain" />
        </button>
      )}
      <Modal titulo="Ya se reparó" abierto={abierto} cerrar={() => setAbierto(false)}>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await enviar(() => api(`/danos/${d.id}/reparado`, { body: { notes: nota } }))) (setAbierto(false), alCambiar());
          }}
        >
          <Campo etiqueta="¿Cómo quedó? (opcional)">
            <input className="entrada" maxLength={300} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej. Se pulió la puerta" />
          </Campo>
          <PieFormulario error={error} enviando={enviando} cancelar={() => setAbierto(false)} boton="Guardar" />
        </form>
      </Modal>
    </div>
  );
}

export function DanosAuto({ carro: c, alCambiar, anotar, setAnotar }: { carro: CarroDetalle; alCambiar: () => void; anotar: boolean; setAnotar: (v: boolean) => void }) {
  const { yo, puedeCarro } = useSesion();
  const { datos, error, recargar } = useDatos(() => api<Dano[]>(`/danos?auto=${c.id}`), [c.id, c.updated_at]);
  const [todos, setTodos] = useState(false);
  if (!yo) return null;
  const puede = !c.delivered_at && ['carros.mover', 'carros.editar', 'carros.vender', 'caseta.revisar'].some((p) => (yo.permissions as string[]).includes(p));
  const abiertos = (datos ?? []).filter((d) => !d.fixed_at);
  const viejos = (datos ?? []).filter((d) => d.fixed_at);
  const hecho = () => (setAnotar(false), recargar(true), alCambiar());
  return (
    <section className="tarjeta p-4" id="danos">
      <div className="flex items-center gap-2">
        <ShieldAlert className={`size-4 ${abiertos.length ? 'text-red-600' : 'text-slate-500'}`} />
        <h2 className="flex-1 font-semibold text-slate-900">Golpes y daños</h2>
        {puede && (
          <button className="btn-secundario px-3 py-1.5 text-xs" onClick={() => setAnotar(true)}>
            Anotar uno
          </button>
        )}
      </div>
      {error && <MensajeError texto={error} reintentar={() => recargar()} />}
      {datos && !abiertos.length && <p className="mt-1 text-sm text-slate-500">Sin daños por reparar.</p>}
      <ul className="mt-3 space-y-4 empty:hidden">
        {[...abiertos, ...(todos ? viejos : [])].map((d) => (
          <li key={d.id}>
            <TarjetaDano d={d} alCambiar={hecho} puedeReparar={puedeCarro('carros.editar', c.condition)} />
          </li>
        ))}
      </ul>
      {viejos.length > 0 && (
        <button className="mt-3 text-sm font-semibold text-marca-700" onClick={() => setTodos(!todos)}>
          {todos ? 'Ocultar los reparados' : `Ver ${viejos.length} ya ${viejos.length === 1 ? 'reparado' : 'reparados'}`}
        </button>
      )}
      {anotar && <ModalDano carro={c} cerrar={() => setAnotar(false)} hecho={hecho} />}
    </section>
  );
}

function ModalDano({ carro, cerrar, hecho }: { carro: CarroDetalle; cerrar: () => void; hecho: () => void }) {
  const [f, setF] = useState({ zone: '', kind: '', severity: 'leve' as Gravedad, notes: '' });
  const [fotos, setFotos] = useState<{ blob: Blob; url: string }[]>([]);
  // Si el daño ya se guardó y falló una foto, al reintentar solo se mandan las fotos que faltan
  const guardado = useRef<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const { enviando, error, setError, enviar } = useEnviar();
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  async function elegir(lista: FileList | null) {
    if (!lista?.length) return;
    setCargando(true);
    setError(null);
    try {
      for (const a of [...lista].slice(0, MAX_FOTOS_DANO - fotos.length)) {
        const blob = await reducirImagen(a);
        const url = URL.createObjectURL(blob);
        urls.current.push(url);
        setFotos((x) => [...x, { blob, url }]);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
      if (entrada.current) entrada.current.value = '';
    }
  }
  async function guardar(e: FormEvent) {
    e.preventDefault();
    const ok = await enviar(async () => {
      guardado.current ??= (await api<{ id: string }>('/danos', { body: { ...f, car_id: carro.id } })).id;
      for (const x of fotos) {
        try {
          await api(`/danos/${guardado.current}/fotos`, { raw: x.blob, tipo: x.blob.type });
        } catch (err) {
          throw new Error(`El daño ya quedó anotado, pero falta subir una foto. ${(err as Error).message}`);
        }
        setFotos((y) => y.filter((z) => z !== x));
      }
    });
    if (ok) hecho();
  }
  const ya = !!guardado.current;
  return (
    <Modal titulo="Anotar un daño" abierto cerrar={ya ? hecho : cerrar}>
      <form className="space-y-4" onSubmit={guardar}>
        <p className="text-sm text-slate-600">
          <b className="text-slate-900">{tituloCarro(carro)}</b>. Se guarda también quién lo trajo la última vez.
        </p>
        <fieldset disabled={ya} className="space-y-4">
          <div>
            <span className="etiqueta">¿Qué tiene?</span>
            <Opciones valor={f.kind} elegir={(kind) => setF({ ...f, kind })} opciones={DANOS.map((z) => ({ valor: z.clave, nombre: z.nombre }))} />
          </div>
          <div>
            <span className="etiqueta">¿En qué parte?</span>
            <Opciones valor={f.zone} elegir={(zone) => setF({ ...f, zone })} columnas="grid-cols-2" opciones={ZONAS.map((z) => ({ valor: z.clave, nombre: z.nombre }))} />
          </div>
          <div>
            <span className="etiqueta">¿Qué tanto?</span>
            <Opciones valor={f.severity} elegir={(severity) => setF({ ...f, severity })} opciones={GRAVEDAD.map((z) => ({ valor: z.clave, nombre: z.nombre }))} />
          </div>
          <Campo etiqueta="Nota (opcional)">
            <input className="entrada" maxLength={500} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Ej. Puerta trasera, unos 10 cm" />
          </Campo>
        </fieldset>
        <div className="flex flex-wrap gap-2">
          {fotos.map((x) => (
            <span key={x.url} className="relative">
              <img src={x.url} alt="Foto del daño" className="h-16 w-20 rounded-lg object-cover" />
              <button type="button" className="absolute -top-2 -right-2 grid size-7 place-items-center rounded-full bg-slate-900 text-white" aria-label="Quitar foto" onClick={() => setFotos((y) => y.filter((z) => z !== x))}>
                <X className="size-4" />
              </button>
            </span>
          ))}
          {fotos.length < MAX_FOTOS_DANO && !ya && (
            <button type="button" className="btn-secundario h-16" onClick={() => entrada.current?.click()} disabled={cargando}>
              {cargando ? <LoaderCircle className="size-4 animate-spin" /> : <Camera className="size-4" />} Foto
            </button>
          )}
          <input ref={entrada} type="file" accept="image/*" multiple className="hidden" onChange={(e) => elegir(e.target.files)} />
        </div>
        <PieFormulario error={error} enviando={enviando} cancelar={ya ? hecho : cerrar} desactivado={!f.zone || !f.kind || cargando} boton={ya ? 'Subir la foto otra vez' : 'Guardar'} />
      </form>
    </Modal>
  );
}

/** Kilometraje y gasolina, al salir y al llegar. */
export function Medidor({ km, fuel, poner }: { km: string; fuel: string; poner: (x: { km: string; fuel: string }) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Campo etiqueta="Kilometraje (opcional)">
        <input className="entrada" inputMode="numeric" value={km} onChange={(e) => poner({ km: e.target.value, fuel })} placeholder="Lo que marca" />
      </Campo>
      <Campo etiqueta="Gasolina (opcional)">
        <select className="entrada" value={fuel} onChange={(e) => poner({ km, fuel: e.target.value })}>
          <option value="">—</option>
          {TANQUE.map((t, i) => (
            <option key={t} value={i}>
              {t}
            </option>
          ))}
        </select>
      </Campo>
    </div>
  );
}

/** «Pedirlo para mi agencia», si el auto está disponible en otra. */
export function PedirAuto({ carro: c, alCambiar }: { carro: CarroDetalle; alCambiar: () => void }) {
  const { yo, puede } = useSesion();
  const todas = useAgencias().filter((a) => (a.kind === 'agencia' || a.kind === 'bodega') && a.id !== c.agency_id && (yo?.permissions.includes('usuarios.gestionar') || yo?.agencias.includes(a.id)));
  const { datos, recargar } = useDatos(() => api<Solicitud[]>(`/solicitudes?auto=${c.id}`), [c.id, c.updated_at]);
  const [abierto, setAbierto] = useState(false);
  const [f, setF] = useState({ to_agency_id: '', needed_on: '', notes: '' });
  const { enviando, error, enviar } = useEnviar();
  const pedidos = datos ?? [];
  const puedePedir = (puede('carros.mover') || puede('carros.vender')) && c.status === 'disponible' && !c.transito && !c.prueba && (c.agency_kind === 'agencia' || c.agency_kind === 'bodega') && !(c.agency_id && yo?.agency_id === c.agency_id) && todas.some((a) => !pedidos.some((s) => s.to_agency_id === a.id));
  if (!pedidos.length && !puedePedir) return null;
  return (
    <section className="tarjeta p-3">
      {pedidos.map((s) => (
        <p key={s.id} className="mb-2 text-sm text-slate-700 last:mb-0">
          <ArrowRightLeft className="mr-1.5 inline size-4 text-violet-700" />
          <b>{s.to_agency_name}</b> lo pidió {hace(s.created_at)}
          {s.needed_on ? ` para el ${diaCorto(s.needed_on)}` : ''}: {s.status === 'aceptada' ? 'ya se aceptó, falta mandarlo.' : `falta que responda ${s.from_agency_name}.`}
        </p>
      ))}
      {puedePedir && (
        <button className="btn-secundario w-full" onClick={() => (setF({ to_agency_id: todas.find((a) => a.id === yo?.agency_id)?.id ?? todas[0].id, needed_on: '', notes: '' }), setAbierto(true))}>
          <ArrowRightLeft className="size-4" /> Pedirlo para mi agencia
        </button>
      )}
      <Modal titulo="Pedir este auto" abierto={abierto} cerrar={() => setAbierto(false)}>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await enviar(() => api('/solicitudes', { body: { ...f, car_id: c.id } }))) (setAbierto(false), recargar(true), alCambiar());
          }}
        >
          <p className="text-sm text-slate-600">Le llega al gerente de {c.agency_name}. Te avisamos qué responde.</p>
          {todas.length > 1 && (
            <Campo etiqueta="¿Para cuál agencia?">
              <select className="entrada" value={f.to_agency_id} onChange={(e) => setF({ ...f, to_agency_id: e.target.value })}>
                {todas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Campo>
          )}
          <Campo etiqueta="¿Para cuándo? (opcional)">
            <input className="entrada" type="date" min={diaMx()} value={f.needed_on} onChange={(e) => setF({ ...f, needed_on: e.target.value })} />
          </Campo>
          <Campo etiqueta="¿Para qué? (opcional)">
            <input className="entrada" maxLength={300} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Ej. Lo viene a ver un cliente el sábado" />
          </Campo>
          <PieFormulario error={error} enviando={enviando} cancelar={() => setAbierto(false)} boton="Pedirlo" />
        </form>
      </Modal>
    </section>
  );
}
