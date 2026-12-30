import type { EstiloLectura, Id } from './tipos.ts';
import { llano } from './validar.ts';

/**
 * Órdenes escritas por quien lleva el mando: «más despacio», «dale 200 a los verdes».
 * Es una gramática cerrada, sin IA: lo que no entiende, lo dice.
 */
export type Dicho = {
  readonly tipo: string;
  readonly datos?: unknown;
  /** Lo que se va a hacer, para enseñarlo. */
  readonly hace: string;
  /** Cambia puntos o acaba la partida: hay que confirmar. */
  readonly confirma: boolean;
};
/** `para`: jugador o equipo, con los nombres por los que se le puede llamar. */
export type Nombrable = { readonly id: Id; readonly nombres: readonly string[]; readonly rotulo: string };

const CARDINALES: Readonly<Record<string, number>> = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, quince: 15, veinte: 20, treinta: 30, cien: 100, doscientos: 200, trescientos: 300, quinientos: 500, mil: 1000 };
const cifraEn = (t: string): number | null => {
  const n = /\d[\d.]*/.exec(t)?.[0];
  if (n) return Number(n.replace(/\./g, ''));
  const palabra = t.split(/[^a-z]+/).find((p) => CARDINALES[p] !== undefined);
  return palabra ? (CARDINALES[palabra] ?? null) : null;
};

const ESTILOS: readonly { readonly si: RegExp; readonly estilo: EstiloLectura; readonly rotulo: string }[] = [
  { si: /toda velocidad|toda pastilla|ametralladora|a tope/, estilo: 'ametralladora', rotulo: 'a toda velocidad' },
  { si: /suspense|misterio|intriga|emocion/, estilo: 'suspense', rotulo: 'con suspense' },
  { si: /no leas las (opciones|respuestas)|sin (opciones|respuestas)|solo la pregunta/, estilo: 'solo-pregunta', rotulo: 'solo la pregunta' },
  { si: /calla|callate|sin voz|silencio|no leas/, estilo: 'muda', rotulo: 'sin voz' },
  { si: /despacio|lent[oa]|calma|tranquil/, estilo: 'lento', rotulo: 'más despacio' },
  { si: /rapid[oa]|deprisa|ligero|aprisa/, estilo: 'rapido', rotulo: 'más deprisa' },
  { si: /normal|lee las (opciones|respuestas)|vuelve a leer|con voz/, estilo: 'normal', rotulo: 'a velocidad normal' },
];

const aQuien = (t: string, gente: readonly Nombrable[]): Nombrable | null => {
  const dentro = (n: string): boolean => ` ${t.replace(/[^a-z0-9]+/g, ' ')} `.includes(` ${llano(n).replace(/[^a-z0-9]+/g, ' ').trim()} `);
  const largos = gente.map((g) => ({ g, n: Math.max(0, ...g.nombres.filter(dentro).map((x) => x.length)) })).sort((a, b) => b.n - a.n);
  return largos[0] && largos[0].n > 0 ? largos[0].g : null;
};

export const interpreta = (frase: string, gente: readonly Nombrable[]): Dicho | null => {
  const t = llano(frase).replace(/[¡!¿?.,;]+(?=\s|$)/g, '').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const n = cifraEn(t);
  const quita = /\b(quita|quitale|resta|restale|menos)\b/.test(t);
  if (/segundo/.test(t)) {
    if (n === null || !(quita || /\b(da|dale|dales|pon|suma|anade|mas|otros|regala)\b/.test(t))) return null;
    return { tipo: 'tiempo', datos: { segundos: quita ? -n : n }, hace: `${quita ? 'Quitar' : 'Añadir'} ${n} segundos`, confirma: false };
  }
  const para = aQuien(t, gente);
  if (para && n !== null && /\b(da|dale|dales|suma|sumale|pon|ponle|regala|quita|quitale|resta|restale)\b/.test(t)) {
    if (n < 1 || n > 5000) return null;
    return { tipo: 'sumar', datos: { quien: para.id, puntos: quita ? -n : n }, hace: `${quita ? 'Quitar' : 'Dar'} ${n} puntos a ${para.rotulo}`, confirma: true };
  }
  if (/\b(termina|terminar|acaba|acabar|fin de la partida)\b/.test(t)) return { tipo: 'terminar', hace: 'Terminar la partida y pasar al podio', confirma: true };
  if (/\b(anula|anular|invalida|no vale)\b/.test(t)) return { tipo: 'anular', hace: 'Anular la pregunta y devolver sus puntos', confirma: true };
  if (/\b(repite|repetir|repitela|otra vez la pregunta|de nuevo)\b/.test(t)) return { tipo: 'repetir', hace: 'Repetir la pregunta', confirma: false };
  if (/\b(sigue|seguir|seguimos|continua|reanuda)\b/.test(t)) return { tipo: 'seguir', hace: 'Seguir', confirma: false };
  if (/\b(pausa|para|espera|un momento|quieto)\b/.test(t)) return { tipo: 'pausa', hace: 'Pausar', confirma: false };
  const e = ESTILOS.find((x) => x.si.test(t));
  if (e) {
    const prestado = /siguiente|proxima/.test(t);
    const cuantas = Math.min(20, n ?? 1);
    return prestado
      ? { tipo: 'prestar', datos: { estilo: e.estilo, preguntas: cuantas }, hace: `Leer ${e.rotulo} ${cuantas === 1 ? 'la próxima pregunta' : `las ${cuantas} próximas`}`, confirma: false }
      : { tipo: 'ajustes', datos: { estilo: e.estilo }, hace: `Leer ${e.rotulo}`, confirma: false };
  }
  if (/\b(siguiente|salta|pasa|adelante|venga)\b/.test(t)) return { tipo: 'siguiente', hace: 'Pasar a lo siguiente', confirma: false };
  return null;
};
