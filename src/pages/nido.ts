import type { TraeVoz } from '../pantalla/sonido.ts';
import type { Tubo } from '../web/conexion.ts';

/** Lo que el móvil que lleva la partida le presta a la imagen de la tele que enseña dentro de su propia página. */
export type Nido = {
  readonly tubo: () => Tubo;
  readonly voz: TraeVoz;
  readonly imagen: (id: string) => string;
  /** Han tocado una respuesta en la imagen. */
  readonly toca: (opcion: number) => void;
};
