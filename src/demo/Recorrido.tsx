// Recorrido guiado de la demostración: para presentar la app paso a paso. Cada paso entra como la persona indicada,
// abre la pantalla y dice qué mostrar. Solo existe en la demo (los datos son de ejemplo y se reinician al empezar).
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ListOrdered, LoaderCircle, Presentation, RotateCcw, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { api, simularSinSenal } from '../api';
import { vaciarPendientes } from '../pendientes';
import { servidorDemo } from '../modo';
import { useSesion } from '../sesion';
import { conNombres, UNA_MARCA } from './datos';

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

// {toyota1}, {semi2}… son los lugares de los datos de ejemplo y {Sienna}, {Prius}… sus autos nuevos, con el nombre que les pone cada cliente
const PASOS: Paso[] = [
  {
    titulo: 'El panel de la gerencia',
    persona: 'fernanda@demo.mx',
    ruta: '/',
    texto:
      'Cada quien entra a su propio panel. Fernanda es la gerente general: ve cada agencia en un renglón, con lo que vendió contra su meta, sus autos y lo que hay que revisar. Los lugares, las personas y los autos son de ejemplo.',
    haz: 'Mira «Tus agencias este mes». Más abajo están los que vendieron fuera de su línea.',
  },
  {
    titulo: '¿Dónde está la {Sienna}?',
    ruta: '/buscar?q={Sienna}',
    texto:
      'Cualquiera busca por modelo, color, placas, VIN o número de inventario. Ya no hay que preguntar por WhatsApp: la app dice dónde está el auto, de qué agencia es y si va en camino.',
    haz: 'Toca la {Sienna} para abrir su ficha.',
  },
  {
    titulo: 'Un auto en camino',
    carro: '{Sienna}',
    texto:
      'Karla, de {toyota2}, registró la salida, y Juan Carlos la va manejando a {toyota1} para que la vea un cliente. Queda «en camino» hasta que alguien de {toyota1} confirme que llegó. Quien la lleva no puede confirmar su propia entrega.',
  },
  {
    titulo: 'Nadie lleva dos autos a la vez',
    persona: 'ricardo@demo.mx',
    carro: '{Corolla Cross}',
    texto:
      'Ricardo, gerente de {toyota1}, quiere mandar la {Corolla Cross} a {toyota2} con Juan Carlos. La app no lo deja, porque Juan Carlos ya aparece llevando la {Sienna}. Así no se registran movimientos imposibles.',
    haz: 'Toca «Registrar salida», elige {toyota2} y como chofer a Juan Carlos Ruelas. Luego cierra la ventana.',
  },
  {
    titulo: 'Confirmar la llegada',
    persona: 'ricardo@demo.mx',
    carro: '{Sienna}',
    texto:
      'La {Sienna} llegó. Ricardo es de {toyota1}, así que él confirma. Desde ese momento todos ven que está ahí, y el historial guarda quién la sacó, quién la llevó, quién la recibió y cuánto tardó.',
    haz: 'Toca «Confirmar llegada» y baja al historial.',
  },
  // Si todas venden la misma marca, no hay regla de marcas que enseñar
  UNA_MARCA ? {
    titulo: 'De visita o traspaso',
    persona: 'ricardo@demo.mx',
    carro: '{Corolla Cross}',
    texto:
      'Un auto puede ir a otra agencia solo de visita, para exhibición o prueba de manejo, y sigue siendo de la suya. O puede ir como traspaso: al llegar pasa a ser de la otra agencia. La app siempre dice dónde está y de quién es.',
    haz: 'Toca «Registrar salida», elige {kia} y enseña la opción de traspaso. Luego cierra la ventana.',
  } : {
    titulo: 'Cada marca con sus nuevos',
    persona: 'ricardo@demo.mx',
    carro: '{Corolla Cross}',
    texto:
      'Si el grupo vende varias marcas, un {marca:toyota1} nuevo puede ir de visita a una agencia {marca:kia}, para exhibición o prueba de manejo, pero no traspasarse: sigue siendo de su agencia {marca:toyota1}. Los seminuevos sí se traspasan libres entre agencias.',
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
    carro: '{Yaris Sedán}',
    texto:
      'En los patios y talleres a veces no hay señal. Si eso pasa, la salida o la llegada se guarda en el teléfono y se envía sola al regresar la señal. Si mientras tanto alguien más movió ese auto, la app lo avisa y no guarda nada encima.',
    haz: 'Arriba, en la barra de la demo, toca «Demo» y activa «Simular sin señal». Registra la salida del {Yaris Sedán} a {toyota2} y después desactiva «Simular sin señal».',
  },
  {
    titulo: 'Llaves y lugar de cada auto',
    persona: 'juan@demo.mx',
    ruta: '/llaves',
    texto:
      'Ya no se pierde tiempo buscando llaves: la app dice quién las trae en este momento, desde cuándo, y en qué fila y cajón está el auto. Al salir a un traslado o a una prueba de manejo, las llaves pasan solas a quien lo lleva.',
    haz: 'Escribe «{Corolla Cross}» en el buscador para ver quién trae sus llaves.',
  },
  {
    titulo: 'Sin registro, no sale',
    persona: 'tomas@demo.mx',
    ruta: '/caseta',
    texto:
      'Tomás cuida la salida de {toyota1}. Escanea el auto y ve en verde si tiene registro, o en rojo si no. Así nadie se salta la app: si no registró la salida, no pasa. Para dejarlo salir tiene que firmar, y queda escrito quién se lo llevó. Si un gerente autoriza la excepción, también queda y se le avisa.',
    haz: 'Escribe «{Prius}» en el buscador y tócalo: sale en rojo porque nadie registró su salida.',
  },
  {
    titulo: 'Un golpe, y quién traía el auto',
    persona: 'juan@demo.mx',
    carro: 'rio',
    texto:
      'Si alguien ve un rayón o un golpe, lo anota con foto desde la ficha. La app guarda quién llevó el auto la última vez y le avisa al gerente. No señala culpables: da por dónde empezar a preguntar. Al salir y al llegar también se anotan el kilometraje y la gasolina.',
    haz: 'Baja a «Golpes y daños» y toca «Anotar uno».',
  },
  {
    titulo: 'Un auto que va llegando',
    persona: 'ivan@demo.mx',
    ruta: '/escanear',
    texto:
      'Iván escanea el número de serie que viene en la puerta del auto. Si ya está en el inventario, se abre su ficha con todo. Si no, la app dice qué auto es. Cuando nadie conoce ese número, él elige el modelo una vez y los siguientes iguales salen solos. Un seminuevo no se guarda sin sus placas, escritas o en foto, y la app no deja dar de alta dos veces el mismo.',
    haz: 'Toca «Serie de uno que va llegando» y luego «Agregar este auto». Después escribe unas placas, como «JKT», y dale salida desde ahí.',
  },
  {
    titulo: 'Seminuevos listos más rápido',
    persona: 'roberto@demo.mx',
    ruta: '/',
    texto:
      'Un auto que no está listo no se vende. Roberto lava y prepara los autos en la agencia. Solo ve los que le tocan, en qué etapa van y cuáles van atrasados. Cuando un auto queda listo, la app les avisa a los vendedores.',
    haz: 'En un auto toca «Ya quedó». Pasa solo a la siguiente etapa.',
  },
  {
    titulo: 'El taller, con fecha prometida',
    persona: 'ramon@demo.mx',
    ruta: '/',
    texto:
      'Ramón trabaja en el taller. Ve qué autos tiene, cuáles vienen, qué hacerle a cada uno, para cuándo y a qué agencia regresa. No ve ventas ni clientes. Si se atrasa, la app le avisa a quien mandó el auto.',
    haz: 'La RAV4 va un día tarde. Marca lo que falta y toca «Ya quedó».',
  },
  {
    titulo: 'Papeles, gastos y ganancia',
    persona: 'alejandra@demo.mx',
    carro: 'kicks',
    texto:
      'En cada ficha se ve qué papeles faltan o están por vencer, cuánto costó el auto, qué se le ha gastado y cuánto se ganaría al venderlo. Los costos solo los ven los gerentes y Dirección: a un asesor la app ni siquiera se los manda.',
    haz: 'Baja a «Papeles» y luego a «Costos y ganancia».',
  },
  {
    titulo: 'Un auto que dejan a cuenta',
    persona: 'ivan@demo.mx',
    ruta: '/avaluos',
    texto:
      'El asesor pide el avalúo desde su celular. Iván, el valuador, revisa el auto punto por punto, le toma fotos y anota cuánto se ofrece. Si el cliente acepta, el auto entra solo al inventario con todos sus datos.',
    haz: 'Abre el Vento 2018, marca los ocho puntos y pon la oferta.',
  },
  {
    titulo: 'El panel de un vendedor',
    persona: 'luis@demo.mx',
    ruta: '/',
    texto:
      'Luis ve lo suyo y nada más: cuánto lleva vendido, a quién llamar hoy, sus citas, sus apartados y en qué va cada cliente. No ve cuánto vende la agencia. Si un cliente busca un auto que no hay, la app avisa en cuanto entra uno en cualquier agencia. Dos asesores no pueden llevar el mismo teléfono.',
    haz: 'En la computadora, arrastra a un cliente a otra columna. Luego abre a Gabriela Santos: ya hay un auto como el que busca. Toca «Anotar qué pasó».',
  },
  {
    titulo: 'Pedirle un auto a otra agencia',
    persona: 'alejandra@demo.mx',
    ruta: '/solicitudes',
    texto:
      'Luis pidió un auto que está en la agencia de Alejandra. Ella responde aquí, sin llamadas ni mensajes perdidos, y Luis se entera al momento. Cuando el auto sale, el pedido se cierra solo.',
    haz: 'Toca «Sí, lo mandamos».',
  },
  {
    titulo: 'Citas y pruebas de manejo',
    persona: 'luis@demo.mx',
    ruta: '/citas',
    texto:
      'Luis ve quién viene, a qué hora y a ver qué auto. Para salir a una prueba de manejo tiene que confirmar que revisó la licencia. Mientras el auto anda afuera nadie lo puede mover ni vender, y si tarda más de una hora se avisa al gerente.',
    haz: 'Toca «Ya regresó» en la {RAV4} y anota qué le pareció al cliente.',
  },
  {
    titulo: 'El cliente pide su cita con el QR',
    persona: 'luis@demo.mx',
    carro: '{Yaris Sedán}',
    subruta: '/ficha',
    texto:
      'Esto ve un cliente que escanea el auto: fotos, precio y características, nada interno. Desde ahí pide una cita, una prueba de manejo o que le llamen. Le llega en ese momento a un asesor de esa agencia, y la cita queda «Por confirmar» hasta que habla con él.',
    haz: 'Baja, llena los datos y toca «Agendar cita». Luego toca «Volver» arriba y entra a «Citas» para verla.',
  },
  {
    titulo: 'Cotización con crédito',
    persona: 'luis@demo.mx',
    carro: '{Corolla Cross}',
    subruta: '/cotizar',
    texto:
      'Con el cliente enfrente, Luis mueve el enganche y el plazo, y la mensualidad cambia al momento. Al final sale una hoja con el nombre y los colores del grupo para mandarla por WhatsApp o imprimirla. La tasa y la comisión las pone la gerencia; aquí son de ejemplo.',
    haz: 'Escribe un nombre, elige 48 meses y toca «Hacer la cotización».',
  },
  {
    titulo: 'Entregar sin que falte nada',
    persona: 'oscar@demo.mx',
    carro: 'creta',
    texto:
      'Un auto vendido no se entrega hasta completar su lista: pago, factura, placas, lavado y llaves. Queda quién marcó cada cosa, y el cliente firma de recibido con el dedo en la misma pantalla.',
    haz: 'Marca «Factura» y «Llaves y accesorios», toca «Entregar y firmar» y dibuja una firma.',
  },
  {
    titulo: 'Quién se queda de guardia',
    persona: 'luis@demo.mx',
    ruta: '/guardias',
    texto:
      'Cada agencia tiene su semana: quién cierra, quién abre y quién cubre el fin de semana. La app suma las horas de cada persona para repartir parejo. Si alguien no puede, le pide a un compañero que lo cubra, y la guardia sigue siendo suya hasta que el otro acepte.',
    haz: 'Héctor le pidió a Luis que lo cubra: toca «Sí, yo la cubro».',
  },
  {
    titulo: 'Avisos en el celular',
    persona: 'luis@demo.mx',
    ruta: '/avisos',
    texto:
      'A cada quien le llega solo lo que le toca: un auto que viene en camino, un apartado por vencer, una cita, una guardia, un avalúo con oferta. Aquí salen como tarjeta arriba de la pantalla; en la versión real también llegan con la app cerrada.',
    haz: 'Toca uno de los avisos: abre directo la pantalla que corresponde.',
  },
  {
    titulo: 'Quién puede hacer qué',
    persona: 'fernanda@demo.mx',
    ruta: '/permisos',
    texto:
      'Hay puestos con jerarquía: dirección, gerentes, valuadores, asesores, patio y caseta. Un gerente de nuevos no edita seminuevos, y un asesor de nuevos sí puede apartar y vender un seminuevo. Un asesor solo ve sus ventas; el gerente de seminuevos, las de seminuevos, y el de nuevos, las de nuevos. Cada quien administra solo a quien está debajo de su puesto.',
  },
  {
    titulo: 'Todo queda registrado',
    ruta: '/movimientos',
    texto:
      'La bitácora de traslados dice de dónde salió cada auto, a dónde fue, quién lo llevó, quién lo recibió y cuánto tardó. Se filtra por agencia, persona y fechas, y se descarga en Excel.',
  },
  {
    titulo: 'Cuánto se vende y cuánto se gana',
    persona: 'fernanda@demo.mx',
    ruta: '/ventas',
    texto:
      'Ventas por mes, por agencia y por asesor, la ganancia y cuántos días tarda en venderse cada auto, comparado con el periodo anterior. Cada gerente pone cómo se pagan las comisiones y elige qué quiere ver. Solo ve lo de sus agencias.',
    haz: 'Baja a «Comisiones» y toca «Cambiar comisiones». Luego toca «Personalizar».',
  },
  {
    titulo: 'Lo que cuesta un auto parado',
    persona: 'fernanda@demo.mx',
    ruta: '/rotacion',
    texto:
      'Cada día que un auto no se vende cuesta intereses y gastos. La app lo calcula auto por auto, explica de dónde sale la cuenta y dice qué conviene hacer según los días que lleva. La tasa y los gastos son de ejemplo: cada grupo pone los suyos.',
    haz: 'Toca «Más de 90 días» para ver esos autos y la recomendación.',
  },
  {
    titulo: '¿De verdad sirve?',
    persona: 'fernanda@demo.mx',
    ruta: '/resultados',
    texto:
      'Al terminar la prueba no hay que adivinar: aquí se ve cuánta gente la usa, qué parte de las salidas tuvo registro, si los conteos cuadran y cuánto tiempo se ahorra buscando autos. Estas cifras son de ejemplo; las reales las mide tu propia gente.',
    haz: 'Toca «Medir» para enseñar el cronómetro.',
  },
  {
    titulo: 'A la medida de cada grupo',
    persona: 'fernanda@demo.mx',
    ruta: '/configuracion',
    texto:
      'Se puede empezar solo con ubicación, traslados, llaves, conteos y caseta, y prender lo demás cuando la gente ya le agarró el modo. Lo apagado desaparece para todos y no se borra nada.',
    haz: 'Toca «Solo lo básico, para empezar», mira cómo se acorta el menú y luego «Prender todo».',
  },
  {
    titulo: 'Tus datos son tuyos',
    persona: 'admin@demo.mx',
    ruta: '/datos',
    texto:
      'El día 1 de cada mes la app hace sola un Excel con ventas, comisiones, inventario y taller de cada agencia. Las fotos de autos ya entregados se borran al cumplir su plazo, con aviso antes, para que no se llene. Dirección ve quién entró y desde qué equipo, y entra con un código de su celular además de su contraseña.',
    haz: 'Baja el Excel del último mes y luego toca «Fotos» y «Accesos».',
  },
  {
    titulo: 'Subir todo el inventario de una vez',
    persona: 'fernanda@demo.mx',
    ruta: '/importar',
    texto:
      'No hay que capturar auto por auto: se sube el Excel que la agencia ya tiene. La app reconoce las columnas, separa los repetidos y los que traen errores, y no guarda nada hasta que se confirma. Después imprime las etiquetas de todos juntos.',
    haz: 'Toca «Bajar plantilla» para enseñar qué datos lleva.',
  },
  {
    titulo: 'Un QR en cada auto',
    persona: 'fernanda@demo.mx',
    carro: '{Corolla Cross}',
    subruta: '/etiqueta',
    texto:
      'Cada auto lleva su etiqueta en el parabrisas. Si un visitante la escanea con su celular, ve la información de ese auto y puede pedir una cita: ni placas, ni VIN, ni notas, ni otros autos. No instala nada ni crea una cuenta. Al personal, el mismo código le abre la ficha interna.',
    haz: 'Escanea el código de la pantalla con tu celular. Si no tienes otro a la mano, toca «Ver la página que abre».',
  },
  {
    titulo: 'Agregar y quitar agencias',
    persona: 'fernanda@demo.mx',
    ruta: '/ubicaciones',
    texto:
      'El grupo maneja sus propios lugares: agrega una agencia, un patio o un taller cuando abre, le cambia el nombre o los datos y lo quita cuando cierra. Si todavía tiene autos o personal, los pasa todos a otra agencia de una vez. Su historial se conserva.',
    haz: 'Toca «Agregar», ponle nombre, toca el mapa y guarda. Después toca «Cambiar nombre o datos» para ponerle otro.',
  },
  {
    titulo: 'Cómo se pondría en marcha',
    persona: 'fernanda@demo.mx',
    ruta: '/personal',
    texto:
      '1) Recibes la app lista, con tu nombre, tu logo, tus colores y tus datos aparte. 2) Das de alta tus agencias, talleres y personal. 3) Se cargan los autos y se imprimen las etiquetas. 4) Una semana antes se mide cuánto tardan hoy en encontrar un auto. 5) Se prueba en una sola agencia, con lo básico y metas por escrito, antes de abrirla a todas.',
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
  const { yo, entrarDemo } = useSesion();
  const navegar = useNavigate();
  const [paso, setPaso] = useState<number | null>(leerPaso);
  const [chico, setChico] = useState(false);
  const [lista, setLista] = useState(false);
  const [preparando, setPreparando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ir = useCallback(
    async (i: number, reiniciar = false) => {
      const p = PASOS[i];
      if (!p) return;
      setPaso(i);
      guardarPaso(i);
      setChico(false);
      setLista(false);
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
        if (persona && (reiniciar || yo?.email !== persona)) await entrarDemo(persona);
        if (p.carro) {
          const lista = await api<{ id: string; delivered_at: string | null }[]>(`/carros?estado=todos&q=${encodeURIComponent(conNombres(p.carro))}`);
          // Primero los que siguen en la agencia (hay vendidos del mismo modelo)
          const c = lista.find((x) => !x.delivered_at) ?? lista[0];
          navegar(c ? `/carros/${c.id}${p.subruta ?? ''}` : `/buscar?q=${encodeURIComponent(conNombres(p.carro))}`);
        } else if (p.ruta) {
          navegar(conNombres(p.ruta));
        }
        window.scrollTo({ top: 0 });
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setPreparando(false);
      }
    },
    [entrarDemo, navegar, yo?.email],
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
          <button type="button" onClick={() => (setLista(!lista), setChico(false))} aria-expanded={lista} aria-label="Ver todos los pasos" className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white/10 px-2 py-0.5 text-xs font-bold text-white hover:bg-white/20">
            <ListOrdered className="size-3.5" /> {paso + 1} de {PASOS.length}
          </button>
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
        {lista && !chico && (
          <ol className="max-h-[45dvh] overflow-y-auto p-2">
            {PASOS.map((x, i) => (
              <li key={i}>
                <button
                  type="button"
                  disabled={preparando}
                  aria-current={i === paso ? 'step' : undefined}
                  className={`flex w-full gap-2 rounded-lg px-2 py-1.5 text-left text-sm ${i === paso ? 'bg-marca-50 font-bold text-marca-900' : 'text-slate-700 hover:bg-slate-50'}`}
                  onClick={() => ir(i)}
                >
                  <span className="w-5 shrink-0 text-right text-slate-400 tabular-nums">{i + 1}</span> {conNombres(x.titulo)}
                </button>
              </li>
            ))}
          </ol>
        )}
        {!lista && !chico && (
          <div className="max-h-[38dvh] overflow-y-auto px-4 pt-3 pb-2 md:max-h-none">
            <h2 className="text-base leading-snug font-extrabold text-slate-900">{conNombres(p.titulo)}</h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">{conNombres(p.texto)}</p>
            {p.haz && (
              <p className="mt-2 rounded-xl bg-oro-100 px-3 py-2 text-sm text-slate-800">
                <b>Muéstralo:</b> {conNombres(p.haz)}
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
