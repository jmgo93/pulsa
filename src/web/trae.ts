import type { Sitio } from './conexion.ts';

/** Descarga con lo más antiguo que hay: las teles de 2016 no tienen `fetch`. `trozo`: solo esos bytes, si el servidor sabe darlos. */
export const trae = (ruta: string, trozo?: readonly [desde: number, hasta: number]): Promise<ArrayBuffer> => new Promise((si, no) => {
  const x = new XMLHttpRequest();
  x.open('GET', ruta);
  x.responseType = 'arraybuffer';
  if (trozo) x.setRequestHeader('Range', `bytes=${trozo[0]}-${trozo[1] - 1}`);
  x.onload = () => {
    const b = x.response as ArrayBuffer | null;
    if (!b || (x.status !== 200 && x.status !== 206)) return no(new Error(`${ruta}: ${x.status}`));
    /* Hay servidores que no entienden de trozos y lo mandan todo. */
    si(trozo && x.status === 200 ? b.slice(trozo[0], trozo[1]) : b);
  };
  x.onerror = () => no(new Error(ruta));
  x.send();
});
export const traeJson = (ruta: string): Promise<unknown> => trae(ruta).then((b) => JSON.parse(new TextDecoder().decode(new Uint8Array(b))) as unknown);

const ENTEROS = ['lento', 'normal', 'rapido', 'ametralladora'];
/**
 * Las voces de siempre de un ritmo van en un solo archivo: se baja una vez y ya no hace falta la red. De esos no se puede pedir un trozo,
 * porque GitHub Pages los comprime. De los de la enciclopedia sí: son `.mp3`, no los comprime, y se baja solo la frase que toca.
 */
export const creaTomos = (): { readonly pieza: (s: Sitio) => Promise<ArrayBuffer>; readonly adelanta: () => void } => {
  const tomos: Record<string, Promise<ArrayBuffer>> = {};
  const tomo = (r: string): Promise<ArrayBuffer> => (tomos[r] ??= trae(`voz-${r}.bin`).catch((e: unknown) => { delete tomos[r]; throw e; }));
  return {
    pieza: (s) => (ENTEROS.indexOf(s.tomo) >= 0 ? tomo(s.tomo).then((b) => b.slice(s.desde, s.hasta)) : /^e-[a-z-]{2,30}$/.test(s.tomo) ? trae(`voz-${s.tomo}.mp3`, [s.desde, s.hasta]) : Promise.reject(new Error('sin voz'))),
    adelanta: () => { void tomo('normal').catch(() => undefined); },
  };
};
