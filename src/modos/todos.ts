import type { Id, Modo } from '../dominio/tipos.ts';
import { esOpcion } from '../dominio/validar.ts';

type Estado = { readonly respuestas: Readonly<Record<Id, { readonly opcion: number; readonly en: number }>> };
type Accion = { readonly opcion: number };

/** Margen para respuestas dadas a tiempo que llegan un poco tarde por la wifi. */
const GRACIA_MS = 200;

export const todos: Modo<Estado, Accion> = {
  id: 'todos',
  nombre: 'Todos a la vez',
  explicacion: 'Cuatro respuestas y una es buena. Cuanto antes contestes, más puntos.',
  voz: 'Todos a la vez. Cuatro respuestas y solo una es buena. Cuanto antes contestéis, más puntos.',
  leeOpciones: true,
  enLectura: false,
  inicia: () => ({ respuestas: {} }),
  lee: (a) => (esOpcion(a) ? { opcion: a.opcion } : null),
  aplica: (e, a, quien, en, c) =>
    e.respuestas[quien] || en > c.abierto + c.segundos * 1000
      ? e
      : { respuestas: { ...e.respuestas, [quien]: { opcion: a.opcion, en: Math.max(en, c.abierto) } } },
  anticipa: (e) => e,
  vence: (e) => e,
  plazo: (_e, c) => c.abierto + c.segundos * 1000 + GRACIA_MS,
  cortaLectura: () => false,
  terminado: (e, c) => c.ahora >= c.abierto + c.segundos * 1000 + GRACIA_MS || (c.jugadores.length > 0 && c.jugadores.every((j) => e.respuestas[j])),
  resultados: (e, c) =>
    Object.entries(e.respuestas).map(([quien, r]) => ({
      quien,
      acierto: r.opcion === c.pregunta.correcta,
      motivo: 'velocidad' as const,
      gastado: Math.min(1, Math.max(0, (r.en - c.abierto) / (c.segundos * 1000))),
    })),
  vista: (e, quien, revelado, c) => ({
    tipo: 'todos',
    respondieron: Object.keys(e.respuestas),
    mia: quien === null ? null : (e.respuestas[quien]?.opcion ?? null),
    reparto: revelado ? c.pregunta.opciones.map((_, i) => Object.values(e.respuestas).filter((r) => r.opcion === i).length) : null,
  }),
};
