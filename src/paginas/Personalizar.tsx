// Personalización: el nombre, los colores y el logo de la agencia que compró el software. Mientras se edita, toda la app
// se pinta con lo elegido; al salir sin guardar vuelve a como estaba.
import { Check, ImageUp, LoaderCircle, Palette, QrCode, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { LOGO_MAXIMO, type Marca } from '../../shared/cliente';
import { EMBLEMAS, emblemaSvg } from '../../shared/emblema';
import { api } from '../api';
import { IconoGrupo, Logo } from '../componentes/Marca';
import { Campo, Encabezado, MensajeError, useConfirmar } from '../componentes/ui';
import { aplicarMarca, GRUPO, MARCA_ORIGINAL, recordarMarca } from '../grupo';
import { useSesion } from '../sesion';

const COMBINACIONES: [nombre: string, color: string, acento: string][] = [
  ['Azul y dorado', '#174ea6', '#e0b04a'],
  ['Marino y coral', '#1a355b', '#ea7666'],
  ['Rojo y grafito', '#b3131b', '#9aa3ad'],
  ['Negro y dorado', '#1c1c1e', '#d4a72c'],
  ['Verde y ámbar', '#14603c', '#f2b13c'],
  ['Petróleo y naranja', '#0b5c66', '#f4a63a'],
  ['Morado y rosa', '#4b2a8c', '#f08bb4'],
  ['Naranja y azul', '#b84a0e', '#6aa9e9'],
];

/** Reduce el logo a lo que se ve en la app y devuelve también su color más presente (sin contar blancos, negros y grises). */
async function leerLogo(archivo: File): Promise<{ logo: string; color: string | null }> {
  const url = URL.createObjectURL(archivo);
  try {
    const img = await new Promise<HTMLImageElement>((ok, mal) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => mal(new Error('No se pudo leer la imagen. Prueba con un PNG o un JPG.'));
      i.src = url;
    });
    const ancho = img.naturalWidth || 400;
    const alto = img.naturalHeight || 400;
    const lienzo = document.createElement('canvas');
    let logo = '';
    for (const lado of [400, 280, 180]) {
      const escala = Math.min(1, lado / Math.max(ancho, alto));
      lienzo.width = Math.max(1, Math.round(ancho * escala));
      lienzo.height = Math.max(1, Math.round(alto * escala));
      lienzo.getContext('2d')!.drawImage(img, 0, 0, lienzo.width, lienzo.height);
      logo = lienzo.toDataURL('image/png');
      if (logo.length <= LOGO_MAXIMO) break;
    }
    if (logo.length > LOGO_MAXIMO) throw new Error('El logo pesa demasiado. Prueba con una imagen más sencilla.');
    const { data } = lienzo.getContext('2d')!.getImageData(0, 0, lienzo.width, lienzo.height);
    const grupos = new Map<number, { n: number; r: number; g: number; b: number }>();
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
      if (a < 200 || Math.max(r, g, b) - Math.min(r, g, b) < 48) continue;
      const k = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
      const x = grupos.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
      grupos.set(k, { n: x.n + 1, r: x.r + r, g: x.g + g, b: x.b + b });
    }
    const m = [...grupos.values()].sort((x, y) => y.n - x.n)[0];
    const color = m ? `#${[m.r, m.g, m.b].map((v) => Math.round(v / m.n).toString(16).padStart(2, '0')).join('')}` : null;
    return { logo, color };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function SelectorColor({ etiqueta, ayuda, valor, alCambiar }: { etiqueta: string; ayuda: string; valor: string; alCambiar: (v: string) => void }) {
  return (
    <Campo etiqueta={etiqueta} ayuda={ayuda}>
      <span className="flex items-center gap-3 rounded-xl border border-slate-300 bg-white p-2">
        <input type="color" className="h-9 w-14 shrink-0 cursor-pointer rounded-lg border-0 bg-transparent p-0" value={valor} onChange={(e) => alCambiar(e.target.value)} />
        <span className="font-mono text-sm text-slate-700">{valor}</span>
      </span>
    </Campo>
  );
}

export function Personalizar() {
  const { puede } = useSesion();
  const { preguntar, dialogo } = useConfirmar();
  const [m, setM] = useState<Marca>(() => ({ ...GRUPO }));
  const guardada = useRef<Marca>(m);
  const [colorLogo, setColorLogo] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [listo, setListo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const archivo = useRef<HTMLInputElement>(null);

  // Al salir sin guardar, la app vuelve a la última personalización guardada
  useEffect(() => () => aplicarMarca(guardada.current), []);

  function cambiar(x: Partial<Marca>) {
    const nueva = { ...m, ...x };
    setM(nueva);
    setListo(false);
    aplicarMarca(nueva);
  }

  async function elegirLogo(f: File | undefined) {
    if (!f) return;
    setError(null);
    try {
      const { logo, color } = await leerLogo(f);
      setColorLogo(color);
      cambiar({ logo });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setError(null);
    try {
      const r = await api<Partial<Marca>>('/marca', { method: 'PUT', body: m });
      recordarMarca(r);
      guardada.current = { ...GRUPO };
      setM(guardada.current);
      setListo(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function volverAlOriginal() {
    if (!(await preguntar('Quitar la personalización', `La app vuelve a verse como «${MARCA_ORIGINAL.nombre}».`, 'Quitar', true))) return;
    setError(null);
    try {
      await api('/marca', { method: 'DELETE' });
      recordarMarca(null);
      guardada.current = { ...GRUPO };
      setM(guardada.current);
      setColorLogo(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (!puede('agencias.gestionar')) {
    return (
      <div>
        <Encabezado titulo="Personalizar" atras />
        <MensajeError texto="Solo Dirección y la gerencia general pueden cambiar el nombre, los colores y el logo." />
      </div>
    );
  }

  return (
    <div>
      {dialogo}
      <Encabezado titulo="Personalizar" subtitulo="El nombre, los colores y el logo de la agencia. La app cambia mientras eliges; los demás lo ven cuando guardas." atras />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <form onSubmit={guardar} className="space-y-6">
          <section className="tarjeta space-y-4 p-4 md:p-5">
            <h2 className="font-bold text-slate-900">Nombre</h2>
            <Campo etiqueta="Nombre de la agencia o del grupo">
              <input className="entrada" required maxLength={40} value={m.nombre} onChange={(e) => cambiar({ nombre: e.target.value })} placeholder="Ej. Autos del Valle" />
            </Campo>
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo etiqueta="Nombre corto" ayuda="Para avisos y textos cortos">
                <input className="entrada" maxLength={20} value={m.corto} onChange={(e) => cambiar({ corto: e.target.value })} placeholder="Ej. Del Valle" />
              </Campo>
              <Campo etiqueta="Texto debajo del nombre">
                <input className="entrada" maxLength={60} value={m.lema} onChange={(e) => cambiar({ lema: e.target.value })} placeholder="Ej. Nuevos y seminuevos" />
              </Campo>
            </div>
          </section>

          <section className="tarjeta space-y-4 p-4 md:p-5">
            <h2 className="font-bold text-slate-900">Logo</h2>
            <div className="flex flex-wrap items-center gap-3">
              {m.logo && <img src={m.logo} alt="Logo elegido" className="h-14 max-w-40 rounded-lg bg-white object-contain p-1 ring-1 ring-slate-200" />}
              <button type="button" className="btn-secundario" onClick={() => archivo.current?.click()}>
                <ImageUp className="size-4" /> {m.logo ? 'Cambiar logo' : 'Subir logo'}
              </button>
              {m.logo && (
                <button type="button" className="btn-secundario" onClick={() => cambiar({ logo: null })}>
                  <Trash2 className="size-4" /> Quitar
                </button>
              )}
              <input
                ref={archivo}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  elegirLogo(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>
            {m.logo && colorLogo && colorLogo !== m.color && (
              <button type="button" className="inline-flex items-center gap-2 text-sm font-semibold text-marca-700 hover:underline" onClick={() => cambiar({ color: colorLogo })}>
                <span className="size-5 rounded-full ring-1 ring-slate-300" style={{ background: colorLogo }} /> Usar el color del logo
              </button>
            )}
            <fieldset>
              <legend className="mb-2 text-sm text-slate-600">{m.logo ? 'Sin logo se usaría este emblema:' : 'O usa un emblema:'}</legend>
              <div className="flex flex-wrap gap-2">
                {EMBLEMAS.map((e) => (
                  <button
                    key={e.clave}
                    type="button"
                    aria-pressed={m.emblema === e.clave}
                    onClick={() => cambiar({ emblema: e.clave })}
                    className={`flex w-[4.75rem] flex-col items-center gap-1.5 rounded-xl p-2 text-xs font-semibold ${m.emblema === e.clave ? 'bg-marca-50 text-marca-900 ring-2 ring-marca-700' : 'text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}
                  >
                    <svg viewBox="0 0 100 100" className="size-10" aria-hidden>
                      <rect width="100" height="100" rx="24" fill="var(--color-marca-700)" />
                      <g transform="translate(50 50)" dangerouslySetInnerHTML={{ __html: emblemaSvg(e.clave, m.nombre, '#ffffff') }} />
                    </svg>
                    {e.nombre}
                  </button>
                ))}
              </div>
            </fieldset>
          </section>

          <section className="tarjeta space-y-4 p-4 md:p-5">
            <h2 className="font-bold text-slate-900">Colores</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectorColor etiqueta="Color principal" ayuda="Si es muy claro, la app usa un tono más oscuro para que se lea." valor={m.color} alCambiar={(color) => cambiar({ color })} />
              <SelectorColor etiqueta="Color de acento" ayuda="Para detalles y etiquetas." valor={m.acento} alCambiar={(acento) => cambiar({ acento })} />
            </div>
            <div>
              <p className="mb-2 text-sm text-slate-600">Combinaciones listas:</p>
              <div className="flex flex-wrap gap-2">
                {COMBINACIONES.map(([nombre, color, acento]) => (
                  <button
                    key={nombre}
                    type="button"
                    title={nombre}
                    aria-label={nombre}
                    aria-pressed={m.color === color && m.acento === acento}
                    onClick={() => cambiar({ color, acento })}
                    className={`flex h-10 w-16 overflow-hidden rounded-xl ring-offset-2 ${m.color === color && m.acento === acento ? 'ring-2 ring-slate-900' : 'ring-1 ring-slate-200 hover:ring-slate-400'}`}
                  >
                    <span className="flex-[2]" style={{ background: color }} />
                    <span className="flex-1" style={{ background: acento }} />
                  </button>
                ))}
              </div>
            </div>
          </section>

          {error && <MensajeError texto={error} />}
          <div className="flex flex-wrap items-center gap-3">
            <button className="btn-primario px-8 py-3" disabled={ocupado}>
              {ocupado ? <LoaderCircle className="size-4 animate-spin" /> : <Palette className="size-4" />} Guardar
            </button>
            <button type="button" className="btn-secundario py-3" onClick={volverAlOriginal} disabled={ocupado}>
              <RotateCcw className="size-4" /> Quitar personalización
            </button>
            {listo && (
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-exito-700" role="status">
                <Check className="size-4" /> Guardado: así lo ve ya todo el personal
              </span>
            )}
          </div>
        </form>

        <aside className="space-y-3 lg:sticky lg:top-6" aria-label="Vista previa">
          <h2 className="text-sm font-semibold text-slate-600">Así se ve</h2>
          <div className="overflow-hidden rounded-2xl shadow-sm ring-1 ring-slate-200">
            <div className="bg-marca-900 px-4 py-3.5">
              <Logo claro />
            </div>
            <div className="space-y-3 bg-white p-4">
              <div className="flex items-center gap-3">
                <IconoGrupo className="size-12 shrink-0" />
                <span className="text-sm text-slate-600">
                  Emblema, para el mapa
                  <br />y donde no cabe el logo
                </span>
              </div>
              <span className="btn-primario w-full">Registrar salida</span>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-oro-400 px-2.5 py-1 text-xs font-bold text-marca-950">Personal</span>
                <span className="rounded-full bg-marca-100 px-2.5 py-1 text-xs font-bold text-marca-800">Mi agencia</span>
              </div>
            </div>
          </div>
          <p className="flex items-start gap-2 text-xs text-slate-500">
            <QrCode className="mt-0.5 size-4 shrink-0" /> También cambian las etiquetas para el parabrisas y la página que abre el QR.
          </p>
        </aside>
      </div>
    </div>
  );
}
