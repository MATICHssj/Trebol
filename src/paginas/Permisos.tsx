import { ArrowRightLeft, BadgeDollarSign, Check, Handshake, Layers, MapPinned, Minus, ShieldCheck, Trash2, Truck, Users, Contact, Gauge, MoonStar, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { PERMISOS, type Permiso } from '../../shared/permisos';
import { administraPersonal, rol as datosRol, ROLES, type Rol } from '../../shared/roles';
import { api } from '../api';
import { Encabezado } from '../componentes/ui';
import { useSesion } from '../sesion';
import { useDatos } from '../util';
import { InsigniaRol } from './Usuarios';

/** A quién puede administrar cada puesto (además de lo que marcan sus permisos). */
const ADMINISTRA: Record<Rol, string> = {
  director: 'A todos, incluida Dirección',
  gerente_general: 'A todo el grupo, menos a Dirección y otros gerentes generales',
  gerente: 'Al personal de sus agencias, incluidos sus gerentes de nuevos y seminuevos',
  gerente_nuevos: 'Al personal de nuevos de sus agencias',
  gerente_seminuevos: 'Al personal de seminuevos de sus agencias',
  valuador: '—',
  vendedor: '—',
  patio: '—',
  preparador: '—',
  taller: '—',
  caseta: '—',
};

/** Con qué carros puede hacer lo que sus permisos dicen. */
const CARROS: Record<Rol, string> = {
  director: 'Todos',
  gerente_general: 'Todos',
  gerente: 'Nuevos y seminuevos',
  gerente_nuevos: 'Solo nuevos (dar de alta, editar, quitar, publicar)',
  gerente_seminuevos: 'Solo seminuevos (dar de alta, editar, quitar, publicar)',
  valuador: 'Los de su línea, si tiene una',
  vendedor: 'Aparta y vende de las dos líneas; agrega autos solo en su agencia',
  patio: 'Mueve cualquiera',
  preparador: 'Marca lo que ya quedó en los de su agencia',
  taller: 'Solo los que mandan a su taller',
  caseta: 'Solo revisa salidas',
};

const REGLAS: { icono: ReactNode; titulo: string; texto: string }[] = [
  {
    icono: <Users className="size-5" />,
    titulo: 'Cada quien administra a puestos más bajos',
    texto: 'Dirección › Gerente general › Gerente de agencia › Gerentes de nuevos y de seminuevos › Valuador, Asesor, Patio, Lavado, Taller y Caseta. Nadie se cambia su propio puesto y siempre debe quedar alguien de Dirección.',
  },
  {
    icono: <Layers className="size-5" />,
    titulo: 'La línea marca a quién y qué administra',
    texto: 'El gerente de nuevos solo manda sobre la gente de nuevos y solo da de alta, edita, quita y publica nuevos (igual el de seminuevos). Quien trabaja en las dos líneas lo administra el gerente de la agencia.',
  },
  {
    icono: <Handshake className="size-5" />,
    titulo: 'Vender no depende de la línea',
    texto: 'Un asesor de nuevos puede apartar y vender un seminuevo (y al revés): su línea es su área principal, no un límite para vender. Al apartar se anota el cliente y hasta cuándo; al vender, quién lo vendió.',
  },
  {
    icono: <BadgeDollarSign className="size-5" />,
    titulo: 'Quién pone el precio',
    texto: 'El asesor, en los autos de su agencia; el valuador y los gerentes, en los de su línea. Cada cambio queda en el historial del auto con nombre, fecha y motivo. Si lo hace un asesor o un valuador, se le avisa al gerente.',
  },
  {
    icono: <Truck className="size-5" />,
    titulo: 'Traslados con doble verificación',
    texto: 'Quien lleva un carro no confirma su propia llegada: la confirma quien lo recibe en la agencia destino (o alguien con permiso para cualquier agencia). En talleres confirma quien lo llevó o quien registró la salida.',
  },
  {
    icono: <ArrowRightLeft className="size-5" />,
    titulo: 'Sin choques',
    texto: 'Un carro no puede tener dos traslados abiertos y una persona no puede llevar dos carros a la vez. Si alguien se adelantó, la app avisa en lugar de sobrescribir.',
  },
  {
    icono: <Trash2 className="size-5" />,
    titulo: 'Quitar deja huella',
    texto: 'Quitar un carro pide el motivo y queda en altas y bajas con nombre; se puede devolver al inventario. Todo cambio a personas, carros y lugares queda en el registro de actividad.',
  },
  {
    icono: <MapPinned className="size-5" />,
    titulo: 'Agencias y lugares',
    texto: 'Si una agencia que se quita todavía tiene autos o personal, todo pasa a otra de una vez; lo hace Dirección o la gerencia general. No se puede mientras haya autos en camino o en prueba de manejo. Su historial se conserva, y solo se elimina para siempre si nunca se usó.',
  },
  {
    icono: <Wallet className="size-5" />,
    titulo: 'Los costos y la ganancia no los ve todo el personal',
    texto: 'Cuánto costó un auto, sus gastos y cuánto se gana solo lo ven gerentes y Dirección. A un asesor o a patio la app ni siquiera se los manda.',
  },
  {
    icono: <Contact className="size-5" />,
    titulo: 'Los datos de los clientes se cuidan',
    texto: 'Citas, cotizaciones y teléfonos de clientes los ven quienes venden y los gerentes. Nunca salen en la página del QR.',
  },
  {
    icono: <Gauge className="size-5" />,
    titulo: 'Pruebas de manejo con licencia',
    texto: 'Para salir a prueba hay que confirmar que se revisó la licencia. Mientras el auto anda afuera no se puede mover, vender ni quitar, y si tarda más de una hora se avisa.',
  },
  {
    icono: <MoonStar className="size-5" />,
    titulo: 'Las guardias las pone el gerente',
    texto: 'Si alguien no puede, le pide a un compañero de su agencia que la cubra; la guardia sigue siendo suya hasta que el otro acepte. Nadie puede tener dos el mismo día.',
  },
];

interface PersonaLista {
  id: string;
  name: string;
  role: Rol;
  area: string | null;
  status: string;
  permissions: Permiso[];
}

/** «¿Quién puede hacer qué?»: permisos de cada puesto, reglas que siempre aplican y quién tiene permisos distintos a su puesto. */
export function Permisos() {
  const { yo } = useSesion();
  const admin = !!yo && administraPersonal(yo);
  const personas = useDatos(() => (admin ? api<PersonaLista[]>('/usuarios') : Promise.resolve([])), [admin]);
  const distintos = (personas.datos ?? [])
    .filter((p) => p.status === 'activo')
    .map((p) => {
      const base = datosRol(p.role).permisos;
      return { p, mas: p.permissions.filter((x) => !base.includes(x)), menos: base.filter((x) => !p.permissions.includes(x)) };
    })
    .filter((x) => x.mas.length || x.menos.length);
  const nombre = (k: Permiso) => PERMISOS.find((p) => p.clave === k)?.nombre ?? k;
  const mio = yo?.role;

  return (
    <div className="space-y-6">
      <Encabezado
        titulo="¿Quién puede hacer qué?"
        subtitulo="Lo que cada puesto puede hacer de entrada. Quien administra puede ajustar los permisos de cada persona en Personal."
        atras
      />

      {yo && (
        <section className="flex flex-wrap items-center gap-2 rounded-2xl bg-marca-50 p-3.5 text-sm text-marca-900 ring-1 ring-marca-100">
          <ShieldCheck className="size-5 shrink-0" /> Tú eres <InsigniaRol rol={yo.role} linea={yo.area} />. Tu columna está marcada.
          <Link to="/cuenta" className="ml-auto font-semibold underline-offset-2 hover:underline">
            Ver mis permisos
          </Link>
        </section>
      )}

      <section className="tarjeta overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left">
                <th className="sticky left-0 z-10 w-72 bg-slate-50 px-4 py-3 font-semibold text-slate-700">Permiso</th>
                {ROLES.map((r) => (
                  <th key={r.clave} className={`px-2 py-3 text-center text-xs font-bold ${r.clave === mio ? 'bg-marca-100 text-marca-900' : 'text-slate-600'}`}>
                    {r.corto}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {PERMISOS.map((p) => (
                <tr key={p.clave}>
                  <td className="sticky left-0 z-10 bg-white px-4 py-2.5">
                    <b className="block text-slate-900">{p.nombre}</b>
                    <span className="block text-xs text-slate-500">{p.detalle}</span>
                  </td>
                  {ROLES.map((r) => (
                    <td key={r.clave} className={`px-2 text-center ${r.clave === mio ? 'bg-marca-50' : ''}`}>
                      {r.permisos.includes(p.clave) ? (
                        <Check className="mx-auto size-5 text-exito-600" aria-label="Sí" />
                      ) : (
                        <Minus className="mx-auto size-4 text-slate-300" aria-label="No" />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="bg-slate-50/60">
                <td className="sticky left-0 z-10 bg-slate-50 px-4 py-2.5">
                  <b className="block text-slate-900">Con qué carros</b>
                  <span className="block text-xs text-slate-500">Según su línea (nuevos o seminuevos)</span>
                </td>
                {ROLES.map((r) => (
                  <td key={r.clave} className={`px-2 py-2.5 text-center text-xs text-slate-700 ${r.clave === mio ? 'bg-marca-50' : ''}`}>
                    {CARROS[r.clave]}
                  </td>
                ))}
              </tr>
              <tr className="bg-slate-50/60">
                <td className="sticky left-0 z-10 bg-slate-50 px-4 py-2.5">
                  <b className="block text-slate-900">A quién administra</b>
                  <span className="block text-xs text-slate-500">Aprobar, dar puesto, línea, agencias y permisos</span>
                </td>
                {ROLES.map((r) => (
                  <td key={r.clave} className={`px-2 py-2.5 text-center text-xs text-slate-700 ${r.clave === mio ? 'bg-marca-50' : ''}`}>
                    {ADMINISTRA[r.clave]}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500 md:hidden">Desliza la tabla a los lados para ver todos los puestos.</p>
      </section>

      <section>
        <h2 className="mb-2 font-bold text-slate-900">Reglas que siempre aplican</h2>
        <div className="grid gap-2 md:grid-cols-2">
          {REGLAS.map((r) => (
            <div key={r.titulo} className="flex gap-3 rounded-2xl bg-white p-3.5 ring-1 ring-slate-200">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-marca-50 text-marca-700">{r.icono}</span>
              <span className="min-w-0">
                <b className="block text-slate-900">{r.titulo}</b>
                <span className="block text-sm text-slate-600">{r.texto}</span>
              </span>
            </div>
          ))}
        </div>
      </section>

      {admin && (
        <section>
          <h2 className="mb-1 font-bold text-slate-900">Personas con permisos distintos a los de su puesto</h2>
          <p className="mb-2 text-sm text-slate-600">Alguien les dio o quitó permisos a la medida. Cada cambio queda en su historial.</p>
          {personas.cargando && !personas.datos ? (
            <p className="text-sm text-slate-500">Cargando…</p>
          ) : distintos.length ? (
            <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
              {distintos.map(({ p, mas, menos }) => (
                <li key={p.id}>
                  <Link to={`/personas/${p.id}`} className="block px-4 py-3 hover:bg-slate-50">
                    <span className="flex flex-wrap items-center gap-2">
                      <b className="text-slate-900">{p.name}</b> <InsigniaRol rol={p.role} linea={p.area} />
                    </span>
                    <span className="mt-1 flex flex-wrap gap-1 text-xs">
                      {mas.map((x) => (
                        <span key={x} className="rounded-full bg-exito-100 px-2 py-0.5 font-semibold text-exito-800">
                          + {nombre(x)}
                        </span>
                      ))}
                      {menos.map((x) => (
                        <span key={x} className="rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-800">
                          − {nombre(x)}
                        </span>
                      ))}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-2xl bg-exito-50 p-3 text-sm text-exito-800 ring-1 ring-exito-200">Todos tienen exactamente los permisos de su puesto.</p>
          )}
        </section>
      )}
    </div>
  );
}
