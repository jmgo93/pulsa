import assert from 'node:assert/strict';
import * as M from '../src/dominio/motor.ts';
import type { Entorno, Pregunta, Sala } from '../src/dominio/tipos.ts';
import { mezclaAjustes } from '../src/dominio/validar.ts';

export const dePrueba = (i: number, mas: Partial<Pregunta> = {}): Pregunta => ({ id: `p${i}`, texto: `Pregunta ${i}`, opciones: [`SECRETO${i}`, `b${i}`, `c${i}`, `d${i}`], explicacion: `PORQUE${i}`, tema: `T${i % 5}`, dificultad: 1 + (i % 5), edadMinima: 6, numero: null, imagen: null, credito: '', epoca: null, sobre: '', aclara: false, propia: false, ...mas });
export const deNumero = (i: number, valor: number, unidad = 'metros'): Pregunta => dePrueba(i, { id: `n${i}`, texto: `Numérica ${i}`, opciones: [], numero: { valor, unidad } });
export const banco: readonly Pregunta[] = [...Array.from({ length: 40 }, (_, i) => dePrueba(i)), ...Array.from({ length: 8 }, (_, i) => deNumero(100 + i, 7_654_321 + i))];

let n = 0;
/** Azar fijo y hora a mano: cada prueba da siempre lo mismo. */
export const entorno = (ahora: number, preguntas = banco): Entorno => ({ mundo: { ahora, azar: (m) => (n += 7) % m, id: () => `id${n++}` }, fonoteca: (t, r) => ({ archivo: `${t}.${r}`, ms: 1000 }), banco: preguntas, ventanaMs: 120 });
export const extras = { direcciones: [], direccion: 0, haySonido: true, hayPantalla: true, canciones: 0, falloMusica: null };
export const conGente = (ids: readonly string[], ajustes: object = {}): Sala => {
  let s = M.salaNueva('ABCD');
  s = { ...s, ajustes: mezclaAjustes(s.ajustes, ajustes) };
  ids.forEach((id) => { s = M.entra(s, { id, testigo: `TESTIGO-${id}`, nombre: id, color: 0, figura: 0 }) ?? s; });
  return s;
};
export const buena = (s: Sala): number => M.preguntaActual(s)?.correcta ?? -1;
export const mala = (s: Sala): number => (buena(s) + 1) % 4;

/** Una partida con su reloj: avanza sola hasta donde se le pida. */
export const juega = (inicial: Sala, preguntas = banco): { s: Sala; t: number; hasta: (f: Sala['fase'], salta?: boolean) => void; hace: (quien: string, accion: unknown, espera?: number) => void } => {
  const p = {
    s: M.empieza(inicial, entorno(1000, preguntas)), t: 1000,
    /** `salta`: sale antes de la fase en la que ya está. */
    hasta(f: Sala['fase'], salta = false): void {
      let fuera = !salta;
      for (let i = 0; i < 2000; i++) {
        if (p.s.fase !== f) fuera = true;
        if (fuera && p.s.fase === f) return;
        const queda = M.falta(p.s, p.t);
        assert.notEqual(queda, null, `se para en ${p.s.fase} sin llegar a ${f}`);
        p.t += queda ?? 0;
        p.s = M.avanza(p.s, entorno(p.t, preguntas));
      }
      assert.fail(`no llega a ${f}`);
    },
    hace(quien: string, accion: unknown, espera = 5): void { p.t += espera; p.s = M.actua(p.s, quien, accion, p.t, entorno(p.t, preguntas)); },
  };
  return p;
};
