import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { agencias } from './rutas/agencias';
import { altasBajas, carros, fotosPublicas, movimientos, reportes } from './rutas/carros';
import { cuentas } from './rutas/cuentas';
import { espacio } from './rutas/espacio';
import { marca } from './rutas/marca';
import { publico } from './rutas/publico';
import { registro } from './rutas/registro';
import { panel } from './rutas/panel';
import { resumen } from './rutas/resumen';
import { usuarios } from './rutas/usuarios';
import type { App } from './tipos';

const app = new Hono<App>().basePath('/api');

app.use('*', async (c, next) => {
  await next();
  if (!c.res.headers.has('Cache-Control')) c.res.headers.set('Cache-Control', 'no-store');
});

app.route('/', cuentas);
app.route('/fotos', fotosPublicas);
app.route('/usuarios', usuarios);
app.route('/agencias', agencias);
app.route('/carros', carros);
app.route('/reportes', reportes);
app.route('/movimientos', movimientos);
app.route('/altas-bajas', altasBajas);
app.route('/espacio', espacio);
app.route('/publico', publico);
app.route('/marca', marca);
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

export default app;
