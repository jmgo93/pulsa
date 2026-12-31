import type { Ajustes, Id, ModoId, Mundo, Nivel, Pregunta, VeladaId } from './tipos.ts';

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

/** De menos a más: por aquí empieza y por aquí acaba cada juego. */
const RANGO: Readonly<Record<Nivel, readonly [number, number]>> = { mezcla: [1, 5], facil: [1, 2], medio: [2, 4], dificil: [4, 5] };

/** Mezclada, la partida junta lo de cada juego: ya se repartirá a trozos. */
const junta = (plan: Plan): Plan => plan.reduce<Plan>((r, x) => (r.some((y) => y.modo === x.modo) ? r.map((y) => (y.modo === x.modo ? { ...y, n: y.n + x.n } : y)) : [...r, x]), []);
export const planDe = (a: Ajustes, jugadores: number, azar: Mundo['azar']): Plan => {
  const plan = a.velada === 'sorpresa' ? sorpresa(jugadores, azar) : a.velada === 'propia' ? ORDEN.map((modo) => ({ modo, n: a.propia[modo] })).filter((r) => r.n > 0) : FIJAS[a.velada];
  return a.mezcla ? junta(plan) : plan;
};

/** Preguntas que cumplen lo que ha pedido la sala. `sinTema`: todo menos los temas, para poder contar cuántas da cada uno. */
export const aptas = (banco: readonly Pregunta[], a: Ajustes, sinTema = false): readonly Pregunta[] => {
  const [facil, dificil] = RANGO[a.nivel];
  const temas = new Set(sinTema ? [] : a.temas);
  const { epoca } = a;
  return banco.filter((p) =>
    (!a.peques || p.edadMinima <= 8) && (temas.size === 0 || temas.has(p.tema)) && (a.fuente === 'todas' || p.propia === (a.fuente === 'propias'))
    && p.dificultad >= facil && p.dificultad <= dificil
    && (a.fotos === 'si' || (p.imagen !== null) === (a.fotos === 'solo'))
    /* Con una época elegida, lo que no es de ninguna se queda fuera. */
    && (epoca === null || (p.epoca !== null && p.epoca[0] <= epoca[1] && p.epoca[1] >= epoca[0])));
};

/** «¿Quién dirigió…», «¿En qué año…»: las que empiezan igual son de la misma clase. */
const LETRAS_CLASE = 14;
/** Con menos de estas, no es una clase: es una pregunta suelta. */
const MIN_CLASE = 6;
/** Lo que se paga por cada defecto al elegir. Gana la que menos suma. */
const PENA = { repetida: 100_000, mismo: 50_000, vista: 10_000, nivel: 30, tema: 40, clase: 20 } as const;

/**
 * Va cogiendo preguntas para una partida: sin repetir, con temas y formas de preguntar variados, y primero las que no han salido nunca.
 * Entre las que empatan se sortea antes el tema y luego la clase: si no, los temas con más preguntas saldrían siempre.
 */
const recogedor = (banco: readonly Pregunta[], vistas: readonly Id[], azar: Mundo['azar']): ((n: number, meta: (i: number) => number, sirve: (p: Pregunta) => boolean) => readonly Pregunta[]) => {
  const puesto = new Map(vistas.map((v, i) => [v, i] as const));
  const cuantas = new Map<string, number>();
  const prefijo = (p: Pregunta): string => `${p.tema}|${p.texto.slice(0, LETRAS_CLASE)}`;
  banco.forEach((p) => cuantas.set(prefijo(p), (cuantas.get(prefijo(p)) ?? 0) + 1));
  /* Quedan barajadas: a igual pena, vale la primera. */
  const lista = baraja(banco, azar).map((p) => ({ p, clase: (cuantas.get(prefijo(p)) ?? 0) >= MIN_CLASE ? prefijo(p) : p.tema, vista: puesto.get(p.id) }));
  const clases = [...new Set(lista.map((x) => x.clase))];
  const temas = [...new Set(lista.map((x) => x.p.tema))];
  const usadas = new Set<Id>();
  const asuntos = new Set<string>();
  const porTema = new Map<string, number>();
  const porClase = new Map<string, number>();
  return (n, meta, sirve) => {
    const valen = lista.filter((x) => sirve(x.p));
    const cogidas: Pregunta[] = [];
    for (let i = 0; i < n; i++) {
      const nivel = Math.round(meta(i));
      const suerte = new Map([...baraja(temas, azar).map((t, k) => [t, k / temas.length] as const), ...baraja(clases, azar).map((c, k) => [`#${c}`, k / clases.length / temas.length] as const)]);
      let mejor: (typeof valen)[number] | null = null;
      let menos = Infinity;
      for (const x of valen) {
        if (usadas.has(x.p.id)) continue;
        const pena = (x.vista === undefined ? 0 : PENA.vista + x.vista) + (x.p.sobre !== '' && asuntos.has(x.p.sobre) ? PENA.mismo : 0)
          + PENA.nivel * Math.abs(x.p.dificultad - nivel) + PENA.tema * (porTema.get(x.p.tema) ?? 0) + (x.clase === x.p.tema ? 0 : PENA.clase * (porClase.get(x.clase) ?? 0))
          + (suerte.get(x.p.tema) ?? 0) + (suerte.get(`#${x.clase}`) ?? 0);
        if (pena < menos) { menos = pena; mejor = x; }
      }
      if (!mejor) break;
      const { p, clase } = mejor;
      cogidas.push(p); usadas.add(p.id); if (p.sobre) asuntos.add(p.sobre);
      porTema.set(p.tema, (porTema.get(p.tema) ?? 0) + 1); porClase.set(clase, (porClase.get(clase) ?? 0) + 1);
    }
    return cogidas;
  };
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

export type Elegida = { readonly modo: ModoId; readonly preguntas: readonly Pregunta[]; readonly trozoDe?: number };
/** Preguntas de cada ronda, sin repetir ninguna. La escalera y la trola eligen antes: son las que necesitan las difíciles. */
export const eligePreguntas = (plan: Plan, banco: readonly Pregunta[], vistas: readonly Id[], azar: Mundo['azar'], sirve: (m: ModoId, p: Pregunta) => boolean, nivel: Nivel = 'mezcla'): readonly Elegida[] => {
  const coge = recogedor(banco, vistas, azar);
  const [facil, dificil] = RANGO[nivel];
  const rampa = (n: number, desde: number, hasta: number, holgura: number) => (i: number): number => Math.min(dificil, Math.max(facil, desde + (hasta - desde) * (n > 1 ? i / (n - 1) : 0.5) + (holgura * (azar(201) - 100)) / 100));
  const ronda = (modo: ModoId, n: number): readonly Pregunta[] => {
    /* La escalera reparte la dificultad de punta a punta. Para mentir bien hace falta que casi nadie sepa la verdad. */
    const meta = modo === 'escalera' ? rampa(n, facil, dificil, 0) : modo === 'trola' ? rampa(n, Math.max(3, facil), dificil, 0.5) : rampa(n, facil, dificil - (dificil - facil) / 5, 0.8);
    const mias = coge(n, meta, (p) => sirve(modo, p));
    return modo === 'escalera' ? [...mias].sort((a, b) => a.dificultad - b.dificultad) : enOrden(mias);
  };
  const exige = (m: ModoId): number => (m === 'escalera' ? 2 : m === 'trola' ? 1 : 0);
  const turnos = plan.map((r, i) => ({ ...r, i })).sort((a, b) => exige(b.modo) - exige(a.modo));
  const hechas = turnos.map((r) => ({ i: r.i, modo: r.modo, preguntas: ronda(r.modo, r.n) }));
  return hechas.sort((a, b) => a.i - b.i).filter((r) => r.preguntas.length > 0).map(({ modo, preguntas }) => ({ modo, preguntas }));
};

/**
 * Corta cada juego en trozos y los saltea. Nunca van dos trozos seguidos del mismo juego si se puede evitar,
 * se empieza por el más sencillo y, si hay escalera, su último trozo cierra la partida.
 */
export const saltea = (rondas: readonly Elegida[], trozo: (m: ModoId) => number, azar: Mundo['azar']): readonly Elegida[] => {
  if (rondas.length < 2) return rondas;
  const montones = rondas.map((r) => {
    const t = Math.max(1, trozo(r.modo));
    /* Lo que sobra se junta con el último: nada de trozos sueltos de una pregunta donde tocan más. */
    const n = Math.max(1, Math.floor(r.preguntas.length / t));
    return { modo: r.modo, trozos: Array.from({ length: n }, (_, i): Elegida => ({ modo: r.modo, preguntas: r.preguntas.slice(i * t, i === n - 1 ? undefined : (i + 1) * t), trozoDe: r.preguntas.length })) };
  });
  const final = montones.find((m) => m.modo === 'escalera')?.trozos.pop();
  const salida: Elegida[] = [];
  const primero = montones.find((m) => m.modo === 'todos')?.trozos.shift();
  if (primero) salida.push(primero);
  for (;;) {
    const antes = salida[salida.length - 1]?.modo;
    const llenos = montones.filter((m) => m.trozos.length > 0);
    if (llenos.length === 0) break;
    const otros = llenos.filter((m) => m.modo !== antes);
    const donde = otros.length ? otros : llenos;
    const total = donde.reduce((n, m) => n + m.trozos.length, 0);
    /* Si a uno le quedan tantos que luego se quedaría solo, sale ya. */
    const urge = donde.find((m) => m.trozos.length * 2 > llenos.reduce((n, x) => n + x.trozos.length, 0));
    let suerte = azar(total);
    const elegido = urge ?? donde.find((m) => (suerte -= m.trozos.length) < 0) ?? donde[0];
    const t = elegido?.trozos.shift();
    if (t) salida.push(t);
  }
  return final ? [...salida, final] : salida;
};
