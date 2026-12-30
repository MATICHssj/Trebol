import { Camera, CircleAlert, LoaderCircle, ScanLine, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { CONDICIONES, ESTADOS_CARRO, TRANSMISIONES, type CarroDetalle } from '../../shared/tipos';
import { motivoNoLinea } from '../../shared/reglas';
import { clavePlacas, leerVin, limpiarVin, type RespuestaCodigo } from '../../shared/vin';
import { api, urlFoto } from '../api';
import { buscarCodigo } from '../codigos';
import { LectorQR } from '../componentes/LectorQR';
import { OpcionesUbicacion } from '../componentes/Ubicaciones';
import { Campo, Cargando, Encabezado, MensajeError, Modal } from '../componentes/ui';
import { useAgencias } from '../datos';
import { useSesion } from '../sesion';
import { reducirImagen } from '../util';
import { CLIENTE } from '../grupo';
import { agenciaMultimarca } from '../../shared/reglas';

const MARCAS = [
  'Audi', 'BMW', 'BYD', 'Chevrolet', 'Chirey', 'Dodge', 'Fiat', 'Ford', 'GMC', 'Honda', 'Hyundai', 'JAC', 'Jeep', 'Kia', 'Mazda',
  'Mercedes-Benz', 'MG', 'Mitsubishi', 'Nissan', 'Peugeot', 'RAM', 'Renault', 'SEAT', 'Subaru', 'Suzuki', 'Tesla', 'Toyota', 'Volkswagen', 'Volvo',
];
const MODELOS_CHEVROLET = [
  'Aveo', 'Aveo Sedán', 'Aveo Hatchback', 'Onix', 'Groove', 'Tracker', 'Captiva', 'Equinox', 'Equinox EV', 'Blazer', 'Blazer EV',
  'Traverse', 'Tahoe', 'Suburban', 'Silverado', 'Cheyenne', 'S10 Max', 'Colorado', 'Montana', 'Tornado Van', 'Trax', 'Cavalier', 'Beat', 'Spark',
];
const COLORES = ['Blanco', 'Negro', 'Gris', 'Plata', 'Rojo', 'Azul', 'Verde', 'Beige', 'Café', 'Vino', 'Naranja', 'Amarillo', 'Dorado'];

/** Marca que se propone si la agencia de la persona no vende una sola */
const MARCA_INICIAL = CLIENTE.marcaInicial ?? '';

type Form = Record<
  'stock_number' | 'vin' | 'plates' | 'brand' | 'model' | 'version' | 'year' | 'color' | 'mileage' | 'transmission' | 'price' | 'status' | 'condition' | 'notes' | 'agency_id' | 'home_agency_id',
  string
>;

const VACIO: Form = {
  stock_number: '', vin: '', plates: '', brand: MARCA_INICIAL, model: '', version: '', year: '', color: '', mileage: '',
  transmission: '', price: '', status: 'disponible', condition: 'nuevo', notes: '', agency_id: '', home_agency_id: '',
};

function Seccion({ titulo, children, nota }: { titulo: string; children: ReactNode; nota?: string }) {
  return (
    <section className="tarjeta p-4 sm:p-5">
      <h2 className="font-semibold text-slate-900">{titulo}</h2>
      {nota && <p className="mt-0.5 text-xs text-slate-500">{nota}</p>}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

/** Una foto lista para mandarse dentro del formulario. */
async function enBase64(archivo: File): Promise<string> {
  const b = new Uint8Array(await (await reducirImagen(archivo, 1000)).arrayBuffer());
  let t = '';
  for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(t);
}

export function CarroFormulario() {
  const { id } = useParams();
  const editando = !!id;
  const navegar = useNavigate();
  const { yo, puede, usa } = useSesion();
  const agencias = useAgencias();
  const [params] = useSearchParams();
  const [f, setF] = useState<Form>(() => {
    const ag = params.get('agencia') ?? yo?.agency_id ?? '';
    // Quien es de una sola línea (gerente de seminuevos, por ejemplo) da de alta solo esa línea
    const tipo = yo?.area ?? params.get('tipo');
    return { ...VACIO, agency_id: ag, home_agency_id: '', condition: tipo === 'seminuevo' ? 'seminuevo' : 'nuevo' };
  });
  // Un carro nuevo de una agencia de marca es de esa marca: se propone al dar de alta
  const marcaAgencia = agencias.find((a) => a.id === f.agency_id)?.brand;
  useEffect(() => {
    if (editando || !marcaAgencia || agenciaMultimarca({ brand: marcaAgencia })) return;
    setF((x) => (x.condition === 'nuevo' && (!x.brand || x.brand === MARCA_INICIAL) ? { ...x, brand: marcaAgencia } : x));
  }, [editando, marcaAgencia, f.condition]);
  const [enTransito, setEnTransito] = useState(false);
  const [listo, setListo] = useState(false);
  const [cargando, setCargando] = useState(editando);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState<string | null>(null);
  const [fotos, setFotos] = useState<File[]>([]);
  // Ficha del QR (solo con permiso)
  const [cat, setCat] = useState({ published: true, sale_price: '', promo_text: '', promo_until: '', public_description: '' });
  const [catOriginal, setCatOriginal] = useState('');
  const entradaFotos = useRef<HTMLInputElement>(null);
  // Identificación: el número de serie y las placas dicen si ese auto ya está
  const [camara, setCamara] = useState(false);
  const [repetido, setRepetido] = useState<RespuestaCodigo['carro']>(null);
  const [leido, setLeido] = useState<{ texto: string; aviso: string | null } | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [fotoPlacas, setFotoPlacas] = useState<File | null>(null);
  const [fotoGuardada, setFotoGuardada] = useState<string | null>(null);
  const [sinPlacas, setSinPlacas] = useState(false);
  const vista = useMemo(() => (fotoPlacas ? URL.createObjectURL(fotoPlacas) : null), [fotoPlacas]);
  useEffect(() => () => void (vista && URL.revokeObjectURL(vista)), [vista]);
  const vuelta = useRef(0);
  const ultimoVin = useRef('');

  /** Con el número de serie: si el auto ya está, lo dice; si no, llena lo que se pueda. */
  async function revisarVin(crudo: string) {
    const vin = limpiarVin(crudo);
    if (vin === ultimoVin.current) return;
    ultimoVin.current = vin;
    setLeido(null);
    if (vin.length !== 17) {
      if (vin) setLeido({ texto: '', aviso: leerVin(vin).aviso });
      return;
    }
    const n = ++vuelta.current;
    setBuscando(true);
    try {
      const r = await buscarCodigo(vin);
      if (n !== vuelta.current) return;
      setRepetido(r.carro && r.carro.id !== id ? r.carro : null);
      const d = r.datos;
      if (r.carro || !d) return;
      if (!editando) {
        const viejo = d.year !== null && d.year < new Date().getFullYear() - 1;
        setF((x) => ({
          ...x,
          brand: d.brand ?? x.brand,
          model: x.model || (d.model ?? ''),
          version: x.version || (d.version ?? ''),
          transmission: x.transmission || (d.transmission ?? ''),
          year: x.year || (d.year ? String(d.year) : ''),
          condition: viejo && !yo?.area ? 'seminuevo' : x.condition,
        }));
      }
      const que = [d.brand, d.model, d.year].filter(Boolean).join(' ');
      setLeido({ texto: editando || !que ? '' : `${que}${r.antes ? '. Ya había estado en el inventario' : ''}. Revisa que sea correcto y completa lo que falte.`, aviso: d.aviso });
    } catch (e) {
      ultimoVin.current = '';
      if (n === vuelta.current) setLeido({ texto: '', aviso: (e as Error).message });
    } finally {
      if (n === vuelta.current) setBuscando(false);
    }
  }
  async function revisarPlacas(placas: string) {
    if (clavePlacas(placas).length < 5) return;
    const r = await buscarCodigo(placas).catch(() => null);
    if (r?.carro && r.carro.id !== id && clavePlacas(r.carro.plates) === clavePlacas(placas)) setRepetido(r.carro);
  }
  // Viene de escanear un auto que no estaba
  useEffect(() => {
    if (editando) return;
    const vin = params.get('vin');
    const placas = params.get('placas');
    if (vin || placas) setF((x) => ({ ...x, vin: vin ?? x.vin, plates: placas ?? x.plates }));
    if (vin) revisarVin(vin);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!id) return;
    api<CarroDetalle>(`/carros/${id}`)
      .then((c) => {
        const s = (v: unknown) => (v === null || v === undefined ? '' : String(v));
        setF({
          stock_number: s(c.stock_number), vin: s(c.vin), plates: s(c.plates), brand: s(c.brand), model: s(c.model),
          version: s(c.version), year: s(c.year), color: s(c.color), mileage: s(c.mileage), transmission: s(c.transmission),
          price: s(c.price), status: c.status, condition: c.condition, notes: s(c.notes), agency_id: s(c.agency_id), home_agency_id: s(c.home_agency_id),
        });
        ultimoVin.current = limpiarVin(c.vin);
        setFotoGuardada(c.plates_photo_id);
        setEnTransito(!!c.transito);
        const datosCat = {
          published: !!c.published,
          sale_price: c.sale_price === null ? '' : String(c.sale_price),
          promo_text: c.promo_text ?? '',
          promo_until: c.promo_until ?? '',
          public_description: c.public_description ?? '',
        };
        setCat(datosCat);
        setCatOriginal(JSON.stringify(datosCat));
      })
      .catch((e) => setError(e.message))
      .finally(() => setCargando(false));
  }, [id]);

  const permitido = editando ? puede('carros.editar') : puede('carros.agregar');
  if (!permitido) {
    return (
      <>
        <Encabezado titulo={editando ? 'Editar carro' : 'Agregar carro'} atras />
        <MensajeError texto="No tienes permiso para esto. Pídele a un administrador que te lo dé." />
      </>
    );
  }
  if (cargando) return <Cargando />;
  const otraLinea = editando && yo ? motivoNoLinea(yo, f.condition, 'editar') : null;
  if (otraLinea) {
    return (
      <>
        <Encabezado titulo="Editar carro" atras />
        <MensajeError texto={otraLinea} />
      </>
    );
  }

  const cambiar = (k: keyof Form) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function guardar(e: FormEvent) {
    e.preventDefault();
    const num = (s: string) => Number(s.replace(/[\s,$]/g, ''));
    if (puede('catalogo.gestionar') && cat.sale_price.trim() && f.price.trim() && num(cat.sale_price) >= num(f.price)) {
      setError('El precio de oferta debe ser menor al precio normal.');
      return;
    }
    setError(null);
    setGuardando('Guardando…');
    try {
      const cuerpo = { ...f, agency_id: enTransito ? undefined : f.agency_id, ...(editando ? {} : { listo, sin_placas: sinPlacas, plates_photo: fotoPlacas ? await enBase64(fotoPlacas) : undefined }) };
      let carroId = id;
      if (editando) {
        if (fotoPlacas) await api(`/carros/${id}/foto-placas`, { method: 'POST', raw: await reducirImagen(fotoPlacas, 1000), tipo: 'image/jpeg' });
        await api(`/carros/${id}`, { method: 'PUT', body: cuerpo });
        if (puede('catalogo.gestionar') && JSON.stringify(cat) !== catOriginal) await api(`/carros/${id}/ficha`, { method: 'PUT', body: cat });
      } else {
        carroId = (await api<{ id: string }>('/carros', { body: cuerpo })).id;
        if (puede('catalogo.gestionar')) await api(`/carros/${carroId}/ficha`, { method: 'PUT', body: cat });
        for (let i = 0; i < fotos.length; i++) {
          setGuardando(`Subiendo foto ${i + 1} de ${fotos.length}…`);
          const blob = await reducirImagen(fotos[i]);
          await api(`/carros/${carroId}/fotos`, { method: 'POST', raw: blob, tipo: 'image/jpeg' });
        }
      }
      navegar(`/carros/${carroId}`, { replace: true });
    } catch (err) {
      setError((err as Error).message);
      setGuardando(null);
      // Si alguien lo dio de alta mientras tanto, que se pueda abrir
      const r = f.vin ? await buscarCodigo(f.vin).catch(() => null) : null;
      if (r?.carro && r.carro.id !== id) setRepetido(r.carro);
    }
  }

  return (
    <form onSubmit={guardar} className="mx-auto max-w-3xl space-y-4 pb-24 md:pb-4">
      <Encabezado
        titulo={editando ? 'Editar carro' : 'Agregar carro'}
        subtitulo={editando ? undefined : 'Escanea su número de serie y se llena casi solo.'}
        atras
      />

      <section className="tarjeta p-4 sm:p-5">
        <span className="etiqueta">Tipo</span>
        <div className="grid grid-cols-2 gap-2">
          {CONDICIONES.map((x) => (
            <button
              key={x.valor}
              type="button"
              disabled={!!yo?.area && yo.area !== x.valor}
              onClick={() => setF((y) => ({ ...y, condition: x.valor }))}
              className={`h-12 rounded-xl text-[15px] font-semibold ring-1 ring-inset transition disabled:cursor-not-allowed disabled:opacity-40 ${
                f.condition === x.valor ? 'bg-marca-800 text-white ring-marca-800' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'
              }`}
              aria-pressed={f.condition === x.valor}
            >
              {x.nombre}
            </button>
          ))}
        </div>
        {yo?.area && <p className="mt-2 text-xs text-slate-500">Tu puesto es de {yo.area === 'nuevo' ? 'nuevos' : 'seminuevos'}: solo das de alta y editas {yo.area === 'nuevo' ? 'nuevos' : 'seminuevos'}.</p>}
      </section>

      <Seccion titulo="Número de serie y placas" nota="Con esto se sabe qué auto es, y la app avisa si ya estaba.">
        <div className="sm:col-span-2">
          <button type="button" className="btn-secundario w-full py-3" onClick={() => setCamara(true)}>
            <ScanLine className="size-5" /> Escanear el número de serie
          </button>
        </div>
        <div className="sm:col-span-2">
          <Campo etiqueta="Número de serie (VIN)">
            <input
              className="entrada font-mono uppercase placeholder:font-sans placeholder:normal-case"
              autoCapitalize="characters"
              autoCorrect="off"
              value={f.vin}
              onChange={(e) => {
                cambiar('vin')(e);
                if (limpiarVin(e.target.value).length === 17) revisarVin(e.target.value);
              }}
              onBlur={(e) => revisarVin(e.target.value)}
              maxLength={40}
              placeholder="17 caracteres"
            />
          </Campo>
          <div role="status">
            {buscando && (
              <p className="mt-2 flex items-center gap-2 text-sm text-slate-600">
                <LoaderCircle className="size-4 animate-spin" /> Buscando el auto…
              </p>
            )}
            {leido?.texto && <p className="mt-2 rounded-xl bg-exito-50 p-3 text-sm font-medium text-exito-800">{leido.texto}</p>}
            {leido?.aviso && <p className="mt-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{leido.aviso}</p>}
          </div>
        </div>
        <Campo etiqueta={f.condition === 'seminuevo' ? 'Placas *' : 'Placas'} ayuda={f.condition === 'seminuevo' ? 'Escríbelas o toma su foto. Sin una de las dos no se guarda.' : undefined}>
          <input className="entrada uppercase placeholder:normal-case" autoCapitalize="characters" autoCorrect="off" maxLength={20} value={f.plates} onChange={cambiar('plates')} onBlur={(e) => revisarPlacas(e.target.value)} placeholder="Ej. ABC-123-D" />
        </Campo>
        <div>
          <span className="etiqueta">Foto de las placas</span>
          <label className="flex h-[4.5rem] cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            {vista || fotoGuardada ? <img src={vista ?? urlFoto(fotoGuardada!)} alt="Placas" className="h-14 w-24 rounded-lg object-cover" /> : <Camera className="size-6 text-slate-500" />}
            {vista || fotoGuardada ? 'Cambiar foto' : 'Tomar foto'}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              aria-label="Foto de las placas"
              onChange={(e) => {
                if (e.target.files?.[0]) setFotoPlacas(e.target.files[0]);
                e.target.value = '';
              }}
            />
          </label>
        </div>
        {!editando && f.condition === 'nuevo' && !f.plates.trim() && !fotoPlacas && (
          <label className="flex items-center gap-3 text-sm sm:col-span-2">
            <input type="checkbox" className="size-5 accent-marca-700" checked={sinPlacas} onChange={(e) => setSinPlacas(e.target.checked)} />
            Es nuevo y todavía no tiene placas (entonces el número de serie es obligatorio)
          </label>
        )}
        {repetido && (
          <div className="rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200 sm:col-span-2" role="alert">
            <p className="flex items-start gap-2 text-sm text-amber-950">
              <CircleAlert className="mt-0.5 size-5 shrink-0 text-amber-700" />
              <span>
                <b className="block text-base">Este auto ya está en el inventario</b>
                {[repetido.label, repetido.color, repetido.plates, repetido.agency_name].filter(Boolean).join(' · ')}
              </span>
            </p>
            <div className="mt-3 flex gap-2">
              <Link to={`/carros/${repetido.id}`} className="btn-primario flex-1">
                Ver ese auto
              </Link>
              <button type="button" className="btn-secundario" onClick={() => setRepetido(null)}>
                Corregir los datos
              </button>
            </div>
          </div>
        )}
        <Campo etiqueta="No. de inventario">
          <input className="entrada" value={f.stock_number} onChange={cambiar('stock_number')} placeholder="Ej. SN-0142" />
        </Campo>
      </Seccion>

      <Seccion titulo="Ubicación">
        <Campo
          etiqueta={editando ? 'Dónde está' : '¿Dónde está? *'}
          ayuda={
            enTransito
              ? 'El carro va en camino. Confirma la llegada desde su ficha.'
              : editando
                ? 'Cámbiala solo para corregir un error. Para trasladarlo usa «Registrar salida».'
                : undefined
          }
        >
          <select className="entrada" required={!editando} disabled={enTransito} value={f.agency_id} onChange={cambiar('agency_id')}>
            <option value="" disabled>
              Elegir agencia o taller…
            </option>
            <OpcionesUbicacion lista={agencias} />
          </select>
        </Campo>
        <Campo etiqueta="Es de (agencia responsable)" ayuda="La agencia que lo tiene en su inventario, aunque esté prestado o en un taller.">
          <select className="entrada" value={f.home_agency_id} onChange={cambiar('home_agency_id')}>
            <option value="">Igual que donde está</option>
            {agencias
              .filter((a) => a.kind === 'agencia' || a.kind === 'bodega')
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </select>
        </Campo>
        <Campo etiqueta="Estado">
          <select className="entrada" value={f.status} onChange={cambiar('status')}>
            {ESTADOS_CARRO.map((e) => (
              <option key={e.valor} value={e.valor}>
                {e.nombre}
              </option>
            ))}
          </select>
        </Campo>
      </Seccion>

      <Seccion titulo="Descripción">
        <Campo etiqueta="Marca *">
          <input className="entrada" required list="marcas" value={f.brand} onChange={cambiar('brand')} placeholder={`Ej. ${MARCA_INICIAL || 'Toyota'}`} />
        </Campo>
        <Campo etiqueta="Modelo *">
          <input className="entrada" required list={f.brand.trim().toLowerCase() === 'chevrolet' ? 'modelos-chevrolet' : undefined} value={f.model} onChange={cambiar('model')} placeholder="Ej. Tracker" />
        </Campo>
        <Campo etiqueta="Versión">
          <input className="entrada" value={f.version} onChange={cambiar('version')} placeholder="Ej. Premier" />
        </Campo>
        <Campo etiqueta="Año">
          <input className="entrada" inputMode="numeric" value={f.year} onChange={cambiar('year')} placeholder="Ej. 2021" maxLength={4} />
        </Campo>
        <Campo etiqueta="Color">
          <input className="entrada" list="colores" value={f.color} onChange={cambiar('color')} placeholder="Ej. Rojo" />
        </Campo>
        <Campo etiqueta="Kilometraje">
          <input className="entrada" inputMode="numeric" value={f.mileage} onChange={cambiar('mileage')} placeholder="Ej. 45000" />
        </Campo>
        <Campo etiqueta="Transmisión">
          <select className="entrada" value={f.transmission} onChange={cambiar('transmission')}>
            <option value="">—</option>
            {TRANSMISIONES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="Precio (MXN)">
          <input className="entrada" inputMode="numeric" value={f.price} onChange={cambiar('price')} placeholder="Ej. 249900" />
        </Campo>
      </Seccion>

      <section className="tarjeta p-4 sm:p-5">
        <Campo etiqueta="Notas">
          <textarea
            className="entrada min-h-24"
            value={f.notes}
            onChange={cambiar('notes')}
            placeholder="Golpes, detalles, dónde están las llaves, documentos pendientes…"
          />
        </Campo>
      </section>

      {!editando && (
        <section className="tarjeta p-4 sm:p-5">
          <h2 className="font-semibold text-slate-900">Fotos (opcional)</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {fotos.map((a, i) => (
              <div key={i} className="relative">
                <img src={URL.createObjectURL(a)} alt="" className="size-20 rounded-xl object-cover" />
                <button
                  type="button"
                  onClick={() => setFotos(fotos.filter((_, j) => j !== i))}
                  className="absolute -top-1.5 -right-1.5 grid size-6 place-items-center rounded-full bg-slate-900 text-white"
                  aria-label="Quitar foto"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => entradaFotos.current?.click()}
              className="grid size-20 place-items-center rounded-xl border-2 border-dashed border-slate-300 text-slate-500 hover:bg-slate-50"
              aria-label="Agregar fotos"
            >
              <Camera className="size-6" />
            </button>
          </div>
          <input
            ref={entradaFotos}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              setFotos([...fotos, ...Array.from(e.target.files ?? [])].slice(0, 12));
              e.target.value = '';
            }}
          />
        </section>
      )}

      {puede('catalogo.gestionar') && (
        <Seccion titulo="Al escanear el QR" nota="Lo que ve cualquier persona que escanee este carro en la agencia. No pongas datos internos.">
          <label className="flex items-center gap-3 text-sm sm:col-span-2">
            <input type="checkbox" className="size-5 accent-marca-700" checked={cat.published} onChange={(e) => setCat({ ...cat, published: e.target.checked })} />
            Mostrar la información del carro (solo mientras esté «Disponible»)
          </label>
          <Campo etiqueta="Precio de oferta" ayuda="Vacío = sin oferta">
            <input className="entrada" inputMode="numeric" value={cat.sale_price} onChange={(e) => setCat({ ...cat, sale_price: e.target.value })} />
          </Campo>
          <Campo etiqueta="Válido hasta" ayuda="Vacío = sin fecha de fin">
            <input className="entrada" type="date" value={cat.promo_until} onChange={(e) => setCat({ ...cat, promo_until: e.target.value })} />
          </Campo>
          <div className="sm:col-span-2">
            <Campo etiqueta="Texto de promoción">
              <input className="entrada" maxLength={120} value={cat.promo_text} onChange={(e) => setCat({ ...cat, promo_text: e.target.value })} placeholder="Ej. Bono de $20,000" />
            </Campo>
          </div>
          <div className="sm:col-span-2">
            <Campo etiqueta="Descripción">
              <textarea className="entrada min-h-20" maxLength={2000} value={cat.public_description} onChange={(e) => setCat({ ...cat, public_description: e.target.value })} placeholder="Equipamiento, estado, por qué vale la pena…" />
            </Campo>
          </div>
        </Seccion>
      )}

      {!editando && f.condition === 'seminuevo' && usa('preparacion') && (
        <label className="tarjeta flex items-center gap-3 p-4 text-sm">
          <input type="checkbox" className="size-5 accent-marca-700" checked={listo} onChange={(e) => setListo(e.target.checked)} />
          <span>
            <b className="block text-slate-900">Ya está listo para venderse</b>
            Si no lo marcas, entra a Preparación para revisarlo, lavarlo y tomarle fotos.
          </span>
        </label>
      )}

      {error && <MensajeError texto={error} />}
      <Modal titulo="Escanear el número de serie" abierto={camara} cerrar={() => setCamara(false)}>
        <LectorQR
          className="aspect-[4/3]"
          alLeer={(carro) => navegar(`/carros/${carro}`)}
          alVin={(vin) => {
            setCamara(false);
            setF((x) => ({ ...x, vin }));
            revisarVin(vin);
          }}
        />
        <p className="mt-3 text-sm text-slate-600">Está en el marco de la puerta del chofer, en el parabrisas o en la factura.</p>
      </Modal>

      <div className="pb-seguro fixed inset-x-0 bottom-[60px] z-20 border-t border-slate-200 bg-white/95 p-3 backdrop-blur md:static md:border-0 md:bg-transparent md:p-0">
        <button className="btn-primario w-full py-3 md:w-auto md:px-8" disabled={!!guardando || !!repetido}>
          {guardando && <LoaderCircle className="size-4 animate-spin" />}
          {guardando ?? (editando ? 'Guardar cambios' : 'Agregar al inventario')}
        </button>
      </div>

      <datalist id="marcas">
        {MARCAS.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
      <datalist id="modelos-chevrolet">
        {MODELOS_CHEVROLET.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
      <datalist id="colores">
        {COLORES.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
    </form>
  );
}
