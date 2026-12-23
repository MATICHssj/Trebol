// Datos de ejemplo de la demostración, con los lugares del cliente con el que se compiló (clientes/<id>.json).
import { personasDemo, ponerNombres, sentenciasDemo as sentencias, type OpcionesDemo } from '../../shared/demo';
import { CLIENTE } from '../grupo';

export const sentenciasDemo = (o: Omit<OpcionesDemo, 'lugares'>) => sentencias({ ...o, lugares: CLIENTE.lugares });

/** Personas de la demostración, para entrar con un toque. */
export const USUARIOS_DEMO = personasDemo(CLIENTE.lugares);

/** Pone el nombre de los lugares en un texto: «Gerente de {honda}». */
export const conLugares = ponerNombres(CLIENTE.lugares);
