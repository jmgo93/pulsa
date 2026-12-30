import type { Sitio } from './conexion.ts';

/** Descarga con lo más antiguo que hay: las teles de 2016 no tienen `fetch`. */
export const trae = (ruta: string): Promise<ArrayBuffer> => new Promise((si, no) => {
  const x = new XMLHttpRequest();
  x.open('GET', ruta);
  x.responseType = 'arraybuffer';
  x.onload = () => { if (x.status === 200) si(x.response as ArrayBuffer); else no(new Error(`${ruta}: ${x.status}`)); };
  x.onerror = () => no(new Error(ruta));
  x.send();
});
export const traeJson = (ruta: string): Promise<unknown> => trae(ruta).then((b) => JSON.parse(new TextDecoder().decode(new Uint8Array(b))) as unknown);

/**
 * Todas las voces de un ritmo van en un solo archivo: se baja una vez y ya no hace falta la red.
 * No se puede pedir solo un trozo: GitHub Pages lo comprime, y el trozo sería del archivo comprimido.
 */
export const creaTomos = (): { readonly pieza: (s: Sitio) => Promise<ArrayBuffer>; readonly adelanta: () => void } => {
  const tomos: Partial<Record<Sitio['ritmo'], Promise<ArrayBuffer>>> = {};
  const tomo = (r: Sitio['ritmo']): Promise<ArrayBuffer> => (tomos[r] ??= trae(`voz-${r}.bin`).catch((e: unknown) => { delete tomos[r]; throw e; }));
  return { pieza: (s) => tomo(s.ritmo).then((b) => b.slice(s.desde, s.hasta)), adelanta: () => { void tomo('normal').catch(() => undefined); } };
};
