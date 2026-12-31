import { Check, ChevronDown, Circle, LifeBuoy, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import type { Permiso } from '../../shared/permisos';
import { alcanceTotal } from '../../shared/roles';
import { normalizar } from '../../shared/texto';
import { api } from '../api';
import { Encabezado, Vacio } from '../componentes/ui';
import { useSesion } from '../sesion';
import { useDatos } from '../util';

interface Tema {
  p: string;
  r: string;
  ir?: [string, string];
  /** Solo a quien tiene alguno de estos permisos */
  ve?: Permiso[];
  modulo?: string;
}
const TEMAS: Tema[] = [
  { p: '¿Cómo encuentro un auto?', r: 'Escribe el modelo, el color, las placas o el número de inventario. También puedes escanear su etiqueta o su número de serie. La ficha dice dónde está, en qué cajón y quién tiene las llaves.', ir: ['/buscar', 'Buscar un auto'] },
  { p: 'Llegó un auto que no está en la app', r: 'Escanea su número de serie. Si ya estaba, se abre su ficha. Si no, la app te dice qué auto es y tocas «Agregar este auto». Si no conoce el modelo, elígelo de la lista: los siguientes iguales salen solos. Un seminuevo lleva sus placas escritas o en foto.', ir: ['/escanear', 'Escanear un auto'], ve: ['carros.agregar', 'carros.vender'] },
  { p: '¿Cómo le cambio el precio a un auto?', r: 'Abre su ficha y toca «Cambiar precio». Queda tu nombre en el historial. Un asesor solo cambia el de los autos de su agencia.', ve: ['carros.vender', 'carros.editar', 'carros.agregar'] },
  { p: 'Un cliente pidió una cita con el QR', r: 'Te llega un aviso. En «Citas» sale como «Por confirmar»: escríbele por WhatsApp desde ahí y toca «Ya la confirmé».', ir: ['/citas', 'Ver citas'], ve: ['carros.vender'], modulo: 'citas' },
  { p: 'Solo tengo las placas', r: 'Toca el botón de aquí abajo y escribe unas letras o números. Ahí mismo le das salida o entrada y, si te toca, anotas sus llaves, una cita, su precio o un golpe.', ir: ['/escanear?placas', 'Buscar por placas'], ve: ['carros.mover', 'carros.vender', 'carros.editar'] },
  { p: 'Me voy a llevar un auto, ¿qué hago?', r: 'Abre su ficha, toca «Registrar salida», elige a dónde va y anota el kilometraje. Hazlo antes de arrancar: en caseta revisan que tenga registro.', ve: ['carros.mover'] },
  { p: 'Llegó un auto a mi agencia', r: 'Abre su ficha y toca «Confirmar llegada». Dale una vuelta: si trae un golpe nuevo, marca la casilla para anotarlo en ese momento.', ve: ['carros.mover'] },
  { p: 'El auto no está donde dice la app', r: 'Búscalo, abre su ficha y toca «Avisar». Di dónde lo viste, o que no lo encuentras. Un gerente lo corrige.' },
  { p: 'No tengo señal en el patio', r: 'Registra igual. La salida o la llegada se guarda en tu teléfono y se manda sola cuando vuelve la señal. No cierres tu sesión antes de que se mande.', ve: ['carros.mover'] },
  { p: 'Ya quedó un auto que estaba preparando', r: 'En tu panel toca «Ya quedó». Pasa solo a la siguiente etapa y, en la última, les avisa a los asesores que ya se puede vender.', ir: ['/', 'Ir a mi panel'], ve: ['autos.preparar'], modulo: 'preparacion' },
  { p: '¿Cómo marco lo que ya le hice a un auto?', r: 'En la orden toca cada cosa de la lista. Si encuentras otra, toca «Falta algo más». Cuando todo esté marcado, toca «Ya quedó».', ir: ['/taller', 'Ver el taller'], ve: ['taller.trabajar'], modulo: 'taller' },
  { p: '¿Cómo pongo las comisiones?', r: 'En «Reporte de ventas» baja a «Comisiones» y toca «Cambiar comisiones». Puede ser un porcentaje del precio, de la ganancia o una cantidad fija por auto, con bono si quieres, para todos o para una persona.', ir: ['/ventas', 'Ver el reporte'], ve: ['usuarios.agencia', 'usuarios.gestionar'], modulo: 'ventas' },
  { p: '¿Cómo se calcula lo que cuesta un auto parado?', r: 'Son los intereses del dinero que costó el auto, más un gasto fijo por día. Esa pantalla trae un ejemplo con un auto tuyo. La tasa y el gasto los pone Dirección.', ir: ['/rotacion', 'Ver autos parados'], ve: ['costos.ver'], modulo: 'rotacion' },
  { p: 'Encontré un golpe', r: 'En la ficha del auto, baja a «Golpes y daños» y toca «Anotar uno». Toma la foto ahí mismo. La app guarda quién lo trajo la última vez y le avisa al gerente.', modulo: 'danos' },
  { p: '¿Cómo anoto las llaves?', r: 'En la ficha del auto, toca «Llaves» y elige si las tienes tú, otra persona o el tablero. Si las traes muchas horas sin usarlas, te llega un recordatorio.', ir: ['/llaves', 'Ver llaves'] },
  { p: '¿Cómo paso lista en el patio?', r: 'Entra a «Conteo de patio» y escanea cada auto, o márcalos en la lista. Al terminar te dice cuáles faltan y cuáles sobran.', ir: ['/conteo/mia', 'Empezar un conteo'], ve: ['carros.mover'] },
  { p: 'Un cliente preguntó por un auto', r: 'Agrégalo a «Seguimiento de clientes» con lo que busca y cuándo llamarle. Si no tienes ese auto, te avisamos cuando entre uno.', ir: ['/prospectos', 'Ver mis clientes'], ve: ['carros.vender'], modulo: 'prospectos' },
  { p: 'El auto que quiere mi cliente está en otra agencia', r: 'Abre la ficha del auto y toca «Pedirlo para mi agencia». Le llega al gerente de allá y te avisamos qué responde.', ir: ['/solicitudes', 'Ver pedidos'], ve: ['carros.vender', 'carros.mover'], modulo: 'solicitudes' },
  { p: '¿Cómo saco un auto a prueba de manejo?', r: 'Revisa la licencia del cliente, abre la ficha del auto y toca «Prueba de manejo». Al volver, toca «Ya regresó».', ve: ['carros.vender'], modulo: 'citas' },
  { p: 'En caseta sale rojo', r: 'Ese auto no tiene registro de salida. Pide a quien lo lleva que lo registre ahí mismo. Si un gerente autoriza la salida, escribe quién fue y firma.', ir: ['/caseta', 'Ir a caseta'], ve: ['caseta.revisar'], modulo: 'caseta' },
  { p: 'Alguien de mi equipo olvidó su contraseña', r: 'En «Personal», abre a la persona y toca «Dar contraseña temporal». Dísela en persona: sirve 24 horas y al entrar tiene que poner una suya.', ir: ['/personal', 'Ir a Personal'], ve: ['usuarios.agencia', 'usuarios.gestionar'] },
  { p: 'Olvidé mi contraseña', r: 'Pídele a tu gerente una contraseña temporal. Con ella entras y pones una nueva. Para cambiar la que ya tienes, ve a «Mi cuenta».', ir: ['/cuenta', 'Mi cuenta'] },
  { p: 'Alguien ya no trabaja aquí', r: 'En «Personal», abre a la persona y cambia su cuenta a «Desactivada». Se cierra su sesión al momento y su historial se conserva.', ve: ['usuarios.agencia', 'usuarios.gestionar'] },
  { p: '¿Cómo recibo avisos en el celular?', r: 'Instala la app y luego prende los avisos en la pantalla de «Avisos». En iPhone hay que instalarla primero.', ir: ['/avisos', 'Ir a Avisos'] },
  { p: 'Un cliente pide que borre sus datos', r: 'En «Datos y seguridad», «Clientes», búscalo por teléfono, marca lo que es suyo y bórralo. Los datos de una venta se conservan.', ir: ['/datos?ver=clientes', 'Ir a Datos y seguridad'], ve: ['usuarios.gestionar'] },
];

export function Ayuda() {
  const { yo, usa } = useSesion();
  const [q, setQ] = useState('');
  const t = normalizar(q);
  const temas = TEMAS.filter((x) => (!x.ve || x.ve.some((p) => yo?.permissions.includes(p))) && (!x.modulo || usa(x.modulo)) && (!t || normalizar(`${x.p} ${x.r}`).includes(t)));
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Encabezado titulo="Ayuda" subtitulo="Cómo se hace lo de todos los días." />
      {yo && alcanceTotal(yo) && <PrimerosPasos />}
      <label className="relative block">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
        <input className="entrada pl-9" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="¿Qué necesitas?" aria-label="Buscar en la ayuda" />
      </label>
      {temas.length ? (
        <div className="tarjeta divide-y divide-slate-100 overflow-hidden">
          {temas.map((x) => (
            <details key={x.p} className="group">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 font-semibold text-slate-900 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
                <span className="flex-1">{x.p}</span>
                <ChevronDown className="size-4 shrink-0 text-slate-400 transition group-open:rotate-180" />
              </summary>
              <div className="px-4 pb-4 text-[15px] text-slate-700">
                {x.r}
                {x.ir && (
                  <Link to={x.ir[0]} className="mt-2 block text-sm font-semibold text-marca-700 underline">
                    {x.ir[1]}
                  </Link>
                )}
              </div>
            </details>
          ))}
        </div>
      ) : (
        <Vacio icono={<LifeBuoy className="size-7" />} titulo="No hay ayuda sobre eso" texto="Prueba con otra palabra o pregúntale a tu gerente." />
      )}
    </div>
  );
}

interface Arranque {
  agencias: number;
  sin_mapa: number;
  personas: number;
  gerentes: number;
  autos: number;
  conteos: number;
  traslados: number;
  medidas: number;
  privacidad: boolean;
}

/** Lo que falta para estrenar la app. En el inicio (`corto`) desaparece cuando ya está todo. */
export function PrimerosPasos({ corto }: { corto?: boolean }) {
  const { datos: d } = useDatos(() => api<Arranque>('/datos/arranque'), []);
  if (!d) return null;
  const pasos: [boolean, string, string, string][] = [
    [d.agencias > 0 && !d.sin_mapa, 'Agrega tus agencias y ponlas en el mapa', '/ubicaciones', d.sin_mapa ? `Faltan ${d.sin_mapa} en el mapa` : ''],
    [d.gerentes > 0, 'Aprueba las cuentas de tus gerentes', '/personal', 'Cada quien se registra y tú lo apruebas'],
    [d.autos > 0, 'Sube tu inventario desde Excel', '/importar', ''],
    [d.medidas > 0, 'Mide cuánto tardan hoy en encontrar un auto', '/resultados', 'Antes de usar la app, para poder comparar'],
    [d.traslados > 0, 'Registra el primer traslado', '/buscar', 'Antes imprime las etiquetas y ponlas en los autos'],
    [d.conteos > 0, 'Haz el primer conteo de patio', '/conteo/mia', ''],
    [d.privacidad, 'Llena tu aviso de privacidad', '/configuracion', 'Antes de guardar datos de clientes'],
  ];
  const hechos = pasos.filter((p) => p[0]).length;
  if (corto && hechos === pasos.length) return null;
  const vista = corto ? pasos.filter((p) => !p[0]).slice(0, 1) : pasos;
  return (
    <section className="tarjeta p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-bold text-slate-900">Primeros pasos</h2>
        <span className="text-sm text-slate-500 tabular-nums">
          {hechos} de {pasos.length}
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200">
        <div className="h-full rounded-full bg-exito-600" style={{ width: `${(hechos / pasos.length) * 100}%` }} />
      </div>
      <ul className="mt-2">
        {vista.map(([ok, nombre, a, detalle]) => (
          <li key={nombre}>
            <Link to={a} className="flex items-start gap-3 rounded-lg py-2 hover:bg-slate-50">
              {ok ? <Check className="mt-0.5 size-5 shrink-0 text-exito-600" aria-label="Hecho" /> : <Circle className="mt-0.5 size-5 shrink-0 text-slate-300" aria-label="Falta" />}
              <span className="min-w-0">
                <span className={`block text-[15px] font-medium ${ok ? 'text-slate-500' : 'text-slate-900'}`}>{nombre}</span>
                {!ok && detalle && <span className="block text-sm text-slate-500">{detalle}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {corto && (
        <Link to="/ayuda" className="text-sm font-semibold text-marca-700 underline">
          Ver todos los pasos
        </Link>
      )}
    </section>
  );
}
