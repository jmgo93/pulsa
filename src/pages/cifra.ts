import { pbkdf2 } from '../web/pbkdf2.ts';

/** El intermediario es público: todo viaja cifrado con una clave que sale del código de la sala. */
export type Cifra = { readonly sala: string; readonly cierra: (x: unknown) => Promise<Uint8Array>; readonly abre: (b: Uint8Array) => Promise<unknown> };

const VUELTAS = 120_000;
const AES = 'AES-GCM';
const letras = (s: string): Uint8Array<ArrayBuffer> => new Uint8Array(new TextEncoder().encode(s));

const deriva = async (codigo: string): Promise<Uint8Array> => {
  const clave = letras(codigo);
  const salt = letras('pulsa/sala/v1');
  try {
    const base = await crypto.subtle.importKey('raw', clave, { name: 'PBKDF2' }, false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: { name: 'SHA-256' }, salt, iterations: VUELTAS }, base, 384));
  } catch {
    return pbkdf2(clave, salt, VUELTAS, 48);
  }
};

export const creaCifra = async (codigo: string): Promise<Cifra> => {
  const bits = await deriva(codigo);
  /* Los algoritmos, siempre como objeto: Chromium 38 no admite el nombre suelto. */
  const clave = await crypto.subtle.importKey('raw', new Uint8Array(bits.slice(0, 32)), { name: AES }, false, ['encrypt', 'decrypt']);
  return {
    sala: Array.from(bits.slice(32), (b) => `0${b.toString(16)}`.slice(-2)).join(''),
    cierra: async (x) => {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const c = new Uint8Array(await crypto.subtle.encrypt({ name: AES, iv }, clave, letras(JSON.stringify(x))));
      const r = new Uint8Array(12 + c.length);
      r.set(iv);
      r.set(c, 12);
      return r;
    },
    abre: async (b) => JSON.parse(new TextDecoder().decode(new Uint8Array(await crypto.subtle.decrypt({ name: AES, iv: b.slice(0, 12) }, clave, b.slice(12))))) as unknown,
  };
};
