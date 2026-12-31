import type { Comodin, ContextoPregunta, EstadoEscalador, Id, Modo, Resultado } from '../dominio/tipos.ts';
import { esObjeto, esOpcion } from '../dominio/validar.ts';
import { COMUN, cierre, contestaron, limite, recuento } from './base.ts';

/** Premio de cada escalón. Es de adorno: al marcador pasa convertido en `puntos.ts`. */
export const PREMIOS = [100, 200, 300, 500, 1000, 2000, 4000, 8000, 16_000, 32_000, 64_000, 125_000, 250_000, 500_000, 1_000_000] as const;
const SEGUROS = [5, 10] as const;
const COMODINES: readonly Comodin[] = ['mitad', 'publico', 'salto'];

type Escalador = { readonly nivel: number; readonly estado: EstadoEscalador; readonly gastados: readonly Comodin[] };
type Ronda = { readonly niveles: number; readonly gente: Readonly<Record<Id, Escalador>> };
type Estado = {
  readonly ronda: Ronda;
  readonly respuestas: Readonly<Record<Id, { readonly opcion: number }>>;
  readonly plantados: Readonly<Record<Id, true>>;
  readonly saltos: Readonly<Record<Id, true>>;
  readonly mitades: Readonly<Record<Id, readonly number[]>>;
  readonly publicos: Readonly<Record<Id, true>>;
};
type Accion = { readonly tipo: 'opcion'; readonly opcion: number } | { readonly tipo: 'planta' } | { readonly tipo: 'comodin'; readonly cual: Comodin };

const NUEVO: Escalador = { nivel: 0, estado: 'sube', gastados: [] };
const de = (r: Ronda, quien: Id): Escalador => r.gente[quien] ?? NUEVO;
export const seguro = (nivel: number): number => Math.max(0, ...SEGUROS.filter((s) => s <= nivel));
const hechas = (e: Estado): Readonly<Record<Id, unknown>> => ({ ...e.respuestas, ...e.plantados, ...e.saltos });
const gastados = (e: Estado, quien: Id): readonly Comodin[] => [
  ...de(e.ronda, quien).gastados,
  ...(e.mitades[quien] ? (['mitad'] as const) : []),
  ...(e.publicos[quien] ? (['publico'] as const) : []),
  ...(e.saltos[quien] ? (['salto'] as const) : []),
];

/** Quita dos falsas al azar. Las elige el servidor: el móvil no sabe cuál es la buena. */
const mitad = (c: ContextoPregunta): readonly number[] => {
  const falsas = c.pregunta.opciones.map((_, i) => i).filter((i) => i !== c.pregunta.correcta);
  falsas.splice(c.azar(falsas.length), 1);
  return falsas;
};

/** Quién sigue subiendo de los que están, o de los que ya habían empezado. */
const suben = (r: Ronda, jugadores: readonly Id[]): readonly Id[] => jugadores.filter((j) => de(r, j).estado === 'sube');

const tras = (g: Escalador, quien: Id, e: Estado, c: ContextoPregunta): Escalador => {
  if (g.estado !== 'sube') return g;
  const usados = gastados(e, quien);
  const r = e.respuestas[quien];
  if (e.plantados[quien]) return { nivel: g.nivel, estado: 'planta', gastados: usados };
  if (e.saltos[quien]) return { ...g, gastados: usados };
  if (r?.opcion === c.pregunta.correcta) return { nivel: g.nivel + 1, estado: g.nivel + 1 >= e.ronda.niveles ? 'cima' : 'sube', gastados: usados };
  /* Si se ha quedado sin conexión, no cae: no ha podido contestar. */
  return r || c.jugadores.includes(quien) ? { nivel: seguro(g.nivel), estado: 'cae', gastados: usados } : g;
};

export const escalera: Modo<Estado, Accion, Ronda> = {
  ...COMUN,
  id: 'escalera',
  trozo: 3,
  nombre: 'La escalera',
  explicacion: 'Cada acierto sube un escalón. Plántate cuando quieras: si fallas, caes al último seguro.',
  voz: 'La escalera. Cada acierto sube un escalón, y cada vez es más difícil. Podéis plantaros o gastar un comodín. Quien falla, cae.',
  leeOpciones: true,
  enLectura: false,
  segundos: (base) => Math.max(25, base * 2),
  iniciaRonda: (preguntas) => ({ niveles: Math.min(PREMIOS.length, preguntas), gente: {} }),
  inicia: (ronda) => ({ ronda, respuestas: {}, plantados: {}, saltos: {}, mitades: {}, publicos: {} }),
  lee: (a) => {
    if (esOpcion(a)) return { tipo: 'opcion', opcion: a.opcion };
    if (!esObjeto(a)) return null;
    if (a.planta === true) return { tipo: 'planta' };
    const cual = COMODINES.find((x) => x === a.comodin);
    return cual ? { tipo: 'comodin', cual } : null;
  },
  aplica: (e, a, quien, en, c) => {
    if (hechas(e)[quien] !== undefined || en > limite(c)) return e;
    const g = de(e.ronda, quien);
    if (a.tipo === 'opcion') return e.mitades[quien]?.includes(a.opcion) ? e : { ...e, respuestas: { ...e.respuestas, [quien]: { opcion: a.opcion } } };
    if (g.estado !== 'sube') return e;
    if (a.tipo === 'planta') return g.nivel === 0 ? e : { ...e, plantados: { ...e.plantados, [quien]: true } };
    if (gastados(e, quien).includes(a.cual)) return e;
    if (a.cual === 'mitad') return { ...e, mitades: { ...e.mitades, [quien]: mitad(c) } };
    if (a.cual === 'publico') return { ...e, publicos: { ...e.publicos, [quien]: true } };
    return { ...e, saltos: { ...e.saltos, [quien]: true } };
  },
  anticipa: (e) => e,
  vence: (e) => e,
  plazo: (_e, c) => cierre(c),
  cortaLectura: () => false,
  empezada: (e) => Object.keys(hechas(e)).length > 0 || Object.keys(e.mitades).length > 0 || Object.keys(e.publicos).length > 0,
  terminado: (e, c) => c.ahora >= cierre(c) || contestaron(hechas(e), c),
  resultados: (e, c) =>
    [...new Set([...c.jugadores, ...Object.keys(e.respuestas)])].flatMap((quien): readonly Resultado[] => {
      const antes = de(e.ronda, quien);
      const acierto = e.respuestas[quien]?.opcion === c.pregunta.correcta;
      if (antes.estado !== 'sube') return e.respuestas[quien] ? [{ quien, acierto, motivo: 'grada', gastado: 0 }] : [];
      const ahora = tras(antes, quien, e, c);
      return ahora.nivel !== antes.nivel || acierto ? [{ quien, acierto, motivo: 'nivel', gastado: 0, valor: ahora.nivel - antes.nivel }] : [];
    }),
  trasPregunta: (r, e, c) => ({ ...r, gente: { ...r.gente, ...Object.fromEntries([...new Set([...Object.keys(r.gente), ...c.jugadores, ...Object.keys(e.respuestas)])].map((j) => [j, tras(de(r, j), j, e, c)])) } }),
  rondaAcabada: (r, jugadores) => suben(r, jugadores).length === 0,
  vista: (e, r, quien, revelado, c) => {
    const yo = quien === null ? null : de(r, quien);
    const mias = quien === null ? null : hechas(e)[quien];
    const otros = Object.fromEntries(Object.entries(e.respuestas).filter(([j]) => j !== quien));
    return {
      tipo: 'escalera',
      niveles: r.niveles,
      peldanos: [...new Set([...Object.keys(r.gente), ...c.jugadores])].map((j) => ({ quien: j, nivel: de(r, j).nivel, estado: de(r, j).estado })),
      respondieron: Object.keys(hechas(e)),
      reparto: revelado ? recuento(e.respuestas, c) : null,
      mio:
        quien === null || yo === null
          ? null
          : {
              nivel: yo.nivel,
              estado: yo.estado,
              antes: { nivel: de(e.ronda, quien).nivel, estado: de(e.ronda, quien).estado },
              seguro: seguro(yo.nivel),
              opcion: e.respuestas[quien]?.opcion ?? null,
              hecho: mias === undefined ? null : e.plantados[quien] ? 'planta' : e.saltos[quien] ? 'salto' : 'responde',
              quitadas: e.mitades[quien] ?? [],
              publico: e.publicos[quien] ? recuento(otros, c) : null,
              gastados: revelado ? yo.gastados : gastados(e, quien),
            },
    };
  },
};
