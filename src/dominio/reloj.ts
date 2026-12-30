export const mediana = (xs: readonly number[]): number => {
  const o = [...xs].sort((a, b) => a - b);
  return o[Math.floor((o.length - 1) / 2)] ?? 0;
};

const MARGEN_MS = 30;
export const TOPE_IDA_VUELTA_MS = 150;

/**
 * Hora aceptada de una pulsación. La ida y vuelta es la MEDIANA de las que mide el servidor, con tope:
 * así un móvil trucado no gana margen retrasando adrede alguna respuesta.
 */
export const acota = (horaCliente: number | undefined, llegada: number, idaVuelta: number, tope = TOPE_IDA_VUELTA_MS): number => {
  const rtt = Math.min(tope, Math.max(0, idaVuelta));
  const propuesta = horaCliente ?? llegada - rtt / 2;
  return Math.min(llegada, Math.max(llegada - rtt - MARGEN_MS, propuesta));
};

/** Ventana del pulsador: espera al móvil más lento de la sala, entre 120 y 250 ms. */
export const ventana = (idasVueltas: readonly number[], max = 250): number => Math.min(max, Math.max(120, Math.round(Math.max(0, ...idasVueltas) + 40)));
