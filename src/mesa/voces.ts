import type { Fonoteca, Ritmo } from '../dominio/tipos.ts';

export const RITMOS: readonly Ritmo[] = ['lento', 'normal', 'rapido', 'ametralladora'];
/** Texto → dónde está su grabación dentro del tomo de cada ritmo. */
export type Indice = Readonly<Record<string, Readonly<Record<Ritmo, readonly [desde: number, bytes: number, ms: number]>>>>;

/** El nombre de cada clip es `ritmo|texto`. Solo lo ve la mesa: a la tele le llega uno al azar. */
export const fonotecaDe = (indice: Indice): Fonoteca => (texto, ritmo) => {
  const e = Object.prototype.hasOwnProperty.call(indice, texto) ? indice[texto]?.[ritmo] : undefined;
  return e ? { archivo: `${ritmo}|${texto}`, ms: e[2] } : null;
};
export const busca = (indice: Indice, archivo: string): { readonly ritmo: Ritmo; readonly desde: number; readonly hasta: number } | null => {
  const corte = archivo.indexOf('|');
  const ritmo = RITMOS.find((r) => r === archivo.slice(0, corte));
  const e = ritmo ? indice[archivo.slice(corte + 1)]?.[ritmo] : undefined;
  return ritmo && e ? { ritmo, desde: e[0], hasta: e[0] + e[1] } : null;
};
