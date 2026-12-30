/** La última sala en la que ha entrado este móvil, para volver con un toque. Pasadas unas horas ya no existe. `lleva`: la partida va en este mismo móvil. */
import { esObjeto } from '../dominio/validar.ts';

const CLAVE = 'pulsa.sala';
const DURA_MS = 4 * 3600_000;
export const CODIGO = /^[A-Z]{6}$/;
export type Reciente = { readonly codigo: string; readonly lleva: boolean };
export const recuerda = (codigo: string | null, lleva = false): void => { try { if (codigo) localStorage.setItem(CLAVE, JSON.stringify({ codigo, lleva, hora: Date.now() })); else localStorage.removeItem(CLAVE); } catch { /* modo privado */ } };
export const reciente = (): Reciente | null => {
  try {
    const x = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as unknown;
    return esObjeto(x) && typeof x.codigo === 'string' && CODIGO.test(x.codigo) && typeof x.hora === 'number' && Date.now() - x.hora < DURA_MS ? { codigo: x.codigo, lleva: x.lleva === true } : null;
  } catch { return null; }
};
