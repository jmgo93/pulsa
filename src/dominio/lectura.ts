import type { EstiloLectura, Fonoteca, Id, LecturaViva, Pieza, Ritmo } from './tipos.ts';

export const LETRAS = ['A', 'B', 'C', 'D'] as const;
export const FRASES = {
  bienvenida: '¡Bienvenidos! Escanead el código con el móvil, elegid nombre y en un minuto estamos jugando.',
  correcta: 'La respuesta correcta es:',
  podio: '¡Y hasta aquí hemos llegado! Vamos a ver quién se sube al podio.',
  ultima: 'Atención, que esta es la última pregunta.',
  oro: '¡Empate! Lo decide una pregunta de oro. Solo pulsan quienes van en cabeza.',
} as const;
/** Al mezclar juegos, la segunda vez que sale uno ya no hace falta explicarlo. */
export const cambiamos = (juego: string): string => `Cambiamos a: ${juego}.`;

const POR_ESTILO: Readonly<Record<EstiloLectura, { ritmo: Ritmo; pausa: number; opciones: boolean; voz: boolean; dramaMs: number }>> = {
  normal: { ritmo: 'normal', pausa: 320, opciones: true, voz: true, dramaMs: 1000 },
  rapido: { ritmo: 'rapido', pausa: 140, opciones: true, voz: true, dramaMs: 700 },
  ametralladora: { ritmo: 'ametralladora', pausa: 60, opciones: true, voz: true, dramaMs: 400 },
  lento: { ritmo: 'lento', pausa: 650, opciones: true, voz: true, dramaMs: 1500 },
  suspense: { ritmo: 'lento', pausa: 1100, opciones: true, voz: true, dramaMs: 3500 },
  'solo-pregunta': { ritmo: 'normal', pausa: 320, opciones: false, voz: true, dramaMs: 1000 },
  muda: { ritmo: 'normal', pausa: 300, opciones: false, voz: false, dramaMs: 1000 },
};
export const estilo = (e: EstiloLectura): (typeof POR_ESTILO)[EstiloLectura] => POR_ESTILO[e];

const VELOCIDAD: Readonly<Record<Ritmo, number>> = { lento: 0.82, normal: 1, rapido: 1.35, ametralladora: 1.7 };
/** Cuánto se acelera o se frena lo que solo está grabado a ritmo normal. Es lo que cambian de verdad las frases grabadas a cada ritmo, para que suenen parejas; más deprisa se entiende peor. */
export const ESTIRA: Readonly<Record<Ritmo, number>> = { lento: 0.91, normal: 1, rapido: 1.18, ametralladora: 1.41 };
/** Sin grabación se calcula por longitud, para que la voz del navegador (o la vista) lleguen a tiempo. */
const calcula = (texto: string, ritmo: Ritmo): number => Math.round((500 + texto.length * 68) / VELOCIDAD[ritmo]);

export type Trozo = { readonly papel: Pieza['papel']; readonly indice?: number; readonly texto: string; readonly pausa?: number };

/** Guion con horas exactas: la pantalla puede recargarse a mitad de frase y seguir por donde iba. */
export const guion = (
  trozos: readonly Trozo[],
  inicio: number,
  e: EstiloLectura,
  fonoteca: Fonoteca,
  id: () => Id,
  /** Clips ya anunciados: se reutilizan para aprovechar la precarga. */
  previos: Readonly<Record<Id, string>> = {},
): { readonly lectura: LecturaViva; readonly clips: Readonly<Record<Id, string>> } => {
  const { ritmo, pausa, voz } = estilo(e);
  const clips: Record<Id, string> = {};
  let en = inicio;
  const piezas = trozos.map((t): Pieza => {
    const grabado = voz ? fonoteca(t.texto, ritmo) : null;
    const clip = grabado ? (Object.keys(previos).find((k) => previos[k] === grabado.archivo) ?? id()) : null;
    if (grabado && clip) clips[clip] = grabado.archivo;
    const ms = grabado?.ms ?? (voz ? calcula(t.texto, ritmo) : Math.round(400 + t.texto.length * 35));
    const pieza = { papel: t.papel, indice: t.indice ?? 0, texto: t.texto, clip, en, ms, ...(grabado?.estira ? { estira: grabado.estira } : {}) };
    en += ms + (t.pausa ?? pausa);
    return pieza;
  });
  return { lectura: { clave: id(), inicio, fin: en, piezas, ritmo }, clips };
};
