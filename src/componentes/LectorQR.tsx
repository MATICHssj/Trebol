import jsQR from 'jsqr';
import { Camera, CameraOff, Flashlight, ImageUp } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { vinDeTexto } from '../../shared/vin';
import { lectorDeBarras } from '../codigos';
import { GRUPO } from '../grupo';

/** Extrae el id del carro de un QR de Trébol (…/c/ID o …/carros/ID). */
export function idDesdeQR(texto: string): string | null {
  const m = texto.match(/\/(?:c|carros|catalogo)\/([a-z0-9]{7,32})(?:[/?#]|$)/i);
  return m ? m[1] : null;
}

/** Busca un código QR en una foto (para cuando no hay cámara en vivo). */
async function leerQRdeFoto(archivo: File): Promise<string | null> {
  const bmp = await createImageBitmap(archivo);
  for (const tam of [1200, 800, 1600]) {
    const escala = Math.min(1, tam / Math.max(bmp.width, bmp.height));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(bmp.width * escala);
    lienzo.height = Math.round(bmp.height * escala);
    const ctx = lienzo.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(bmp, 0, 0, lienzo.width, lienzo.height);
    const img = ctx.getImageData(0, 0, lienzo.width, lienzo.height);
    const codigo = jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' });
    if (codigo?.data) return codigo.data;
  }
  return null;
}

/**
 * Cámara que lee la etiqueta QR y avisa el id del carro. Con `alVin` también lee el código del número de serie (el de la puerta,
 * el parabrisas o la factura).
 * continuo: sigue leyendo después de cada código (para el conteo de patio); el mismo código no se repite en 3 segundos.
 */
export function LectorQR({ alLeer, alVin, continuo = false, className = 'aspect-square' }: { alLeer: (id: string) => void; alVin?: (vin: string) => void; continuo?: boolean; className?: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [estado, setEstado] = useState<'iniciando' | 'activo' | 'sin-camara' | 'denegado'>('iniciando');
  const [aviso, setAviso] = useState<string | null>(null);
  const [linterna, setLinterna] = useState<{ disponible: boolean; encendida: boolean }>({ disponible: false, encendida: false });
  const flujo = useRef<MediaStream | null>(null);
  const fnLeer = useRef(alLeer);
  fnLeer.current = alLeer;
  const fnVin = useRef(alVin);
  fnVin.current = alVin;
  const conBarras = !!alVin;
  const NO_ES = conBarras ? 'Ese código no es la etiqueta de un carro ni un número de serie.' : `Ese código QR no es de un carro de ${GRUPO.corto}.`;

  useEffect(() => {
    let vivo = true;
    let cuadro = 0;
    let ultimo = { id: '', t: 0 };
    let barras: Awaited<ReturnType<typeof lectorDeBarras>> | null = null;
    // Sin internet la primera vez no hay lector de barras: el QR se sigue leyendo
    if (conBarras) lectorDeBarras().then((f) => (barras = f), () => {});

    /** true si ya hay que dejar de leer */
    function recibir(textos: string[]): boolean {
      let raro = false;
      for (const texto of textos) {
        const id = idDesdeQR(texto);
        const vin = id || !fnVin.current ? null : vinDeTexto(texto);
        const clave = id ?? vin;
        if (!clave) {
          raro = true;
          continue;
        }
        if (clave === ultimo.id && Date.now() - ultimo.t <= 3000) return false;
        ultimo = { id: clave, t: Date.now() };
        navigator.vibrate?.(80);
        setAviso(null);
        if (id) fnLeer.current(id);
        else fnVin.current?.(vin!);
        return !continuo;
      }
      if (raro) setAviso(NO_ES);
      return false;
    }
    const lienzo = document.createElement('canvas');
    const ctx = lienzo.getContext('2d', { willReadFrequently: true })!;

    async function iniciar() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setEstado('sin-camara');
        return;
      }
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: conBarras ? 1920 : 1280 }, height: { ideal: conBarras ? 1080 : 720 } },
          audio: false,
        });
        if (!vivo) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        flujo.current = s;
        const pista = s.getVideoTracks()[0];
        const capacidades = (pista.getCapabilities?.() ?? {}) as { torch?: boolean };
        setLinterna({ disponible: !!capacidades.torch, encendida: false });
        if (video.current) {
          video.current.srcObject = s;
          await video.current.play().catch(() => {});
        }
        setEstado('activo');
        leer();
      } catch (e) {
        setEstado((e as Error).name === 'NotAllowedError' ? 'denegado' : 'sin-camara');
      }
    }

    async function leer() {
      if (!vivo) return;
      const v = video.current;
      if (v && v.readyState >= 2 && v.videoWidth) {
        const escala = Math.min(1, (barras ? 1600 : 720) / Math.max(v.videoWidth, v.videoHeight));
        lienzo.width = Math.round(v.videoWidth * escala);
        lienzo.height = Math.round(v.videoHeight * escala);
        ctx.drawImage(v, 0, 0, lienzo.width, lienzo.height);
        const img = ctx.getImageData(0, 0, lienzo.width, lienzo.height);
        let textos: string[] = [];
        if (barras) textos = await barras(img).catch(() => []);
        else {
          const codigo = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
          if (codigo?.data) textos = [codigo.data];
        }
        if (!vivo || recibir(textos)) return;
      }
      cuadro = window.setTimeout(() => requestAnimationFrame(leer), 180);
    }

    iniciar();
    return () => {
      vivo = false;
      clearTimeout(cuadro);
      flujo.current?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [continuo, conBarras]);

  async function alternarLinterna() {
    const pista = flujo.current?.getVideoTracks()[0];
    if (!pista) return;
    const encendida = !linterna.encendida;
    await pista.applyConstraints({ advanced: [{ torch: encendida } as MediaTrackConstraintSet] }).catch(() => {});
    setLinterna({ ...linterna, encendida });
  }

  async function desdeFoto(archivo: File | undefined) {
    if (!archivo) return;
    setAviso(null);
    try {
      const barras = conBarras ? await lectorDeBarras().catch(() => null) : null;
      const textos = (await barras?.(archivo).catch(() => [])) ?? [];
      if (!textos.length) {
        const qr = await leerQRdeFoto(archivo);
        if (qr) textos.push(qr);
      }
      const id = textos.map(idDesdeQR).find(Boolean);
      const vin = conBarras ? textos.map(vinDeTexto).find(Boolean) : null;
      if (id) fnLeer.current(id);
      else if (vin) fnVin.current?.(vin);
      else setAviso(textos.length ? NO_ES : 'No se encontró un código en la foto. Intenta con una más cercana, derecha y sin reflejos.');
    } catch {
      setAviso('No se pudo leer la foto.');
    }
  }

  return (
    <div>
      <div className={`relative overflow-hidden rounded-3xl bg-slate-900 ${className}`}>
        <video ref={video} playsInline muted className="h-full w-full object-cover" />
        {estado === 'activo' && (
          <>
            <div className={`pointer-events-none absolute ${conBarras ? 'inset-x-[6%] inset-y-[26%]' : 'inset-[18%]'} rounded-3xl border-4 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]`} />
            {linterna.disponible && (
              <button
                onClick={alternarLinterna}
                className={`absolute right-3 bottom-3 grid size-11 place-items-center rounded-full ${linterna.encendida ? 'bg-amber-300 text-slate-900' : 'bg-black/50 text-white'}`}
                aria-label="Linterna"
              >
                <Flashlight className="size-5" />
              </button>
            )}
          </>
        )}
        {estado !== 'activo' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-8 text-center text-white">
            {estado === 'iniciando' ? <Camera className="size-10 animate-pulse" /> : <CameraOff className="size-10" />}
            <p className="text-sm text-white/80">
              {estado === 'iniciando' && 'Abriendo la cámara…'}
              {estado === 'denegado' && 'No se dio permiso para usar la cámara. Actívalo en la configuración del navegador para poder escanear.'}
              {estado === 'sin-camara' && 'No se encontró una cámara disponible en este dispositivo.'}
            </p>
          </div>
        )}
      </div>
      {aviso && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{aviso}</p>}
      <label className="btn-secundario mt-3 w-full cursor-pointer">
        <ImageUp className="size-4" /> {estado === 'activo' ? 'O leer el código desde una foto' : 'Leer el código desde una foto'}
        <input type="file" accept="image/*" className="sr-only" onChange={(e) => desdeFoto(e.target.files?.[0])} />
      </label>
    </div>
  );
}
