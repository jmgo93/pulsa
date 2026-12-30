import { esObjeto } from '../dominio/validar.ts';

/**
 * a: abrir · A: abierto · d: datos numerados · k: recibido hasta n · p/q: sonda y eco · x: cerrar · l: llamar a una tele que espera.
 * Los datos llegan siempre completos, en orden y una sola vez, aunque el intermediario pierda, repita o desordene.
 */
export type Trama = { readonly c: string; readonly t: 'a' | 'A' | 'd' | 'k' | 'p' | 'q' | 'x' | 'l'; readonly n: number; readonly d: string };
export const leeTrama = (x: unknown): Trama | null =>
  esObjeto(x) && typeof x.c === 'string' && x.c.length <= 24 && typeof x.t === 'string' && /^[aAdkpqxl]$/.test(x.t) && typeof x.n === 'number' && typeof x.d === 'string'
    ? { c: x.c, t: x.t as Trama['t'], n: x.n, d: x.d } : null;

const REENVIO_MS = 900;
export type Canal = { readonly manda: (texto: string) => void; readonly recibe: (t: Trama) => void; readonly repasa: () => void };

export const creaCanal = (envia: (t: 'd' | 'k', n: number, d: string) => void, entrega: (texto: string) => void): Canal => {
  let salida = 0;
  let entrada = 0;
  let pendientes: { n: number; d: string; en: number }[] = [];
  const guardadas: Record<number, string> = {};
  return {
    manda: (d) => { salida += 1; pendientes.push({ n: salida, d, en: performance.now() }); envia('d', salida, d); },
    recibe: (t) => {
      if (t.t === 'k') { pendientes = pendientes.filter((p) => p.n > t.n); return; }
      if (t.t !== 'd') return;
      if (t.n > entrada && t.n < entrada + 500) guardadas[t.n] = t.d;
      for (let d = guardadas[entrada + 1]; d !== undefined; d = guardadas[entrada + 1]) { entrada += 1; delete guardadas[entrada]; entrega(d); }
      envia('k', entrada, '');
    },
    repasa: () => {
      const ahora = performance.now();
      pendientes.filter((p) => ahora - p.en > REENVIO_MS).slice(0, 12).forEach((p) => { p.en = ahora; envia('d', p.n, p.d); });
    },
  };
};
