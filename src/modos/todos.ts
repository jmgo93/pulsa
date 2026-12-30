import type { Id, Modo } from '../dominio/tipos.ts';
import { esOpcion } from '../dominio/validar.ts';
import { COMUN, cierre, contestaron, gastado, limite, recuento } from './base.ts';

export type EstadoTodos = { readonly respuestas: Readonly<Record<Id, { readonly opcion: number; readonly en: number }>> };
type Accion = { readonly opcion: number };

export const todos: Modo<EstadoTodos, Accion> = {
  ...COMUN,
  id: 'todos',
  nombre: 'Todos a la vez',
  explicacion: 'Cuatro respuestas y una es buena. Cuanto antes contestes, más puntos.',
  voz: 'Todos a la vez. Cuatro respuestas y solo una es buena. Cuanto antes contestéis, más puntos.',
  leeOpciones: true,
  enLectura: false,
  inicia: () => ({ respuestas: {} }),
  lee: (a) => (esOpcion(a) ? { opcion: a.opcion } : null),
  aplica: (e, a, quien, en, c) => (e.respuestas[quien] || en > limite(c) ? e : { respuestas: { ...e.respuestas, [quien]: { opcion: a.opcion, en: Math.max(en, c.abierto) } } }),
  anticipa: (e) => e,
  vence: (e) => e,
  plazo: (_e, c) => cierre(c),
  cortaLectura: () => false,
  empezada: (e) => Object.keys(e.respuestas).length > 0,
  terminado: (e, c) => c.ahora >= cierre(c) || contestaron(e.respuestas, c),
  resultados: (e, c) => Object.entries(e.respuestas).map(([quien, r]) => ({ quien, acierto: r.opcion === c.pregunta.correcta, motivo: 'velocidad' as const, gastado: gastado(r.en, c) })),
  vista: (e, _r, quien, revelado, c) => ({
    tipo: 'todos',
    respondieron: Object.keys(e.respuestas),
    mia: quien === null ? null : (e.respuestas[quien]?.opcion ?? null),
    reparto: revelado ? recuento(e.respuestas, c) : null,
  }),
};
