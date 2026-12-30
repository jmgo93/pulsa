import type { Modo, ModoId } from '../dominio/tipos.ts';
import { pulsador } from './pulsador.ts';
import { todos } from './todos.ts';

export type ModoOpaco = Modo<unknown, unknown>;

/** Único punto donde se borra el tipo del estado: cada modo solo recibe el estado que él mismo creó. */
const opaca = <E, A>(m: Modo<E, A>): ModoOpaco => ({
  ...m,
  aplica: (e, a, q, en, c) => m.aplica(e as E, a as A, q, en, c),
  anticipa: (e, q, c) => m.anticipa(e as E, q, c),
  vence: (e, c) => m.vence(e as E, c),
  plazo: (e, c) => m.plazo(e as E, c),
  cortaLectura: (e) => m.cortaLectura(e as E),
  terminado: (e, c) => m.terminado(e as E, c),
  resultados: (e, c) => m.resultados(e as E, c),
  vista: (e, q, r, c) => m.vista(e as E, q, r, c),
});

/** Para añadir un modo: su archivo y una línea aquí. */
export const modos: Readonly<Record<ModoId, ModoOpaco>> = { todos: opaca(todos), pulsador: opaca(pulsador) };
