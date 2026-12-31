import type { Ajustes, Id, ModoId, Mundo, Pregunta, VeladaId } from './tipos.ts';

export type Plan = readonly { readonly modo: ModoId; readonly n: number }[];
/** Por este orden se juegan en la velada a medida: de menos a más tensión, y la escalera de cierre. */
export const ORDEN: readonly ModoId[] = ['todos', 'cifras', 'trola', 'pulsador', 'bomba', 'apuesta', 'lluvia', 'vidas', 'escalera'];
export const NINGUNO: Readonly<Record<ModoId, number>> = { todos: 0, cifras: 0, trola: 0, pulsador: 0, bomba: 0, apuesta: 0, lluvia: 0, vidas: 0, escalera: 0 };

const FIJAS: Readonly<Record<Exclude<VeladaId, 'sorpresa' | 'propia'>, Plan>> = {
  corta: [{ modo: 'todos', n: 6 }, { modo: 'pulsador', n: 4 }],
  media: [{ modo: 'todos', n: 7 }, { modo: 'cifras', n: 3 }, { modo: 'pulsador', n: 5 }, { modo: 'lluvia', n: 12 }, { modo: 'escalera', n: 10 }],
  larga: [{ modo: 'todos', n: 10 }, { modo: 'cifras', n: 5 }, { modo: 'trola', n: 4 }, { modo: 'pulsador', n: 8 }, { modo: 'bomba', n: 20 }, { modo: 'apuesta', n: 6 }, { modo: 'escalera', n: 12 }],
  maraton: [
    { modo: 'todos', n: 12 }, { modo: 'cifras', n: 6 }, { modo: 'pulsador', n: 10 }, { modo: 'trola', n: 6 }, { modo: 'lluvia', n: 15 }, { modo: 'vidas', n: 12 },
    { modo: 'cifras', n: 6 }, { modo: 'bomba', n: 30 }, { modo: 'apuesta', n: 8 }, { modo: 'todos', n: 10 }, { modo: 'pulsador', n: 10 }, { modo: 'escalera', n: 15 },
  ],
  todos: [{ modo: 'todos', n: 10 }],
  cifras: [{ modo: 'cifras', n: 8 }],
  pulsador: [{ modo: 'pulsador', n: 10 }],
  lluvia: [{ modo: 'lluvia', n: 15 }],
  escalera: [{ modo: 'escalera', n: 15 }],
  vidas: [{ modo: 'vidas', n: 15 }],
  apuesta: [{ modo: 'apuesta', n: 8 }],
  bomba: [{ modo: 'bomba', n: 30 }],
  trola: [{ modo: 'trola', n: 6 }],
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

/** Con una sola persona hay juegos sin gracia: no queda a quién ganar, engañar ni pasarle la bomba. */
const sorpresa = (jugadores: number, azar: Mundo['azar']): Plan => {
  const n: Readonly<Record<ModoId, number>> = { todos: 6, cifras: 3, trola: 3, pulsador: 5, bomba: 20, apuesta: 4, lluvia: 10, vidas: 8, escalera: 10 };
  const valen: readonly ModoId[] = jugadores > 1 ? ORDEN.filter((m) => m !== 'escalera' && (m !== 'trola' || jugadores > 2)) : ['todos', 'lluvia', 'vidas', 'apuesta'];
  return [...baraja(valen, azar).slice(0, 3), 'escalera' as const].map((modo) => ({ modo, n: n[modo] }));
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

/** Preguntas de cada ronda, sin repetir ninguna. La escalera y la trola eligen antes: son las que necesitan las difíciles. */
export const eligePreguntas = (plan: Plan, banco: readonly Pregunta[], vistas: readonly Id[], azar: Mundo['azar'], sirve: (m: ModoId, p: Pregunta) => boolean): readonly { readonly modo: ModoId; readonly preguntas: readonly Pregunta[] }[] => {
  const vista = new Set(vistas);
  let quedan = enTurno(banco, vistas, azar);
  const coge = (modo: ModoId, n: number): readonly Pregunta[] => {
    const sirven = quedan.filter((p) => sirve(modo, p));
    /* Para mentir bien hace falta que casi nadie sepa la verdad. */
    const antes = modo === 'trola' ? [...sirven.filter((p) => p.dificultad >= 3), ...sirven.filter((p) => p.dificultad < 3)] : sirven;
    const mias = modo === 'escalera' ? enEscalera(sirven, vista, n) : enOrden(antes.slice(0, n));
    quedan = quedan.filter((p) => !mias.includes(p));
    return mias;
  };
  const exige = (m: ModoId): number => (m === 'escalera' ? 2 : m === 'trola' ? 1 : 0);
  const turnos = plan.map((r, i) => ({ ...r, i })).sort((a, b) => exige(b.modo) - exige(a.modo));
  const hechas = turnos.map((r) => ({ i: r.i, modo: r.modo, preguntas: coge(r.modo, r.n) }));
  return hechas.sort((a, b) => a.i - b.i).filter((r) => r.preguntas.length > 0).map(({ modo, preguntas }) => ({ modo, preguntas }));
};
