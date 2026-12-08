import jsQR from 'jsqr';
import { Camera, CameraOff, Flashlight, ImageUp, Search } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { Encabezado } from '../componentes/ui';

/** Extrae el id del carro de un QR de Trébol (…/c/ID o …/carros/ID). */
function idDesdeQR(texto: string): string | null {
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

export function Escanear() {
  const navegar = useNavigate();
  const video = useRef<HTMLVideoElement>(null);
  const [estado, setEstado] = useState<'iniciando' | 'activo' | 'sin-camara' | 'denegado'>('iniciando');
  const [aviso, setAviso] = useState<string | null>(null);
  const [linterna, setLinterna] = useState<{ disponible: boolean; encendida: boolean }>({ disponible: false, encendida: false });
  const [texto, setTexto] = useState('');
  const flujo = useRef<MediaStream | null>(null);

  useEffect(() => {
    let vivo = true;
    let cuadro = 0;
    const lienzo = document.createElement('canvas');
    const ctx = lienzo.getContext('2d', { willReadFrequently: true })!;

    async function iniciar() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setEstado('sin-camara');
        return;
      }
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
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

    function leer() {
      if (!vivo) return;
      const v = video.current;
      if (v && v.readyState >= 2 && v.videoWidth) {
        const escala = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
        lienzo.width = Math.round(v.videoWidth * escala);
        lienzo.height = Math.round(v.videoHeight * escala);
        ctx.drawImage(v, 0, 0, lienzo.width, lienzo.height);
        const img = ctx.getImageData(0, 0, lienzo.width, lienzo.height);
        const codigo = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
        if (codigo?.data) {
          const id = idDesdeQR(codigo.data);
          if (id) {
            navigator.vibrate?.(80);
            navegar(`/carros/${id}`);
            return;
          }
          setAviso('Ese código QR no es de un carro de Trébol.');
        }
      }
      cuadro = window.setTimeout(() => requestAnimationFrame(leer), 180);
    }

    iniciar();
    return () => {
      vivo = false;
      clearTimeout(cuadro);
      flujo.current?.getTracks().forEach((t) => t.stop());
    };
  }, [navegar]);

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
      const datos = await leerQRdeFoto(archivo);
      const id = datos ? idDesdeQR(datos) : null;
      if (id) navegar(`/carros/${id}`);
      else setAviso(datos ? 'Ese código QR no es de un carro de Trébol.' : 'No se encontró un código QR en la foto. Intenta con una foto más cercana y nítida.');
    } catch {
      setAviso('No se pudo leer la foto.');
    }
  }

  function buscar(e: FormEvent) {
    e.preventDefault();
    if (texto.trim()) navegar(`/buscar?q=${encodeURIComponent(texto.trim())}&estado=todos`);
  }

  return (
    <div className="mx-auto max-w-lg">
      <Encabezado titulo="Escanear QR" subtitulo="Apunta la cámara a la etiqueta del carro." />
      <div className="relative aspect-square overflow-hidden rounded-3xl bg-slate-900">
        <video ref={video} playsInline muted className="h-full w-full object-cover" />
        {estado === 'activo' && (
          <>
            <div className="pointer-events-none absolute inset-[18%] rounded-3xl border-4 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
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
        <ImageUp className="size-4" /> {estado === 'activo' ? 'O leer el QR desde una foto' : 'Leer el QR desde una foto'}
        <input type="file" accept="image/*" className="sr-only" onChange={(e) => desdeFoto(e.target.files?.[0])} />
      </label>

      <form onSubmit={buscar} className="mt-6">
        <label className="etiqueta">¿No tiene etiqueta? Búscalo por placas, VIN o número de inventario</label>
        <div className="flex gap-2">
          <input className="entrada" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ej. ABC-123-D" />
          <button className="btn-primario shrink-0 px-3" aria-label="Buscar">
            <Search className="size-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
