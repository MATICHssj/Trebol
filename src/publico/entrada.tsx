// Entrada ligera para quien escanea un QR sin ser del personal: solo carga la ficha del auto, no la app completa.
import { StrictMode } from 'react';
import type { Root } from 'react-dom/client';
import type { Marca } from '../../shared/cliente';
import { api } from '../api';
import { aplicarMarca, recordarMarca } from '../grupo';
import { DEMO } from '../modo';
import { fichaDelEnlace } from './enlaces';
import { FichaQR } from './FichaQR';

export async function montarFicha(raiz: Root, id: string) {
  const enlace = DEMO ? fichaDelEnlace(window.location.hash, id) : null;
  if (enlace) aplicarMarca(enlace.marca);
  // Los colores de la agencia se aplican en cuanto llegan; la ficha no espera por ellos
  else if (!DEMO) api<Partial<Marca>>('/marca').then(recordarMarca).catch(() => {});
  raiz.render(
    <StrictMode>
      <FichaQR id={id} carro={enlace?.carro} />
    </StrictMode>,
  );
}
