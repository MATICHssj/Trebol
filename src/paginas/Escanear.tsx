import { Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { LectorQR } from '../componentes/LectorQR';
import { useNavigate } from 'react-router';
import { Encabezado } from '../componentes/ui';

export function Escanear() {
  const navegar = useNavigate();
  const [texto, setTexto] = useState('');

  function buscar(e: FormEvent) {
    e.preventDefault();
    if (texto.trim()) navegar(`/buscar?q=${encodeURIComponent(texto.trim())}&estado=todos`);
  }

  return (
    <div className="mx-auto max-w-lg">
      <Encabezado titulo="Escanear QR" subtitulo="Apunta la cámara a la etiqueta del carro." />
      <LectorQR alLeer={(id) => navegar(`/carros/${id}`)} />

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
