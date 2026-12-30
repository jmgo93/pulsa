import type { Ajustes, Id, ModoId, Mundo, Pregunta, VeladaId } from './tipos.ts';

export type Plan = readonly { readonly modo: ModoId; readonly n: number }[];
const ORDEN: readonly ModoId[] = ['todos', 'cifras', 'pulsador', 'lluvia', 'escalera'];

const FIJAS: Readonly<Record<Exclude<VeladaId, 'sorpresa' | 'propia'>, Plan>> = {
  corta: [{ modo: 'todos', n: 6 }, { modo: 'pulsador', n: 4 }],
  media: [{ modo: 'todos', n: 7 }, { modo: 'cifras', n: 3 }, { modo: 'pulsador', n: 5 }, { modo: 'lluvia', n: 12 }, { modo: 'escalera', n: 10 }],
  larga: [{ modo: 'todos', n: 10 }, { modo: 'cifras', n: 5 }, { modo: 'pulsador', n: 8 }, { modo: 'lluvia', n: 12 }, { modo: 'todos', n: 8 }, { modo: 'pulsador', n: 6 }, { modo: 'escalera', n: 15 }],
  maraton: [
    { modo: 'todos', n: 14 }, { modo: 'cifras', n: 6 }, { modo: 'pulsador', n: 10 }, { modo: 'lluvia', n: 15 }, { modo: 'todos', n: 14 }, { modo: 'pulsador', n: 10 },
    { modo: 'cifras', n: 6 }, { modo: 'lluvia', n: 15 }, { modo: 'todos', n: 14 }, { modo: 'pulsador', n: 10 }, { modo: 'escalera', n: 15 },
  ],
  todos: [{ modo: 'todos', n: 10 }],
  cifras: [{ modo: 'cifras', n: 8 }],
  pulsador: [{ modo: 'pulsador', n: 10 }],
  lluvia: [{ modo: 'lluvia', n: 15 }],
  escalera: [{ modo: 'escalera', n: 15 }],
};

export const planFijo = (v: Exclude<VeladaId, 'sorpresa' | 'propia'>): Plan => FIJAS[v];

export const baraja = <T>(xs: readonly T[], azar: Mundo['azar']): readonly T[] => {
  const r = [...xs];
  for (let i = r.length - 1; i > 0; i--) {
    const j = azar(i + 1);
    [r[i], r[j]] = [r[j] as T, r[i] as T];
  }
  return r;
};

/** Con una sola persona, el pulsador y «Aproxímate» no tienen gracia: no hay a quién ganar. */
const sorpresa = (jugadores: number, azar: Mundo['azar']): Plan => {
  const n: Readonly<Record<ModoId, number>> = { todos: 6, cifras: 3, pulsador: 5, lluvia: 10, escalera: 10 };
  const primeros = baraja(jugadores > 1 ? (['todos', 'cifras', 'pulsador', 'lluvia'] as const) : (['todos', 'lluvia'] as const), azar).slice(0, 3);
  return [...primeros, 'escalera' as const].map((modo) => ({ modo, n: n[modo] }));
};

export const planDe = (a: Ajustes, jugadores: number, azar: Mundo['azar']): Plan =>
  a.velada === 'sorpresa' ? sorpresa(jugadores, azar) : a.velada === 'propia' ? ORDEN.map((modo) => ({ modo, n: a.propia[modo] })).filter((r) => r.n > 0) : FIJAS[a.velada];

/** Preguntas que cumplen lo que ha pedido la sala. */
export const aptas = (banco: readonly Pregunta[], a: Ajustes): readonly Pregunta[] =>
  banco.filter((p) => (!a.peques || p.edadMinima <= 8) && !a.temasFuera.includes(p.tema) && (a.fuente === 'todas' || p.propia === (a.fuente === 'propias')));

/** Primero lo no visto; si no llega, lo que hace más tiempo que salió. */
const enTurno = (banco: readonly Pregunta[], vistas: readonly Id[], azar: Mundo['azar']): readonly Pregunta[] => {
  const puesto = new Map(vistas.map((v, i) => [v, i] as const));
  return [...baraja(banco.filter((p) => !puesto.has(p.id)), azar), ...banco.filter((p) => puesto.has(p.id)).sort((a, b) => (puesto.get(a.id) ?? 0) - (puesto.get(b.id) ?? 0))];
};

/** De fácil a difícil y sin repetir tema seguido. */
const enOrden = (elegidas: readonly Pregunta[]): readonly Pregunta[] => {
  const quedan = [...elegidas].sort((a, b) => a.dificultad - b.dificultad);
  const orden: Pregunta[] = [];
  while (quedan.length > 0) {
    const i = quedan.findIndex((p) => p.tema !== orden[orden.length - 1]?.tema);
    orden.push(...quedan.splice(Math.max(0, i), 1));
  }
  return orden;
};

/** La escalera reparte la dificultad: empieza en 1 y acaba en 5, con lo que haya. */
const enEscalera = (turno: readonly Pregunta[], vistas: ReadonlySet<Id>, n: number): readonly Pregunta[] => {
  const quedan = [...turno];
  const orden: Pregunta[] = [];
  for (let i = 0; i < n && quedan.length > 0; i++) {
    const meta = 1 + (4 * i) / Math.max(1, n - 1);
    const pega = (p: Pregunta): number => Math.abs(p.dificultad - meta) + (vistas.has(p.id) ? 1.5 : 0);
    const mejor = quedan.reduce((m, p, k) => (pega(p) < pega(quedan[m] as Pregunta) ? k : m), 0);
    orden.push(...quedan.splice(mejor, 1));
  }
  return orden.sort((a, b) => a.dificultad - b.dificultad);
};

/** Preguntas de cada ronda, sin repetir ninguna. La escalera elige antes: es la que necesita las difíciles. */
export const eligePreguntas = (plan: Plan, banco: readonly Pregunta[], vistas: readonly Id[], azar: Mundo['azar'], pide: (m: ModoId) => 'opciones' | 'numero'): readonly { readonly modo: ModoId; readonly preguntas: readonly Pregunta[] }[] => {
  const vista = new Set(vistas);
  let quedan = enTurno(banco, vistas, azar);
  const coge = (modo: ModoId, n: number): readonly Pregunta[] => {
    const sirven = quedan.filter((p) => (p.numero !== null) === (pide(modo) === 'numero'));
    const mias = modo === 'escalera' ? enEscalera(sirven, vista, n) : enOrden(sirven.slice(0, n));
    quedan = quedan.filter((p) => !mias.includes(p));
    return mias;
  };
  const turnos = plan.map((r, i) => ({ ...r, i })).sort((a, b) => Number(b.modo === 'escalera') - Number(a.modo === 'escalera'));
  const hechas = turnos.map((r) => ({ i: r.i, modo: r.modo, preguntas: coge(r.modo, r.n) }));
  return hechas.sort((a, b) => a.i - b.i).filter((r) => r.preguntas.length > 0).map(({ modo, preguntas }) => ({ modo, preguntas }));
};
