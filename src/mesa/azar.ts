/** Azar criptográfico con la API común a Node y a los navegadores. */
export const entero = (max: number): number => {
  const tope = Math.floor(0x1_0000_0000 / max) * max;
  const b = new Uint32Array(1);
  do globalThis.crypto.getRandomValues(b); while ((b[0] ?? 0) >= tope);
  return (b[0] ?? 0) % max;
};
const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export const aleatorio = (n: number): string => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(n)), (b) => ALFABETO[b & 63]).join('');
/** Sin las letras que se confunden al leerlas en la tele. */
const LETRAS = 'ACDEFGHJKMNPRTUVWXY';
export const codigoNuevo = (n: number): string => Array.from({ length: n }, () => LETRAS[entero(LETRAS.length)]).join('');
