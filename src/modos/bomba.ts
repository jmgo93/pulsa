import type { ContextoPregunta, Id, Modo } from '../dominio/tipos.ts';
import { esOpcion } from '../dominio/validar.ts';
import { COMUN } from './base.ts';

type Ronda = {
  readonly bombas: number;
  readonly hechas: number;
  /** Lo que le queda a la bomba. No sale de aquí: ni la tele ni los móviles lo saben. */
  readonly mecha: number;
  readonly lleva: Id | null;
  /** Para repartir la primera bomba sin que siempre le toque a la misma persona. */
  readonly suerte: number;
};
type Estado = { readonly ronda: Ronda; readonly lleva: Id | null; readonly intento: { readonly opcion: number; readonly en: number } | null };

const MECHA_MIN_MS = 20_000;
const MECHA_MAX_MS = 45_000;
/** A quien le llega en el último momento le da tiempo, por lo menos, a leer la pregunta. */
const RESPIRO_MS = 3000;
const GRACIA_MS = 200;
/** De sobra para que cada bomba llegue a estallar: las preguntas que no hagan falta no se usan. */
const POR_BOMBA = 10;

const mecha = (azar: (max: number) => number): number => MECHA_MIN_MS + azar(MECHA_MAX_MS - MECHA_MIN_MS);
const siguiente = (quien: Id | null, jugadores: readonly Id[]): Id | null => jugadores[(jugadores.indexOf(quien ?? '') + 1) % Math.max(1, jugadores.length)] ?? null;
const limite = (e: Estado, c: ContextoPregunta): number => c.abierto + e.ronda.mecha;
const estalla = (e: Estado, c: ContextoPregunta): boolean => e.lleva !== null && e.intento === null && c.jugadores.includes(e.lleva) && c.ahora >= limite(e, c);
const acierta = (e: Estado, c: ContextoPregunta): boolean => e.intento?.opcion === c.pregunta.correcta;

/** La bomba pasa de mano en mano: solo contesta quien la tiene, y acertar es soltarla. */
export const bomba: Modo<Estado, { readonly opcion: number }, Ronda> = {
  ...COMUN,
  id: 'bomba',
  nombre: 'Pásale la bomba',
  explicacion: 'Solo contesta quien tiene la bomba. Si acierta, la pasa. Nadie sabe cuándo va a estallar.',
  voz: 'Pásale la bomba. Solo contesta quien la tiene, y si acierta se la pasa a otro. Va a estallar, pero no os voy a decir cuándo.',
  leeOpciones: false,
  enLectura: true,
  rafaga: true,
  /* Un trozo es una bomba entera: no se deja a medias. */
  trozo: POR_BOMBA,
  recuerda: false,
  desdeLectura: true,
  reloj: false,
  segundos: () => 60,
  iniciaRonda: (preguntas, azar) => ({ bombas: Math.max(1, Math.floor(preguntas / POR_BOMBA)), hechas: 0, mecha: mecha(azar), lleva: null, suerte: azar(1000) }),
  inicia: (ronda, jugadores) => ({ ronda, lleva: ronda.lleva !== null && jugadores.includes(ronda.lleva) ? ronda.lleva : (jugadores[ronda.suerte % Math.max(1, jugadores.length)] ?? null), intento: null }),
  lee: (a) => (esOpcion(a) ? { opcion: a.opcion } : null),
  aplica: (e, a, quien, en, c) => (quien !== e.lleva || e.intento || en > limite(e, c) ? e : { ...e, intento: { opcion: a.opcion, en: Math.max(en, c.abierto) } }),
  anticipa: (e) => e,
  vence: (e) => e,
  plazo: (e, c) => limite(e, c) + GRACIA_MS,
  cortaLectura: (e) => e.intento !== null,
  empezada: (e) => e.intento !== null,
  /* Si quien la tiene se queda sin conexión, la bomba no se queda en el aire: pasa a la siguiente persona. */
  terminado: (e, c) => e.intento !== null || e.lleva === null || !c.jugadores.includes(e.lleva) || c.ahora >= limite(e, c) + GRACIA_MS,
  resultados: (e, c) => {
    if (e.lleva === null) return [];
    if (e.intento) return [{ quien: e.lleva, acierto: acierta(e, c), motivo: 'grada', gastado: 0 }];
    return estalla(e, c) ? c.jugadores.map((quien) => ({ quien, acierto: false, motivo: 'bomba' as const, gastado: 0, valor: quien === e.lleva ? 0 : 1 })) : [];
  },
  trasPregunta: (r, e, c) => {
    if (estalla(e, c)) return { ...r, hechas: r.hechas + 1, mecha: mecha(c.azar), lleva: siguiente(e.lleva, c.jugadores) };
    const gastado = Math.max(0, Math.min(e.intento?.en ?? c.ahora, limite(e, c)) - c.abierto);
    const suelta = acierta(e, c) || e.lleva === null || !c.jugadores.includes(e.lleva);
    return { ...r, mecha: Math.max(RESPIRO_MS, r.mecha - gastado), lleva: suelta ? siguiente(e.lleva, c.jugadores) : e.lleva };
  },
  rondaAcabada: (r) => r.hechas >= r.bombas,
  /** Un acierto pasa volando; una explosión hay que disfrutarla. */
  revelaMs: (e, c) => (estalla(e, c) ? 5500 : 1300),
  vista: (e, r, quien, revelado, c) => {
    const boom = revelado && r.hechas > e.ronda.hechas;
    return {
      tipo: 'bomba',
      respondieron: e.intento && e.lleva ? [e.lleva] : [],
      lleva: e.lleva,
      despues: revelado ? r.lleva : siguiente(e.lleva, c.jugadores),
      /* Qué ha marcado se ve en la tele al revelar; antes, solo en su móvil. */
      mia: revelado || (quien !== null && quien === e.lleva) ? (e.intento?.opcion ?? null) : null,
      bomba: Math.min(r.bombas, e.ronda.hechas + 1),
      bombas: r.bombas,
      estalla: boom,
      suelta: revelado && acierta(e, c),
    };
  },
};
