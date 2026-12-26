// La hoja de la cotización, dibujada como imagen con la marca de la agencia: así se ve igual por WhatsApp, impresa o guardada.
import { calcularCredito } from '../../shared/operacion';
import { variablesDeColor } from '../../shared/colores';
import { emblemaSvg } from '../../shared/emblema';
import type { Cotizacion } from '../../shared/tipos';
import { urlFoto } from '../api';
import { diaCorto, diaMx } from '../apoyo';
import { GRUPO } from '../grupo';
import { numero, precio } from '../util';

const W = 1080;
const H = 1480;
const M = 72;
const LETRA = 'Inter, system-ui, "Segoe UI", Roboto, sans-serif';

function cargar(src: string): Promise<HTMLImageElement | null> {
  return new Promise((ok) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => ok(null);
    img.src = src;
  });
}

export async function dibujarCotizacion(q: Cotizacion): Promise<Blob> {
  const tonos = variablesDeColor(GRUPO.color, GRUPO.acento);
  const oscuro = tonos['--color-marca-900'];
  const claro = tonos['--color-marca-50'];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100" width="200" height="200"><rect x="-50" y="-50" width="100" height="100" rx="24" fill="#fff"/>${emblemaSvg(GRUPO.emblema, GRUPO.nombre, tonos['--color-marca-700'])}</svg>`;
  const [logo, foto] = await Promise.all([
    cargar(GRUPO.logo ?? `data:image/svg+xml,${encodeURIComponent(svg)}`),
    q.car_cover ? cargar(urlFoto(q.car_cover)) : null,
    document.fonts?.load(`800 40px Inter`).catch(() => null),
  ]);
  const lienzo = document.createElement('canvas');
  lienzo.width = W;
  lienzo.height = H;
  const g = lienzo.getContext('2d')!;
  /** Escribe en una línea; si no cabe, achica la letra. Devuelve el ancho. */
  const escribir = (t: string, x: number, y: number, tam: number, peso: number, color: string, o: { alinear?: CanvasTextAlign; ancho?: number } = {}) => {
    g.fillStyle = color;
    g.textAlign = o.alinear ?? 'left';
    let s = tam;
    do {
      g.font = `${peso} ${s}px ${LETRA}`;
      if (!o.ancho || g.measureText(t).width <= o.ancho) break;
      s -= 2;
    } while (s > 18);
    g.fillText(t, x, y);
    return g.measureText(t).width;
  };

  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, W, H);
  // Encabezado con la marca
  g.fillStyle = oscuro;
  g.fillRect(0, 0, W, 190);
  let xNombre = M;
  if (logo) {
    const alto = 104;
    const ancho = Math.min(260, (logo.width / logo.height) * alto || alto);
    if (GRUPO.logo) {
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.roundRect(M - 12, 31, ancho + 24, 128, 18);
      g.fill();
    }
    g.drawImage(logo, M, 43, ancho, alto);
    xNombre = M + ancho + (GRUPO.logo ? 40 : 28);
  }
  escribir(GRUPO.nombre, xNombre, 92, 44, 800, '#ffffff', { ancho: W - M - xNombre });
  escribir([q.agency_name, q.agency_phone].filter(Boolean).join(' · '), xNombre, 136, 27, 500, 'rgba(255,255,255,.8)', { ancho: W - M - xNombre });

  let y = 262;
  escribir(`Cotización para ${q.client_name}`, M, y, 38, 700, '#0f172a', { ancho: W - 2 * M });
  y += 40;
  escribir(`${diaCorto(diaMx(q.created_at))} · Vigente hasta el ${diaCorto(q.valid_until)}`, M, y, 26, 500, '#475569');

  // El auto
  y += 38;
  const altoAuto = 230;
  g.fillStyle = claro;
  g.beginPath();
  g.roundRect(M, y, W - 2 * M, altoAuto, 28);
  g.fill();
  let xAuto = M + 36;
  if (foto) {
    const fw = 300;
    const fh = altoAuto - 40;
    const e = Math.max(fw / foto.width, fh / foto.height);
    g.save();
    g.beginPath();
    g.roundRect(M + 20, y + 20, fw, fh, 18);
    g.clip();
    g.drawImage(foto, M + 20 + (fw - foto.width * e) / 2, y + 20 + (fh - foto.height * e) / 2, foto.width * e, foto.height * e);
    g.restore();
    xAuto = M + fw + 52;
  }
  const anchoAuto = W - M - 30 - xAuto;
  escribir(q.car_label, xAuto, y + 88, 46, 800, '#0f172a', { ancho: anchoAuto });
  escribir([q.car_condition === 'nuevo' ? 'Nuevo' : 'Seminuevo', q.car_version, q.car_color].filter(Boolean).join(' · '), xAuto, y + 134, 28, 500, '#334155', { ancho: anchoAuto });
  const extra = [q.car_condition !== 'nuevo' && q.car_mileage !== null ? `${numero(q.car_mileage)} km` : null, q.car_stock ? `Ref. ${q.car_stock}` : null].filter(Boolean).join(' · ');
  if (extra) escribir(extra, xAuto, y + 176, 26, 500, '#475569', { ancho: anchoAuto });
  y += altoAuto + 62;

  const renglon = (n: string, v: string, fuerte = false) => {
    escribir(n, M, y, 30, fuerte ? 700 : 500, fuerte ? '#0f172a' : '#334155');
    escribir(v, W - M, y, 32, fuerte ? 800 : 600, '#0f172a', { alinear: 'right' });
    y += 24;
    g.fillStyle = '#e2e8f0';
    g.fillRect(M, y, W - 2 * M, 2);
    y += 48;
  };
  const r = calcularCredito({ precio: q.price, enganche: q.down, plazo: q.months, tasa: q.rate, comision: q.fee_pct });
  renglon('Precio del auto', precio(q.price)!);
  if (q.months) {
    renglon(`Enganche (${Math.round((q.down / q.price) * 100)}%)`, precio(r.enganche)!);
    renglon('Comisión por apertura, con IVA', precio(r.apertura)!);
    renglon('Pago inicial', precio(r.inicial)!, true);
    renglon('Cantidad financiada', precio(r.financiado)!);
  }
  // Lo importante, en grande
  y += 0;
  g.fillStyle = oscuro;
  g.beginPath();
  g.roundRect(M, y, W - 2 * M, 200, 28);
  g.fill();
  escribir(q.months ? `${q.months} mensualidades de` : 'De contado', M + 40, y + 66, 32, 600, 'rgba(255,255,255,.85)');
  escribir(precio(q.months ? q.monthly : q.price)!, M + 40, y + 152, 82, 800, '#ffffff');
  if (q.months) {
    escribir(`Tasa anual ${q.rate}% + IVA`, W - M - 40, y + 66, 26, 500, 'rgba(255,255,255,.8)', { alinear: 'right' });
    escribir(`Total a pagar ${precio(r.total)}`, W - M - 40, y + 150, 28, 600, 'rgba(255,255,255,.9)', { alinear: 'right' });
  }

  // Quién lo atiende y la letra chica
  escribir(['Te atiende ' + (q.seller_name ?? 'tu asesor'), q.seller_phone].filter(Boolean).join(' · '), M, H - 138, 30, 700, '#0f172a', { ancho: W - 2 * M });
  escribir(
    q.months ? 'Cotización informativa, sujeta a aprobación de crédito y a que el auto siga disponible.' : 'Cotización informativa, sujeta a que el auto siga disponible.',
    M, H - 92, 23, 400, '#475569', { ancho: W - 2 * M },
  );
  escribir('No incluye seguro, placas ni tenencia.', M, H - 58, 23, 400, '#475569');
  return new Promise((ok, mal) => lienzo.toBlob((b) => (b ? ok(b) : mal(new Error('No se pudo dibujar la hoja'))), 'image/png'));
}
