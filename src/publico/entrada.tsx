// Entrada ligera para quien escanea un QR sin ser del personal: solo carga la ficha del auto, no la app completa.
import { StrictMode } from 'react';
import type { Root } from 'react-dom/client';
import { usarMarcaDelEnlace } from '../grupo';
import { DEMO } from '../modo';
import { fichaDelEnlace } from './enlaces';
import { FichaQR } from './FichaQR';

export function montarFicha(raiz: Root, id: string) {
  const enlace = DEMO ? fichaDelEnlace(window.location.hash, id) : null;
  if (enlace) usarMarcaDelEnlace(enlace.marca);
  raiz.render(
    <StrictMode>
      <FichaQR id={id} carro={enlace?.carro} />
    </StrictMode>,
  );
}
