import { Camera, LoaderCircle, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { CONDICIONES, ESTADOS_CARRO, TRANSMISIONES, type CarroDetalle } from '../../shared/tipos';
import { motivoNoLinea } from '../../shared/reglas';
import { api } from '../api';
import { OpcionesUbicacion } from '../componentes/Ubicaciones';
import { Campo, Cargando, Encabezado, MensajeError } from '../componentes/ui';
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
      const cuerpo = { ...f, agency_id: enTransito ? undefined : f.agency_id, ...(editando ? {} : { listo }) };
      let carroId = id;
      if (editando) {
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
    }
  }

  return (
    <form onSubmit={guardar} className="mx-auto max-w-3xl space-y-4 pb-24 md:pb-4">
      <Encabezado
        titulo={editando ? 'Editar carro' : 'Agregar carro'}
        subtitulo={editando ? undefined : 'Solo marca, modelo y agencia son obligatorios. Lo demás es opcional.'}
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

      <Seccion titulo="Identificación" nota={f.condition === 'nuevo' ? 'Los nuevos normalmente aún no tienen placas: con el VIN o el número de inventario basta.' : 'Ayuda a encontrarlo rápido en el buscador.'}>
        <Campo etiqueta="No. de inventario">
          <input className="entrada" value={f.stock_number} onChange={cambiar('stock_number')} placeholder="Ej. SN-0142" />
        </Campo>
        <Campo etiqueta="Placas">
          <input className="entrada uppercase placeholder:normal-case" value={f.plates} onChange={cambiar('plates')} placeholder="Ej. ABC-123-D" />
        </Campo>
        <div className="sm:col-span-2">
          <Campo etiqueta="VIN / número de serie">
            <input className="entrada font-mono uppercase placeholder:font-sans placeholder:normal-case" value={f.vin} onChange={cambiar('vin')} maxLength={40} placeholder="17 caracteres" />
          </Campo>
        </div>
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

      <div className="pb-seguro fixed inset-x-0 bottom-[60px] z-20 border-t border-slate-200 bg-white/95 p-3 backdrop-blur md:static md:border-0 md:bg-transparent md:p-0">
        <button className="btn-primario w-full py-3 md:w-auto md:px-8" disabled={!!guardando}>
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
