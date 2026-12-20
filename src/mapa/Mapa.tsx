import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import type { Punto, TipoUbicacion } from '../../shared/mapas';
import type { Agencia } from '../../shared/tipos';
import { DEMO } from '../modo';
import baseCdmx from './base.json';
import baseGdl from './base-gdl.json';
import { GRUPO } from '../grupo';
import { emblemaSvg } from '../componentes/Marca';

const CENTRO: L.LatLngTuple = GRUPO.centroMapa;
// Mapa base de la demo según la zona del grupo (la condición literal deja fuera del build el que no se usa)
const base = import.meta.env.VITE_GRUPO === 'dalton' ? baseGdl : baseCdmx;

// Íconos en texto SVG para los pines (Leaflet los pinta como HTML).
const svgLinea = (d: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONOS: Record<TipoUbicacion, string> = {
  agencia: emblemaSvg('#ffffff'),
  taller: svgLinea('<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>'),
  bodega: svgLinea('<path d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z"/><path d="M6 18h12"/><path d="M6 14h12"/><rect width="12" height="12" x="6" y="10"/>'),
  otro: svgLinea('<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>'),
};

const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Siglas de la marca que vende una agencia (T de Toyota, Hy de Hyundai…), para distinguir los pines. */
function siglasMarca(marca: string | null): string | null {
  const m = marca?.trim();
  if (!m) return null;
  if (/^seminuevo/i.test(m)) return 'S';
  if (m.length <= 3) return m.toUpperCase();
  return /^hyundai$/i.test(m) ? 'Hy' : m[0].toUpperCase();
}

function iconoPin(a: Agencia, seleccionado: boolean, conteos: boolean) {
  const n = a.carros ?? 0;
  const llegando = a.llegando ?? 0;
  const siglas = a.kind === 'agencia' ? siglasMarca(a.brand) : null;
  return L.divIcon({
    className: '',
    iconSize: [40, 48],
    iconAnchor: [20, 46],
    html: `<div class="pin pin-${a.kind}${seleccionado ? ' pin-sel' : ''}">
      <div class="pin-cabeza">${siglas ? `<b class="pin-siglas">${escapar(siglas)}</b>` : ICONOS[a.kind]}</div>
      ${conteos && n ? `<b class="pin-n">${n}</b>` : ''}
      ${conteos && llegando ? `<i class="pin-llegando">+${llegando}</i>` : ''}
      <span class="pin-nombre">${escapar(a.name)}</span>
    </div>`,
  });
}

const iconoNuevo = L.divIcon({
  className: '',
  iconSize: [40, 48],
  iconAnchor: [20, 46],
  html: `<div class="pin pin-nuevo"><div class="pin-cabeza">${ICONOS.otro}</div></div>`,
});

/** Mapa base dibujado (alcaldías y municipios), para cuando no hay mapas de internet. */
function dibujarBase(mapa: L.Map) {
  const capa = L.layerGroup().addTo(mapa);
  const etiquetas = L.layerGroup();
  type Municipio = { n: string; e: string; c: [number, number]; p: [number, number][][] };
  for (const m of (base as unknown as { municipios: Municipio[] }).municipios) {
    L.polygon(
      m.p.map((anillo) => anillo.map(([lng, lat]) => [lat, lng] as L.LatLngTuple)),
      { color: '#b9c8de', weight: 1, fillColor: m.e === 'cdmx' ? '#ffffff' : '#f6f8fc', fillOpacity: 1, interactive: false },
    ).addTo(capa);
    L.marker([m.c[1], m.c[0]], {
      interactive: false,
      icon: L.divIcon({ className: '', iconSize: [0, 0], html: `<span class="etiqueta-municipio">${escapar(m.n)}</span>` }),
    }).addTo(etiquetas);
  }
  const ajustar = () => (mapa.getZoom() >= 11 ? etiquetas.addTo(mapa) : etiquetas.remove());
  mapa.on('zoomend', ajustar);
  ajustar();
  mapa.attributionControl.addAttribution('Límites: CONABIO/INEGI · mapa simplificado de la demostración');
}

export interface PropsMapa {
  ubicaciones?: Agencia[];
  seleccion?: string | null;
  alElegir?: (id: string) => void;
  /** Punto editable (formulario de ubicación) */
  punto?: Punto | null;
  alMarcar?: (p: Punto) => void;
  conteos?: boolean;
  className?: string;
}

export default function Mapa({ ubicaciones = [], seleccion, alElegir, punto, alMarcar, conteos = true, className = 'h-80' }: PropsMapa) {
  const caja = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const pines = useRef<L.LayerGroup | null>(null);
  const marcaNueva = useRef<L.Marker | null>(null);
  const ajustado = useRef(false);
  const fnElegir = useRef(alElegir);
  const fnMarcar = useRef(alMarcar);
  fnElegir.current = alElegir;
  fnMarcar.current = alMarcar;

  // Crear el mapa una vez
  useEffect(() => {
    if (!caja.current) return;
    const m = L.map(caja.current, { center: CENTRO, zoom: 10, zoomControl: true, attributionControl: true, minZoom: 8, maxZoom: 18 });
    m.attributionControl.setPrefix('');
    if (DEMO) dibujarBase(m);
    else
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);
    pines.current = L.layerGroup().addTo(m);
    // De lejos solo se ven los nombres de las agencias (y el del lugar elegido), para que no se encimen.
    const nivel = () => {
      const z = m.getZoom();
      caja.current?.classList.toggle('mapa-lejos', z < 12);
      caja.current?.classList.toggle('mapa-muy-lejos', z < 10);
    };
    m.on('zoomend', nivel);
    nivel();
    m.on('click', (e: L.LeafletMouseEvent) => fnMarcar.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
    mapa.current = m;
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(caja.current);
    return () => {
      ro.disconnect();
      // Detener animaciones pendientes antes de quitar el mapa (si no, Leaflet falla al terminar un acercamiento)
      m.stop();
      m.off();
      m.remove();
      mapa.current = null;
    };
  }, []);

  // Pines de las ubicaciones
  useEffect(() => {
    const m = mapa.current;
    const g = pines.current;
    if (!m || !g) return;
    g.clearLayers();
    const conPunto = ubicaciones.filter((a) => a.lat !== null && a.lng !== null);
    for (const a of conPunto) {
      const mk = L.marker([a.lat!, a.lng!], { icon: iconoPin(a, a.id === seleccion, conteos), title: a.name, zIndexOffset: a.id === seleccion ? 1000 : 0 });
      mk.on('click', () => fnElegir.current?.(a.id));
      mk.addTo(g);
    }
    if (!ajustado.current && conPunto.length && !punto) {
      ajustado.current = true;
      m.fitBounds(L.latLngBounds(conPunto.map((a) => [a.lat!, a.lng!] as L.LatLngTuple)), { padding: [40, 40], maxZoom: 13, animate: false });
    }
  }, [ubicaciones, seleccion, conteos, punto]);

  // Centrar en la ubicación elegida
  useEffect(() => {
    const a = ubicaciones.find((x) => x.id === seleccion);
    if (a?.lat != null && a.lng != null && mapa.current) mapa.current.panTo([a.lat, a.lng]);
  }, [seleccion]); // eslint-disable-line react-hooks/exhaustive-deps

  // Punto editable
  useEffect(() => {
    const m = mapa.current;
    if (!m) return;
    if (!punto) {
      marcaNueva.current?.remove();
      marcaNueva.current = null;
      return;
    }
    if (!marcaNueva.current) {
      marcaNueva.current = L.marker([punto.lat, punto.lng], { icon: iconoNuevo, draggable: true, zIndexOffset: 2000 }).addTo(m);
      marcaNueva.current.on('dragend', () => {
        const ll = marcaNueva.current!.getLatLng();
        fnMarcar.current?.({ lat: ll.lat, lng: ll.lng });
      });
    } else marcaNueva.current.setLatLng([punto.lat, punto.lng]);
    if (!m.getBounds().pad(-0.15).contains([punto.lat, punto.lng])) m.setView([punto.lat, punto.lng], Math.max(m.getZoom(), 14));
  }, [punto?.lat, punto?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={caja} className={`mapa relative z-0 overflow-hidden rounded-2xl border border-slate-200 ${className}`} />;
}
