/** Los cuatro juegos de la segunda tanda: último en pie, la apuesta, la bomba y la trola. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as M from '../src/dominio/motor.ts';
import { total } from '../src/dominio/puntos.ts';
import type { Sala, VistaModo } from '../src/dominio/tipos.ts';
import { NINGUNO } from '../src/dominio/veladas.ts';
import { vista } from '../src/dominio/vistas.ts';
import type { Vista } from '../src/dominio/vistas.ts';
import { misma, trola } from '../src/modos/trola.ts';
import { banco, buena, conGente, dePrueba, entorno, extras, juega, mala } from './comun.ts';

type Partida = ReturnType<typeof juega>;
const ve = (s: Sala, t: number, quien: string | null): Vista => vista(s, quien === null ? 'pantalla' : 'jugador', quien, entorno(t), extras);
const juego = <T extends VistaModo['tipo']>(p: Partida, tipo: T, quien: string | null = null): Extract<VistaModo, { tipo: T }> => {
  const j = ve(p.s, p.t, quien).juego;
  assert.equal(j?.tipo, tipo);
  return j as Extract<VistaModo, { tipo: T }>;
};
const de = (p: Partida, ...js: readonly string[]): readonly number[] => js.map((j) => total(p.s.libro, j));
const solo = (modo: keyof typeof NINGUNO, n: number, gente: readonly string[], mas: object = {}, preguntas = banco): Partida => juega(conGente(gente, { velada: 'propia', propia: { ...NINGUNO, [modo]: n }, ...mas }), preguntas);

test('último en pie: tres fallos y a la grada; el silencio también cuesta una vida', () => {
  const p = solo('vidas', 9, ['a', 'b', 'c']);
  for (let i = 0; i < 3; i++) {
    p.hasta('abrir', true); p.hace('a', { opcion: buena(p.s) }); if (i !== 1) p.hace('b', { opcion: mala(p.s) }); p.hace('c', { opcion: buena(p.s) });
    p.hasta('revelar');
    assert.deepEqual(juego(p, 'vidas').vidas.map((x) => x.vidas), [3, 2 - i, 3]); assert.deepEqual(juego(p, 'vidas').pierden, ['b']);
  }
  assert.deepEqual(de(p, 'a', 'b', 'c'), [900, 0, 900]);
  p.hasta('abrir'); p.hace('b', { opcion: buena(p.s) }); p.hace('a', { opcion: buena(p.s) }); p.hace('c', { opcion: mala(p.s) }); p.hasta('revelar');
  assert.deepEqual(de(p, 'a', 'b', 'c'), [1200, 200, 900], 'desde la grada también se suma');
  for (let i = 0; i < 2; i++) { p.hasta('abrir', true); p.hace('a', { opcion: buena(p.s) }); p.hace('b', { opcion: mala(p.s) }); p.hace('c', { opcion: mala(p.s) }); p.hasta('revelar'); }
  assert.ok(juego(p, 'vidas').fin); assert.deepEqual(de(p, 'a', 'c'), [1800 + 3 * 500, 900], 'queda una persona en pie: el juego acaba y sus vidas puntúan');
  p.hasta('podio'); assert.equal(M.numeroPregunta(p.s), 5, 'no se juegan las preguntas que sobran');
});

test('último en pie: si iban a caer todos a la vez, no cae nadie; sin conexión no se pierde vida', () => {
  const p = solo('vidas', 6, ['a', 'b']);
  for (let i = 0; i < 4; i++) { p.hasta('abrir', true); p.hace('a', { opcion: mala(p.s) }); p.hace('b', { opcion: mala(p.s) }); p.hasta('revelar'); }
  assert.deepEqual(juego(p, 'vidas').vidas.map((x) => x.vidas), [1, 1]);
  p.hasta('abrir'); p.s = M.conecta(p.s, 'a', false); p.hace('b', { opcion: buena(p.s) }); p.hasta('revelar'); p.s = M.conecta(p.s, 'a', true);
  assert.equal(juego(p, 'vidas').vidas.find((x) => x.quien === 'a')?.vidas, 1);
  const uno = solo('vidas', 9, ['a']);
  for (let i = 0; i < 3; i++) { uno.hasta('abrir', true); uno.hace('a', { opcion: mala(uno.s) }); uno.hasta('revelar'); }
  uno.hasta('podio'); assert.equal(M.numeroPregunta(uno.s), 2, 'a solas se juega hasta caer');
});

test('la apuesta: se apuesta viendo el tema y sin ver la pregunta; se gana o se pierde lo apostado', () => {
  const p = solo('apuesta', 3, ['a', 'b', 'c']);
  p.hasta('preparar');
  const antes = ve(p.s, p.t, 'a'); assert.ok(antes.pregunta?.tema); assert.equal(antes.pregunta?.texto, ''); assert.equal(antes.pregunta?.opciones, null);
  assert.deepEqual(juego(p, 'apuesta', 'a').mio, { saldo: 1000, fichas: null, puede: [100, 300, 600, 1000] }); assert.deepEqual(de(p, 'a', 'b', 'c'), [1000, 1000, 1000]);
  p.hace('a', { opcion: buena(p.s) }); assert.equal(juego(p, 'apuesta', 'a').mia, null, 'antes de la pregunta no se contesta');
  p.hace('a', { apuesta: 1000 }); p.hace('a', { apuesta: 100 }); p.hace('b', { apuesta: 777 }); p.hace('b', { apuesta: 600 });
  assert.equal(p.s.fase, 'preparar', 'falta una persona'); assert.deepEqual(juego(p, 'apuesta').apostaron, ['a', 'b']);
  assert.ok(!JSON.stringify(ve(p.s, p.t, 'c')).includes('"fichas":1000'), 'lo que apuestan los demás es secreto');
  p.hasta('leer'); p.hace('c', { apuesta: 1000 });
  p.hasta('abrir'); p.hace('c', { apuesta: 1000 }); p.hace('a', { opcion: mala(p.s) }); p.hace('b', { opcion: buena(p.s) });
  p.hasta('revelar');
  assert.deepEqual(de(p, 'a', 'b', 'c'), [0, 1600, 900], 'quien no apuesta se juega la mínima, y callar es fallar');
  assert.deepEqual(juego(p, 'apuesta').lista?.map((x) => x.cambio), [-1000, 600, -100]);
  p.hasta('preparar'); assert.deepEqual(juego(p, 'apuesta', 'a').mio?.puede, [100], 'sin saldo queda la mínima');
  const t = p.t; for (const j of ['a', 'b', 'c']) p.hace(j, { apuesta: 100 }); p.hasta('leer'); assert.ok(p.t - t < 3000, 'si ya han apostado todos, no se espera');
  p.hasta('abrir'); for (const j of ['a', 'b', 'c']) p.hace(j, { opcion: mala(p.s) }); p.hasta('revelar');
  assert.deepEqual(de(p, 'a', 'b', 'c'), [0, 1500, 800], 'nadie baja de cero');
});

test('la apuesta: con equipos, cada equipo recibe también su saldo', () => {
  const p = solo('apuesta', 1, ['a', 'b', 'c'], { equipos: 2 });
  p.hasta('preparar'); assert.deepEqual(de(p, '#0', '#1'), [1000, 1000]);
  p.hace('a', { apuesta: 1000 }); p.hace('b', { apuesta: 1000 }); p.hace('c', { apuesta: 1000 });
  p.hasta('abrir'); for (const j of ['a', 'b', 'c']) p.hace(j, { opcion: mala(p.s) }); p.hasta('revelar');
  assert.deepEqual(de(p, '#0', '#1'), [0, 0]);
});

test('la bomba: solo contesta quien la tiene, acertar la pasa, y nadie sabe cuándo estalla', () => {
  const p = solo('bomba', 15, ['a', 'b', 'c']);
  p.hasta('leer');
  const primera = juego(p, 'bomba').lleva ?? ''; const orden = ['a', 'b', 'c']; const [x, y] = [primera, orden[(orden.indexOf(primera) + 1) % 3] ?? ''];
  p.hace(y, { opcion: buena(p.s) }); assert.equal(p.s.fase, 'leer', 'los demás no pueden');
  p.hace(x, { opcion: buena(p.s) }, 1500); p.hasta('revelar'); assert.ok(juego(p, 'bomba').suelta); assert.deepEqual(de(p, x), [200]);
  p.hasta('leer'); assert.equal(juego(p, 'bomba').lleva, y);
  p.hace(y, { opcion: mala(p.s) }, 1500); p.hasta('leer', true); assert.equal(juego(p, 'bomba').lleva, y, 'fallar es quedársela');
  /* A partir de aquí nadie contesta. La hora del estallido no puede salir en ninguna vista. */
  const desde = p.t; let miradas = 0;
  while (p.s.fase === 'leer' || p.s.fase === 'abrir') {
    for (const q of [null, 'a', 'b', 'c']) { const v = ve(p.s, p.t, q); assert.equal(v.hasta, null); assert.ok(!/mecha|suerte/.test(JSON.stringify(v))); miradas += 1; }
    p.t += M.falta(p.s, p.t) ?? 0; p.s = M.avanza(p.s, entorno(p.t));
  }
  assert.ok(miradas >= 8); p.hasta('revelar');
  assert.ok(p.t - desde > 10_000 && p.t - desde < 46_000, `${p.t - desde} ms`); assert.ok(juego(p, 'bomba').estalla);
  assert.deepEqual(['a', 'b', 'c'].map((j) => (j === y ? 0 : j === x ? 500 : 300)), de(p, 'a', 'b', 'c'), 'ganan los que se libran');
  p.hasta('podio'); assert.equal(M.numeroPregunta(p.s), 2, 'una bomba, y se acaba');
});

test('la bomba: dura lo mismo aunque se pase deprisa, y no se queda en manos de quien se va', () => {
  const p = solo('bomba', 15, ['a', 'b']); let gastado = 0;
  for (let i = 0; i < 15 && p.s.fase !== 'podio'; i++) {
    p.hasta('leer', i > 0); const q = juego(p, 'bomba').lleva ?? ''; p.hace(q, { opcion: buena(p.s) }, 2400); gastado += 2400; p.hasta('revelar');
    if (juego(p, 'bomba').estalla) break;
  }
  assert.ok(gastado <= 48_000);
  const r = solo('bomba', 15, ['a', 'b', 'c']); r.hasta('abrir'); const tiene = juego(r, 'bomba').lleva ?? '';
  r.s = M.asienta(M.conecta(r.s, tiene, false), entorno(r.t)); r.hasta('leer', true);
  assert.notEqual(juego(r, 'bomba').lleva, tiene); assert.deepEqual(de(r, 'a', 'b', 'c'), [0, 0, 0]);
  const resta = solo('bomba', 15, ['a', 'b'], { restar: true }); resta.hasta('puntos'); assert.deepEqual([...de(resta, 'a', 'b')].sort((m, n) => m - n), [-300, 300]);
});

test('la trola: la verdad se esconde entre las mentiras, y se puntúa por acertar y por engañar', () => {
  const p = solo('trola', 2, ['a', 'b', 'c', 'd']);
  p.hasta('abrir'); const verdad = M.preguntaActual(p.s)?.opciones[buena(p.s)] ?? '';
  for (const q of [null, 'a']) assert.equal(ve(p.s, p.t, q).pregunta?.opciones, null, 'las opciones de la pregunta no se enseñan');
  p.hace('a', { trola: `  ${verdad.toLowerCase()}. ` }); assert.equal(juego(p, 'trola', 'a').mio?.rechazo, 'verdad'); assert.equal(juego(p, 'trola', 'a').mio?.texto, null);
  p.hace('a', { trola: 'mierda pinchada' }); assert.equal(juego(p, 'trola', 'a').mio?.rechazo, 'fea');
  p.hace('a', { trola: 'el queso' }); p.hace('b', { trola: 'Queso.' }); p.hace('c', { trola: 'x'.repeat(80) }); p.hace('c', { trola: 'otra' }); p.hace('d', { trola: '  ' }); p.hace('d', { voto: 0 });
  assert.equal(juego(p, 'trola').fase, 'escribe'); assert.deepEqual(juego(p, 'trola').respondieron, ['a', 'b', 'c']);
  assert.ok(!JSON.stringify(ve(p.s, p.t, 'b')).toLowerCase().includes('el queso'), 'lo que escriben los demás no se ve');
  p.hace('d', { trola: 'la luna' });
  const l = juego(p, 'trola', 'a'); assert.equal(l.fase, 'vota'); assert.equal(l.textos?.length, 4, 'las dos iguales van juntas'); assert.equal(l.quien, null); assert.ok(l.textos?.every((t) => t.length <= 30));
  const en = (t: string): number => l.textos?.indexOf(t) ?? -1;
  assert.equal(l.mio?.propia, en('El queso')); p.hace('a', { voto: en('El queso') }); assert.equal(juego(p, 'trola', 'a').mio?.voto, null, 'no se vota la propia');
  p.hace('a', { voto: en(verdad) }); p.hace('b', { voto: en('La luna') }); p.hace('c', { voto: en('El queso') }); p.hace('c', { voto: en(verdad) }); p.hace('d', { voto: en('El queso') });
  p.hasta('revelar'); assert.deepEqual(de(p, 'a', 'b', 'c', 'd'), [2000, 1000, 0, 500]);
  assert.deepEqual(juego(p, 'trola').quien?.[en('El queso')], { autores: ['a', 'b'], votos: ['c', 'd'], verdad: false });
  p.hasta('abrir'); p.hasta('podio'); assert.equal(ve(p.s, p.t, null).premios.find((x) => x.titulo === 'Quien mejor miente')?.dato, 'Picaron 2');
});

test('la trola: nadie escribe, o escriben muchos: siempre hay entre qué elegir y siempre está la verdad', () => {
  const nadie = solo('trola', 1, ['a', 'b']); nadie.hasta('abrir'); while (juego(nadie, 'trola').fase === 'escribe') { nadie.t += M.falta(nadie.s, nadie.t) ?? 0; nadie.s = M.avanza(nadie.s, entorno(nadie.t)); }
  assert.equal(nadie.s.fase, 'abrir'); assert.equal(juego(nadie, 'trola').textos?.length, 4); nadie.hasta('podio');
  const muchos = Array.from({ length: 20 }, (_, i) => `j${i}`);
  const p = solo('trola', 1, muchos); p.hasta('abrir'); const verdad = M.preguntaActual(p.s)?.opciones[buena(p.s)] ?? ''; muchos.forEach((j, i) => p.hace(j, { trola: `mentira ${i}` }));
  const l = juego(p, 'trola'); assert.equal(l.textos?.length, 8, 'las que caben en la tele'); assert.ok(l.textos?.includes(verdad));
  p.s = M.masTiempo(p.s, 10, entorno(p.t)); assert.equal(juego(p, 'trola').hasta, l.hasta + 10_000, 'el tiempo extra vale también para votar');
});

test('la trola: compara respuestas y descarta preguntas que no se entienden sin opciones', () => {
  for (const [a, b] of [['El Pacífico', 'pacifico'], ['De búfala', 'bufala'], ['En el Himalaya', 'himalaya'], ['A cien', '¡Cien!'], ['Tomate, pepino', 'tomate pepino']] as const) assert.equal(misma(a), misma(b));
  assert.notEqual(misma('El queso'), misma('El beso'));
  const vale = (texto: string, mas = {}): boolean => trola.sirve(dePrueba(1, { texto, ...mas }));
  assert.ok(vale('¿Qué fabrican las abejas?') && vale('¿De qué país es esta bandera?')); assert.ok(!vale('¿Cuál de estos animales vuela?') && !vale('¿Qué frase es verdadera?') && !vale('¿Qué es?', { opciones: ['x'.repeat(31), 'b', 'c', 'd'] }));
  for (const raro of [null, 'hola', {}, { trola: 5 }, { trola: '' }, { trola: '\u200b\u202e' }, { voto: 1.5 }, { trola: '...' }]) assert.equal(trola.lee(raro), null);
  assert.deepEqual(trola.lee({ trola: 'uno\u202e\n dos' }), { tipo: 'trola', texto: 'Uno dos' });
});
