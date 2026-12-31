import type { ContextoPregunta, Id, Modo, Resultado } from '../dominio/tipos.ts';
import { todos } from './todos.ts';
import type { EstadoTodos } from './todos.ts';

export const VIDAS = 3;
type Ronda = { readonly vidas: Readonly<Record<Id, number>>; readonly preguntas: number; readonly hechas: number };
type Estado = EstadoTodos & { readonly ronda: Ronda };

/** Quien llega tarde entra con las vidas de quien menos tiene: ni ventaja ni condena. */
const de = (r: Ronda, quien: Id): number => r.vidas[quien] ?? Math.min(VIDAS, ...Object.values(r.vidas).filter((v) => v > 0));
const gente = (r: Ronda, jugadores: readonly Id[]): readonly Id[] => [...new Set([...Object.keys(r.vidas), ...jugadores])];

const tras = (e: Estado, c: ContextoPregunta): Ronda => {
  const quienes = [...new Set([...gente(e.ronda, c.jugadores), ...Object.keys(e.respuestas)])];
  /* Si se ha quedado sin conexión no pierde vida: no ha podido contestar. */
  const falla = (j: Id): boolean => (e.respuestas[j] ? e.respuestas[j].opcion !== c.pregunta.correcta : c.jugadores.includes(j));
  const quedan = Object.fromEntries(quienes.map((j) => [j, Math.max(0, de(e.ronda, j) - (falla(j) ? 1 : 0))]));
  const vivos = quienes.filter((j) => de(e.ronda, j) > 0);
  /* Si iban a caer todos a la vez, no cae nadie: tiene que quedar alguien en pie. */
  const nadie = vivos.length > 1 && vivos.every((j) => quedan[j] === 0);
  return { ...e.ronda, hechas: e.ronda.hechas + 1, vidas: nadie ? { ...quedan, ...Object.fromEntries(vivos.map((j) => [j, 1])) } : quedan };
};

/** Con una sola persona se juega hasta caer; con más, hasta que solo queda una en pie. */
const acaba = (r: Ronda, jugadores: readonly Id[]): boolean => {
  const vivos = jugadores.filter((j) => de(r, j) > 0).length;
  return vivos <= (gente(r, jugadores).length > 1 ? 1 : 0);
};

export const vidas: Modo<Estado, { readonly opcion: number }, Ronda> = {
  ...todos,
  id: 'vidas',
  trozo: 3,
  nombre: 'Último en pie',
  explicacion: 'Tres vidas por cabeza. Fallar o quedarse en blanco quita una. Las que te queden al final dan puntos.',
  voz: 'Último en pie. Tenéis tres vidas. Fallar, o quedarse en blanco, quita una. Quien aguante hasta el final se lleva el premio.',
  iniciaRonda: (preguntas) => ({ vidas: {}, preguntas, hechas: 0 }),
  inicia: (ronda) => ({ ronda, respuestas: {} }),
  aplica: (e, a, quien, en, c) => ({ ...e, ...todos.aplica(e, a, quien, en, c) }),
  anticipa: (e) => e,
  vence: (e) => e,
  trasPregunta: (_r, e, c) => tras(e, c),
  rondaAcabada: acaba,
  resultados: (e, c) => {
    const luego = tras(e, c);
    const fin = luego.hechas >= luego.preguntas || acaba(luego, c.jugadores);
    return [
      ...Object.entries(e.respuestas).map(([quien, r]): Resultado => ({ quien, acierto: r.opcion === c.pregunta.correcta, motivo: de(e.ronda, quien) > 0 ? 'vida' : 'grada', gastado: 0 })),
      ...(fin ? Object.entries(luego.vidas).filter(([, v]) => v > 0).map(([quien, v]): Resultado => ({ quien, acierto: false, motivo: 'pie', gastado: 0, valor: v })) : []),
    ];
  },
  vista: (e, r, quien, revelado, c) => {
    const lista = gente(r, c.jugadores).map((j) => ({ quien: j, vidas: de(r, j) }));
    const base = todos.vista(e, null, quien, revelado, c);
    return {
      tipo: 'vidas',
      respondieron: Object.keys(e.respuestas),
      mia: base.tipo === 'todos' ? base.mia : null,
      reparto: base.tipo === 'todos' ? base.reparto : null,
      vidas: lista,
      pierden: revelado ? lista.filter((x) => x.vidas < de(e.ronda, x.quien)).map((x) => x.quien) : [],
      fin: revelado && (r.hechas >= r.preguntas || acaba(r, c.jugadores)),
    };
  },
};
