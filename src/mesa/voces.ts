import { ESTIRA } from '../dominio/lectura.ts';
import type { Fonoteca, Ritmo } from '../dominio/tipos.ts';
import type { Sitio } from '../web/conexion.ts';

export const RITMOS: readonly Ritmo[] = ['lento', 'normal', 'rapido', 'ametralladora'];
/** Texto → dónde está su grabación dentro del tomo de cada ritmo. */
export type Indice = Readonly<Record<string, Readonly<Record<Ritmo, readonly [desde: number, bytes: number, ms: number]>>>>;
/** Las de la enciclopedia son muchas: solo están a ritmo normal, un tomo por tema, y la tele las acelera o las frena. */
export type Indices = { readonly fijas: Indice; readonly tomos: readonly string[]; readonly textos: Readonly<Record<string, readonly [tomo: number, desde: number, bytes: number, ms: number]>> };
export const SIN_VOCES: Indices = { fijas: {}, tomos: [], textos: {} };

const de = <T>(x: Readonly<Record<string, T>>, k: string): T | undefined => (Object.prototype.hasOwnProperty.call(x, k) ? x[k] : undefined);

/** El nombre de cada clip es `ritmo|texto`. Solo lo ve la mesa: a la tele le llega uno al azar. */
export const fonotecaDe = (i: Indices): Fonoteca => (texto, ritmo) => {
  const fija = de(i.fijas, texto)?.[ritmo];
  if (fija) return { archivo: `${ritmo}|${texto}`, ms: fija[2] };
  const x = de(i.textos, texto);
  return x ? { archivo: `${ritmo}|${texto}`, ms: Math.round(x[3] / ESTIRA[ritmo]), ...(ritmo === 'normal' ? {} : { estira: ESTIRA[ritmo] }) } : null;
};
export const busca = (i: Indices, archivo: string): Sitio | null => {
  const corte = archivo.indexOf('|');
  const texto = archivo.slice(corte + 1);
  const ritmo = RITMOS.find((r) => r === archivo.slice(0, corte));
  if (!ritmo) return null;
  const fija = de(i.fijas, texto)?.[ritmo];
  if (fija) return { tomo: ritmo, desde: fija[0], hasta: fija[0] + fija[1] };
  const x = de(i.textos, texto);
  const tomo = x ? i.tomos[x[0]] : undefined;
  return x && tomo ? { tomo, desde: x[1], hasta: x[1] + x[2] } : null;
};
