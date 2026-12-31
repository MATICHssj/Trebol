import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { agencias } from './rutas/agencias';
import { altasBajas, carros, fotosPublicas, movimientos, reportes } from './rutas/carros';
import { cuentas } from './rutas/cuentas';
import { espacio } from './rutas/espacio';
import { publico } from './rutas/publico';
import { registro } from './rutas/registro';
import { panel } from './rutas/panel';
import { resumen } from './rutas/resumen';
import { usuarios } from './rutas/usuarios';
import { recordatorios } from './avisos';
import { avaluos } from './rutas/avaluos';
import { avisos } from './rutas/avisos';
import { citas } from './rutas/citas';
import { cotizaciones } from './rutas/cotizaciones';
import { guardias } from './rutas/guardias';
import { montarImportar } from './rutas/importar';
import { montarOperacion, papeles } from './rutas/operacion';
import { taller } from './rutas/taller';
import { ventas } from './rutas/ventas';
import { ajustes, busquedas, caseta, preparacion, resultados, rotacion } from './rutas/control';
import { prospectos } from './rutas/prospectos';
import { danos, solicitudes } from './rutas/cuidado';
import { datos } from './rutas/datos';
import { mesa } from './rutas/mesa';
import { modulosApagados } from './ajustes';
import { mantenimiento } from './borrado';
import { MODULO_DE_RUTA, MODULOS } from '../shared/control';
import type { App, Env } from './tipos';

const app = new Hono<App>().basePath('/api');
montarOperacion(carros);
montarImportar(carros);

app.use('*', async (c, next) => {
  await next();
  if (!c.res.headers.has('Cache-Control')) c.res.headers.set('Cache-Control', 'no-store');
  c.res.headers.set('X-Content-Type-Options', 'nosniff');
});

// Un módulo apagado no responde aunque alguien conozca su dirección. Una prueba de manejo en curso siempre se puede cerrar.
app.use('*', async (c, next) => {
  const ruta = c.req.path.split('/')[2] ?? '';
  const modulo = Object.hasOwn(MODULO_DE_RUTA, ruta) ? MODULO_DE_RUTA[ruta] : null;
  if (modulo && !c.req.path.endsWith('/regreso') && (await modulosApagados(c.env.DB)).includes(modulo)) {
    throw new HTTPException(403, { message: `«${MODULOS.find((m) => m.clave === modulo)?.nombre}» está apagado en esta app. Lo prende Dirección en Configuración.` });
  }
  await next();
});

app.route('/', cuentas);
app.route('/fotos', fotosPublicas);
app.route('/usuarios', usuarios);
app.route('/agencias', agencias);
app.route('/carros', carros);
app.route('/reportes', reportes);
app.route('/movimientos', movimientos);
app.route('/altas-bajas', altasBajas);
app.route('/citas', citas);
app.route('/taller', taller);
app.route('/papeles', papeles);
app.route('/avaluos', avaluos);
app.route('/cotizaciones', cotizaciones);
app.route('/ventas', ventas);
app.route('/guardias', guardias);
app.route('/caseta', caseta);
app.route('/preparacion', preparacion);
app.route('/rotacion', rotacion);
app.route('/resultados', resultados);
app.route('/busquedas', busquedas);
app.route('/ajustes', ajustes);
app.route('/prospectos', prospectos);
app.route('/danos', danos);
app.route('/solicitudes', solicitudes);
app.route('/datos', datos);
app.route('/mesa', mesa);
app.route('/avisos', avisos);
app.route('/espacio', espacio);
app.route('/publico', publico);
app.route('/', resumen);
app.route('/', registro);
app.route('/', panel);

app.notFound((c) => c.json({ error: 'Ruta no encontrada' }, 404));

app.onError((err, c) => {
  if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
  if (err instanceof SyntaxError) return c.json({ error: 'Datos con formato inválido' }, 400);
  console.error(err);
  return c.json({ error: 'Ocurrió un error en el servidor. Intenta de nuevo.' }, 500);
});

export default {
  fetch: app.fetch,
  /** Recordatorios que nadie dispara con un botón (cada 15 minutos; ver «triggers» en wrangler.jsonc) */
  async scheduled(_: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(Promise.allSettled([recordatorios(env), mantenimiento(env)]));
  },
};
