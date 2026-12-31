import type { Modo, ModoId } from '../dominio/tipos.ts';
import { apuesta } from './apuesta.ts';
import { bomba } from './bomba.ts';
import { cifras } from './cifras.ts';
import { escalera } from './escalera.ts';
import { lluvia } from './lluvia.ts';
import { pulsador } from './pulsador.ts';
import { todos } from './todos.ts';
import { trola } from './trola.ts';
import { vidas } from './vidas.ts';

export type ModoOpaco = Modo<unknown, unknown, unknown>;

/** Único punto donde se borra el tipo del estado: cada modo solo recibe los estados que él mismo creó. */
const opaca = <E, A, R>(m: Modo<E, A, R>): ModoOpaco => ({
  ...m,
  inicia: (r, js) => m.inicia(r as R, js),
  aplica: (e, a, q, en, c) => m.aplica(e as E, a as A, q, en, c),
  anticipa: (e, q, c) => m.anticipa(e as E, q, c),
  previoListo: (e, c) => m.previoListo(e as E, c),
  revelaMs: (e, c) => m.revelaMs(e as E, c),
  vence: (e, c) => m.vence(e as E, c),
  plazo: (e, c) => m.plazo(e as E, c),
  cortaLectura: (e, c) => m.cortaLectura(e as E, c),
  empezada: (e) => m.empezada(e as E),
  terminado: (e, c) => m.terminado(e as E, c),
  resultados: (e, c) => m.resultados(e as E, c),
  trasPregunta: (r, e, c) => m.trasPregunta(r as R, e as E, c),
  rondaAcabada: (r, js) => m.rondaAcabada(r as R, js),
  vista: (e, r, q, v, c) => m.vista(e as E, r as R, q, v, c),
});

/** Para añadir un modo: su archivo, una línea aquí y su dibujo en la tele y en el móvil. */
export const modos: Readonly<Record<ModoId, ModoOpaco>> = {
  todos: opaca(todos), cifras: opaca(cifras), pulsador: opaca(pulsador), lluvia: opaca(lluvia), vidas: opaca(vidas), apuesta: opaca(apuesta), bomba: opaca(bomba), trola: opaca(trola), escalera: opaca(escalera),
};
export { ORDEN as MODOS } from '../dominio/veladas.ts';
