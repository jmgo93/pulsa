import type { Modo } from '../dominio/tipos.ts';
import { contestaron } from './base.ts';
import { todos } from './todos.ts';
import type { EstadoTodos } from './todos.ts';

/** Preguntas encadenadas: se contesta mientras se leen y no hay parada hasta el final. */
export const lluvia: Modo<EstadoTodos, { readonly opcion: number }> = {
  ...todos,
  id: 'lluvia',
  trozo: 4,
  nombre: 'Lluvia rápida',
  explicacion: 'Preguntas a toda velocidad y sin descanso. Cada acierto suma. Si dudas, déjala pasar.',
  voz: 'Lluvia rápida. Preguntas a toda velocidad y sin descanso. Si dudáis, dejadla pasar.',
  leeOpciones: false,
  enLectura: true,
  rafaga: true,
  segundos: () => 5,
  /** Si ya han contestado todos, no hace falta acabar de leer. */
  cortaLectura: (e, c) => contestaron(e.respuestas, c),
  aplica: (e, a, quien, en, c) => (e.respuestas[quien] ? e : { respuestas: { ...e.respuestas, [quien]: { opcion: a.opcion, en: Math.max(en, c.abierto) } } }),
  resultados: (e, c) => Object.entries(e.respuestas).map(([quien, r]) => ({ quien, acierto: r.opcion === c.pregunta.correcta, motivo: 'fijo' as const, gastado: 0 })),
};
