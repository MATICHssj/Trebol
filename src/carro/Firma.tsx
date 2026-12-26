import { useEffect, useRef, useState } from 'react';

/** Recuadro para firmar con el dedo o el mouse. Entrega un PNG chico (data URI), o null si está vacío. */
export function Firma({ alCambiar }: { alCambiar: (png: string | null) => void }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const ultimo = useRef<{ x: number; y: number } | null>(null);
  const [vacia, setVacia] = useState(true);

  useEffect(() => {
    const ctx = lienzo.current!.getContext('2d')!;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a';
  }, []);

  const punto = (e: React.PointerEvent) => {
    const c = lienzo.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height };
  };
  function trazar(e: React.PointerEvent) {
    if (!ultimo.current) return;
    const ctx = lienzo.current!.getContext('2d')!;
    const p = punto(e);
    ctx.beginPath();
    ctx.moveTo(ultimo.current.x, ultimo.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ultimo.current = p;
  }
  return (
    <div className="relative">
      <canvas
        ref={lienzo}
        width={600}
        height={220}
        aria-label="Firma aquí"
        className="block h-40 w-full touch-none rounded-xl border border-slate-300 bg-white"
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          ultimo.current = punto(e);
          trazar(e);
          setVacia(false);
        }}
        onPointerMove={trazar}
        onPointerUp={() => {
          if (!ultimo.current) return;
          ultimo.current = null;
          alCambiar(lienzo.current!.toDataURL('image/png'));
        }}
        onPointerCancel={() => (ultimo.current = null)}
      />
      {vacia ? (
        <span className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-slate-400">Firma aquí con el dedo</span>
      ) : (
        <button
          type="button"
          className="absolute top-2 right-2 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
          onClick={() => {
            lienzo.current!.getContext('2d')!.clearRect(0, 0, 600, 220);
            setVacia(true);
            alCambiar(null);
          }}
        >
          Borrar
        </button>
      )}
    </div>
  );
}
