import type { ContextoPregunta, Id, Pregunta } from '../dominio/tipos.ts';

/** Lo que casi todos los modos comparten. */
export const COMUN = {
  rafaga: false,
  trozo: 2,
  recuerda: true,
  sirve: (p: Pregunta): boolean => p.numero === null,
  previo: 0,
  regalo: 0,
  desdeLectura: false,
  reloj: true,
  segundos: (base: number): number => base,
  iniciaRonda: (): null => null,
  previoListo: (): boolean => false,
  revelaMs: (): number => 1700,
  trasPregunta: (): null => null,
  rondaAcabada: (): boolean => false,
} as const;

/** Margen para respuestas dadas a tiempo que llegan un poco tarde por la wifi. */
const GRACIA_MS = 200;
export const limite = (c: ContextoPregunta): number => c.abierto + c.segundos * 1000;
export const cierre = (c: ContextoPregunta): number => limite(c) + GRACIA_MS;
export const contestaron = (hechas: Readonly<Record<Id, unknown>>, c: ContextoPregunta): boolean => c.jugadores.length > 0 && c.jugadores.every((j) => hechas[j] !== undefined);
export const gastado = (en: number, c: ContextoPregunta): number => Math.min(1, Math.max(0, (en - c.abierto) / (c.segundos * 1000)));
/** Cuántas veces se ha elegido cada opción. */
export const recuento = (respuestas: Readonly<Record<Id, { readonly opcion: number }>>, c: ContextoPregunta): readonly number[] =>
  c.pregunta.opciones.map((_, i) => Object.values(respuestas).filter((r) => r.opcion === i).length);
