// Datos de ejemplo de la demostración, con los lugares del cliente con el que se compiló (clientes/<id>.json).
import { lugaresDemo, personasDemo, ponerNombres, sentenciasDemo as sentencias, type OpcionesDemo } from '../../shared/demo';
import { CLIENTE } from '../grupo';

export const sentenciasDemo = (o: Omit<OpcionesDemo, 'cliente'>) => sentencias({ ...o, cliente: CLIENTE });

/** Personas de la demostración, para entrar con un toque. */
export const USUARIOS_DEMO = personasDemo(CLIENTE);

/** Pone el nombre de los lugares y de los autos nuevos en un texto: «Gerente de {honda}», «La {Sienna} llegó». */
export const conNombres = ponerNombres(CLIENTE);

/** Todas las agencias venden la misma marca de nuevos */
export const UNA_MARCA = new Set(lugaresDemo(CLIENTE).filter((l) => l.kind === 'agencia' && l.brand && l.brand !== 'Seminuevos').map((l) => l.brand)).size === 1;
