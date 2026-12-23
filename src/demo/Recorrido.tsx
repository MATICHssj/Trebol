// Recorrido guiado de la demostración: para presentar la app paso a paso. Cada paso entra como la persona indicada,
// abre la pantalla y dice qué mostrar. Solo existe en la demo (los datos son de ejemplo y se reinician al empezar).
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, LoaderCircle, Presentation, RotateCcw, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { api, simularSinSenal } from '../api';
import { vaciarPendientes } from '../pendientes';
import { PASSWORD_DEMO, servidorDemo } from '../modo';
import { useSesion } from '../sesion';
import { conLugares } from './datos';

interface Paso {
  titulo: string;
  texto: string;
  /** Lo que la persona que presenta hace en pantalla */
  haz?: string;
  /** Correo de la persona con la que se entra (si cambia) */
  persona?: string;
  /** Pantalla que se abre */
  ruta?: string;
  /** O la ficha del primer carro que se encuentra con esta búsqueda */
  carro?: string;
  /** Pantalla de ese carro que se abre, si no es su ficha: «/etiqueta» */
  subruta?: string;
}

// {toyota1}, {semi2}… son los lugares de los datos de ejemplo, con el nombre que les pone cada cliente
const PASOS: Paso[] = [
  {
    titulo: 'Todas las agencias en una pantalla',
    persona: 'fernanda@demo.mx',
    ruta: '/',
    texto:
      'Fernanda es la gerente general. Al entrar ve lo que le toca hoy, cada agencia con sus nuevos y seminuevos, lo que está en taller y lo que va en camino. Los lugares, las personas y los autos son de ejemplo.',
    haz: 'Baja a «Nuestras agencias» y toca la marca Toyota para filtrar.',
  },
  {
    titulo: '¿Dónde está la Sienna?',
    ruta: '/buscar?q=sienna',
    texto:
      'Cualquiera busca por modelo, color, placas, VIN o número de inventario. Ya no hay que preguntar por WhatsApp: la app dice dónde está el auto, de qué agencia es y si va en camino.',
    haz: 'Toca la Sienna para abrir su ficha.',
  },
  {
    titulo: 'Un auto en camino',
    carro: 'sienna',
    texto:
      'Karla, de {toyota2}, registró la salida, y Juan Carlos la va manejando a {toyota1} para que la vea un cliente. Queda «en camino» hasta que alguien de {toyota1} confirme que llegó. Quien la lleva no puede confirmar su propia entrega.',
  },
  {
    titulo: 'Nadie lleva dos autos a la vez',
    persona: 'ricardo@demo.mx',
    carro: 'corolla cross',
    texto:
      'Ricardo, gerente de {toyota1}, quiere mandar la Corolla Cross a {toyota2} con Juan Carlos. La app no lo deja, porque Juan Carlos ya aparece llevando la Sienna. Así no se registran movimientos imposibles.',
    haz: 'Toca «Registrar salida», elige {toyota2} y como chofer a Juan Carlos Ruelas. Luego cierra la ventana.',
  },
  {
    titulo: 'Confirmar la llegada',
    persona: 'ricardo@demo.mx',
    carro: 'sienna',
    texto:
      'La Sienna llegó. Ricardo es de {toyota1}, así que él confirma. Desde ese momento todos ven que está ahí, y el historial guarda quién la sacó, quién la llevó, quién la recibió y cuánto tardó.',
    haz: 'Toca «Confirmar llegada» y baja al historial.',
  },
  {
    titulo: 'Cada marca con sus nuevos',
    persona: 'ricardo@demo.mx',
    carro: 'corolla cross',
    texto:
      'Si el grupo vende varias marcas, un Toyota nuevo puede ir de visita a una agencia Kia, para exhibición o prueba de manejo, pero no traspasarse: sigue siendo de su agencia Toyota. Los seminuevos sí se traspasan libres entre agencias.',
    haz: 'Toca «Registrar salida» y elige {kia}: no aparece la opción de traspaso, y la app explica por qué.',
  },
  {
    titulo: 'Avisos cuando algo no cuadra',
    persona: 'alejandra@demo.mx',
    carro: 'kia rio',
    texto:
      'Juan Carlos vio el Kia Rio en el patio de {toyota1}, aunque la app decía {semi2}. Su aviso no mueve nada a ciegas: el auto queda «en duda» para todos hasta que Alejandra, gerente de seminuevos, lo confirma o lo descarta.',
    haz: 'En la ficha, toca «Sí, está en {toyota1}».',
  },
  {
    titulo: 'Pasar lista en el patio',
    persona: 'juan@demo.mx',
    ruta: '/conteo/mia',
    texto:
      'Juan Carlos escanea el QR de cada auto del patio, y la app dice cuáles faltan y cuáles sobran. El avance se guarda en el teléfono: si se va la señal o se cierra la app, no se pierde.',
  },
  {
    titulo: 'Sin señal en el patio',
    persona: 'juan@demo.mx',
    carro: 'yaris',
    texto:
      'En los patios y talleres a veces no hay señal. Si eso pasa, la salida o la llegada se guarda en el teléfono y se envía sola al regresar la señal. Si mientras tanto alguien más movió ese auto, la app lo avisa y no guarda nada encima.',
    haz: 'Arriba, en la barra de la demo, activa «Simular sin señal». Registra la salida del Yaris a {toyota2} y después desactiva «Simular sin señal».',
  },
  {
    titulo: 'Quién puede hacer qué',
    persona: 'fernanda@demo.mx',
    ruta: '/permisos',
    texto:
      'Hay puestos con jerarquía: dirección, gerentes, valuadores, asesores y patio. Un gerente de nuevos no edita seminuevos, y un asesor de nuevos sí puede apartar y vender un seminuevo. Cada quien administra solo a quien está debajo de su puesto.',
  },
  {
    titulo: 'Todo queda registrado',
    ruta: '/movimientos',
    texto:
      'La bitácora de traslados dice de dónde salió cada auto, a dónde fue, quién lo llevó, quién lo recibió y cuánto tardó. Se filtra por agencia, persona y fechas, y se descarga en Excel.',
  },
  {
    titulo: 'Un QR en cada auto',
    persona: 'fernanda@demo.mx',
    carro: 'corolla cross',
    subruta: '/etiqueta',
    texto:
      'Cada auto lleva su etiqueta en el parabrisas. Si un visitante la escanea con su celular, ve la información de ese auto y nada más: ni placas, ni VIN, ni notas, ni otros autos. No instala nada ni crea una cuenta. Al personal, el mismo código le abre la ficha interna.',
    haz: 'Escanea el código de la pantalla con tu celular. Si no tienes otro a la mano, toca «Ver la página que abre».',
  },
  {
    titulo: 'Agregar y quitar agencias',
    persona: 'fernanda@demo.mx',
    ruta: '/ubicaciones',
    texto:
      'El grupo maneja sus propios lugares: agrega una agencia, un patio o un taller cuando abre, cambia sus datos y lo quita cuando cierra. Si todavía tiene autos o personal, la app dice qué falta mover antes de quitarlo. Su historial se conserva.',
    haz: 'Toca «Agregar», ponle nombre, toca el mapa y guarda. Después ábrela con «Editar o quitar».',
  },
  {
    titulo: 'Cómo se pondría en marcha',
    persona: 'fernanda@demo.mx',
    ruta: '/personal',
    texto:
      '1) Recibes la app lista, con tu nombre, tu logo, tus colores y tus datos aparte. 2) Das de alta tus agencias, talleres y personal. 3) Se cargan los autos y se imprimen las etiquetas. 4) Prueba de dos semanas en una agencia antes de abrirla a todas.',
  },
];

/** Cuántos pasos tiene el recorrido (para anunciarlo en la entrada). */
export const TOTAL_PASOS = PASOS.length;

const EVENTO = 'demo:recorrido';
const CLAVE = 'demo.recorrido.paso';

/** Empieza el recorrido desde el primer paso (reinicia los datos de ejemplo). */
export function empezarRecorrido() {
  window.dispatchEvent(new CustomEvent(EVENTO));
}

function leerPaso(): number | null {
  try {
    const v = sessionStorage.getItem(CLAVE);
    return v === null ? null : Number(v);
  } catch {
    return null;
  }
}
function guardarPaso(i: number | null) {
  try {
    if (i === null) sessionStorage.removeItem(CLAVE);
    else sessionStorage.setItem(CLAVE, String(i));
  } catch {
    /* sin almacenamiento */
  }
}

export function Recorrido() {
  const { yo, entrar } = useSesion();
  const navegar = useNavigate();
  const [paso, setPaso] = useState<number | null>(leerPaso);
  const [chico, setChico] = useState(false);
  const [preparando, setPreparando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ir = useCallback(
    async (i: number, reiniciar = false) => {
      const p = PASOS[i];
      if (!p) return;
      setPaso(i);
      guardarPaso(i);
      setChico(false);
      setError(null);
      setPreparando(true);
      try {
        // Cada paso empieza con señal (el paso «Sin señal» la quita a mano)
        simularSinSenal(false);
        if (reiniciar) {
          vaciarPendientes();
          await servidorDemo()?.reiniciar();
        }
        // La persona del paso (o, si el paso no dice, la del paso anterior más cercano)
        const persona = p.persona ?? PASOS.slice(0, i).reverse().find((x) => x.persona)?.persona;
        if (persona && (reiniciar || yo?.email !== persona)) await entrar(persona, PASSWORD_DEMO);
        if (p.carro) {
          const lista = await api<{ id: string }[]>(`/carros?estado=todos&q=${encodeURIComponent(p.carro)}`);
          navegar(lista[0] ? `/carros/${lista[0].id}${p.subruta ?? ''}` : `/buscar?q=${encodeURIComponent(p.carro)}`);
        } else if (p.ruta) {
          navegar(p.ruta);
        }
        window.scrollTo({ top: 0 });
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setPreparando(false);
      }
    },
    [entrar, navegar, yo?.email],
  );

  useEffect(() => {
    const abrir = () => ir(0, true);
    window.addEventListener(EVENTO, abrir);
    return () => window.removeEventListener(EVENTO, abrir);
  }, [ir]);

  // En el celular el panel tapa media pantalla: al tocar la app se achica para dejar ver y usar la pantalla
  const caja = useRef<HTMLElement>(null);
  const abierto = paso !== null && !!PASOS[paso];
  useEffect(() => {
    if (!abierto) return;
    const alTocar = (e: PointerEvent) => {
      if (window.innerWidth < 768 && caja.current && !caja.current.contains(e.target as Node)) setChico(true);
    };
    document.addEventListener('pointerdown', alTocar, true);
    return () => document.removeEventListener('pointerdown', alTocar, true);
  }, [abierto]);
  // Espacio al final de la página para poder subir lo que quedaría debajo del panel
  useEffect(() => {
    const el = caja.current;
    if (!abierto || !el) return;
    const ajustar = () => {
      document.body.style.paddingBottom = `${el.offsetHeight + 16}px`;
    };
    ajustar();
    const obs = new ResizeObserver(ajustar);
    obs.observe(el);
    return () => {
      obs.disconnect();
      document.body.style.paddingBottom = '';
    };
  }, [abierto]);

  if (paso === null || !PASOS[paso]) return null;
  const p = PASOS[paso];
  const cerrar = () => {
    setPaso(null);
    guardarPaso(null);
  };

  return (
    <aside
      ref={caja}
      className="no-imprimir fixed inset-x-2 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-40 md:inset-x-auto md:right-5 md:bottom-5 md:w-[380px]"
      aria-label="Recorrido guiado"
    >
      <div className="overflow-hidden rounded-2xl bg-white shadow-[0_12px_40px_rgba(15,23,42,0.28)] ring-1 ring-slate-200">
        <div className="flex items-center gap-2 bg-marca-900 px-3.5 py-2 text-white">
          <Presentation className="size-4 shrink-0 text-oro-300" />
          <span className="shrink-0 text-xs font-bold tracking-wide text-white/80 uppercase">
            {paso + 1} de {PASOS.length}
          </span>
          <button type="button" onClick={() => setChico(!chico)} className="min-w-0 truncate text-left text-sm font-semibold text-white">
            {chico ? p.titulo : 'Recorrido guiado'}
          </button>
          <span className="ml-auto flex items-center gap-1">
            <button type="button" onClick={() => setChico(!chico)} className="rounded-lg p-1 text-white/80 hover:bg-white/10 hover:text-white" aria-label={chico ? 'Mostrar el paso' : 'Achicar'}>
              {chico ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            </button>
            <button type="button" onClick={cerrar} className="rounded-lg p-1 text-white/80 hover:bg-white/10 hover:text-white" aria-label="Cerrar el recorrido">
              <X className="size-4" />
            </button>
          </span>
        </div>
        <div className="h-1 bg-slate-100">
          <div className="h-full bg-oro-400 transition-all" style={{ width: `${((paso + 1) / PASOS.length) * 100}%` }} />
        </div>
        {!chico && (
          <div className="max-h-[38dvh] overflow-y-auto px-4 pt-3 pb-2 md:max-h-none">
            <h2 className="text-base leading-snug font-extrabold text-slate-900">{p.titulo}</h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">{conLugares(p.texto)}</p>
            {p.haz && (
              <p className="mt-2 rounded-xl bg-oro-100 px-3 py-2 text-sm text-slate-800">
                <b>Muéstralo:</b> {conLugares(p.haz)}
              </p>
            )}
            {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
          </div>
        )}
        <div className="flex items-center gap-2 px-3 pt-1 pb-3">
          <button type="button" className="btn-secundario px-3 py-2" onClick={() => ir(paso - 1)} disabled={paso === 0 || preparando} aria-label="Paso anterior">
            <ChevronLeft className="size-4" />
          </button>
          <button type="button" className="inline-flex items-center gap-1 px-1 text-xs font-semibold text-slate-500 hover:text-slate-800" onClick={() => ir(paso)} disabled={preparando}>
            <RotateCcw className="size-3.5" /> Abrir otra vez
          </button>
          {paso < PASOS.length - 1 ? (
            <button type="button" className="btn-primario ml-auto py-2" onClick={() => ir(paso + 1)} disabled={preparando}>
              {preparando ? <LoaderCircle className="size-4 animate-spin" /> : null} Siguiente <ChevronRight className="size-4" />
            </button>
          ) : (
            <button type="button" className="btn-primario ml-auto py-2" onClick={cerrar}>
              Terminar
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
