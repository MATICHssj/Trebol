// Datos de ejemplo de la demostración según el grupo con el que se compiló (src/grupo.ts).
// La condición se escribe literal para que el build deje fuera los datos del otro grupo.
import { sentenciasDemo as sentenciasDalton, USUARIOS_DEMO as usuariosDalton } from '../../shared/demo-dalton';
import { sentenciasDemo as sentenciasTrebol, USUARIOS_DEMO as usuariosTrebol } from '../../shared/demo';

export const sentenciasDemo = import.meta.env.VITE_GRUPO === 'dalton' ? sentenciasDalton : sentenciasTrebol;

/** Personas de la demostración, para entrar con un toque. */
export const USUARIOS_DEMO: readonly { email: string; name: string; puesto: string; status: string }[] =
  import.meta.env.VITE_GRUPO === 'dalton' ? usuariosDalton : usuariosTrebol;
