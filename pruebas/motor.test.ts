import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as M from '../src/dominio/motor.ts';
import { anulaPregunta, porRacha, porVelocidad, total } from '../src/dominio/puntos.ts';
import { acota, mediana, ventana } from '../src/dominio/reloj.ts';
import type { Entorno, EstiloLectura, Pregunta, Sala } from '../src/dominio/tipos.ts';
import { leePreguntas, limpiaNombre, mezclaAjustes } from '../src/dominio/validar.ts';
import { vista } from '../src/dominio/vistas.ts';

const banco: Pregunta[] = Array.from({ length: 24 }, (_, i) => ({ id: `p${i}`, texto: `Pregunta ${i}`, opciones: [`SECRETO${i}`, `b${i}`, `c${i}`, `d${i}`], explicacion: `PORQUE${i}`, tema: `T${i % 5}`, dificultad: 1 + (i % 5), edadMinima: 6, numero: null, imagen: null, credito: '', epoca: null, sobre: '', aclara: false, propia: false }));
let n = 0;
const ent = (ahora: number): Entorno => ({ mundo: { ahora, azar: (m) => (n += 7) % m, id: () => `id${n++}` }, fonoteca: (t, r) => ({ archivo: `${t}.${r}`, ms: 1000 }), banco, ventanaMs: 120 });
const extras = { direcciones: [], direccion: 0, haySonido: true, hayPantalla: true, canciones: 0, falloMusica: null };
const conGente = (ids: readonly string[], ajustes: object = {}): Sala => {
  let s = M.salaNueva('ABCD');
  ids.forEach((id) => { s = M.entra(s, { id, testigo: `TESTIGO-${id}`, nombre: id, color: 0, figura: 0 }) ?? s; });
  return { ...s, ajustes: mezclaAjustes(s.ajustes, ajustes) };
};
/** Deja correr el reloj hasta llegar a una fase. */
const hasta = (s: Sala, t: number, fase: Sala['fase'], pregunta = -1): [Sala, number] => {
  let x = s; let h = t;
  for (let i = 0; i < 400 && !(x.fase === fase && (pregunta < 0 || M.numeroPregunta(x) === pregunta)); i++) {
    const f = M.falta(x, h);
    if (f === null) break;
    h += f; x = M.avanza(x, ent(h));
  }
  assert.equal(x.fase, fase);
  return [x, h];
};
const buena = (s: Sala): number => M.preguntaActual(s)?.correcta ?? -1;

test('puntos por velocidad y racha', () => {
  assert.equal(porVelocidad(0), 1000); assert.equal(porVelocidad(1), 500); assert.equal(porVelocidad(0.5), 750);
  assert.deepEqual([1, 2, 3, 6, 9].map(porRacha), [0, 100, 200, 500, 500]);
});

test('todos a la vez: acierto, racha, fallo y una sola respuesta por persona', () => {
  let [s, t] = hasta(M.empieza(conGente(['a', 'b'], { velada: 'todos' }), ent(1000)), 1000, 'abrir');
  s = M.actua(s, 'a', { opcion: buena(s) }, t, ent(t));
  s = M.actua(s, 'a', { opcion: (buena(s) + 1) % 4 }, t + 5, ent(t + 5));
  s = M.actua(s, 'b', { opcion: (buena(s) + 1) % 4 }, t + 10, ent(t + 10));
  assert.equal(s.fase, 'cerrar', 'se cierra al contestar todos');
  [s, t] = hasta(s, t, 'revelar');
  assert.equal(total(s.libro, 'a'), 1000); assert.equal(total(s.libro, 'b'), 0);
  [s, t] = hasta(s, t, 'abrir', 1);
  s = M.actua(s, 'a', { opcion: buena(s) }, t + 7500, ent(t + 7500));
  [s, t] = hasta(s, t + 7500, 'revelar');
  assert.equal(total(s.libro, 'a'), 1000 + 750 + 100);
  s = M.anula(s, ent(t));
  assert.equal(total(s.libro, 'a'), 1000, 'anular devuelve los puntos'); assert.equal(s.rachas.a?.actual, 1);
  assert.equal(s.libro.length, 5, 'el libro no borra');
});

test('pulsador: gana quien pulsó antes aunque llegue después; rebote al 50 %', () => {
  let [s, t] = hasta(M.empieza(conGente(['a', 'b', 'c'], { velada: 'pulsador', restar: true }), ent(1000)), 1000, 'leer');
  t += 900;
  s = M.actua(s, 'b', { pulso: true }, t, ent(t + 10));
  assert.equal(s.fase, 'abrir', 'pulsar corta la lectura');
  s = M.actua(s, 'a', { pulso: true }, t - 50, ent(t + 100));
  s = M.avanza(s, ent(t + 131));
  const v = vista(s, 'jugador', 'a', ent(t + 131), extras);
  assert.ok(v.juego?.tipo === 'pulsador' && v.juego.turno === 'a');
  assert.deepEqual(v.juego.diferencias, [{ quien: 'a', ms: 0 }, { quien: 'b', ms: 50 }]);
  t += 200;
  assert.equal(M.actua(s, 'b', { opcion: buena(s) }, t, ent(t)).fase, 'abrir', 'solo contesta quien tiene el turno');
  s = M.actua(s, 'a', { opcion: (buena(s) + 1) % 4 }, t, ent(t));
  s = M.actua(s, 'a', { pulso: true }, t + 50, ent(t + 50));
  s = M.actua(s, 'c', { pulso: true }, t + 60, ent(t + 60));
  s = M.avanza(s, ent(t + 200));
  s = M.actua(s, 'c', { opcion: buena(s) }, t + 300, ent(t + 300));
  [s] = hasta(s, t + 300, 'revelar');
  assert.deepEqual(['a', 'b', 'c'].map((j) => total(s.libro, j)), [-250, 0, 250]);
});

test('pulsador: anticiparse bloquea un segundo; no contestar a tiempo es fallo', () => {
  let [s, t] = hasta(M.empieza(conGente(['a', 'b'], { velada: 'pulsador' }), ent(1000)), 1000, 'preparar');
  s = M.actua(s, 'a', { pulso: true }, t + 1700, ent(t + 1700));
  s = M.pantallaLista(s, 0, ent(t + 1800));
  assert.equal(s.fase, 'leer');
  s = M.actua(s, 'a', { pulso: true }, t + 2500, ent(t + 2500));
  assert.equal(s.fase, 'leer', 'sigue vetado');
  s = M.actua(s, 'a', { pulso: true }, t + 2750, ent(t + 2750));
  s = M.avanza(s, ent(t + 2900));
  s = M.avanza(s, ent(t + 10_000));
  const v = vista(s, 'pantalla', null, ent(t + 10_000), extras);
  assert.ok(v.juego?.tipo === 'pulsador' && v.juego.fuera.includes('a') && v.juego.rebote);
});

test('la solución no sale antes de revelar, ni la explicación, ni los testigos', () => {
  for (const velada of ['todos', 'pulsador'] as const) {
    let s = M.empieza(conGente(['a', 'b'], { velada }), ent(1000)); let t = 1000; let vistas = 0;
    while (s.fase !== 'podio') {
      const p = M.preguntaActual(s);
      for (const [papel, quien] of [['pantalla', null], ['jugador', 'a']] as const) {
        const x = vista(s, papel, quien, ent(t), extras);
        const txt = JSON.stringify(x);
        assert.ok(!txt.includes('TESTIGO'));
        assert.ok(!Object.values(s.clips).some((a) => txt.includes(a)), 'sin nombres de archivo');
        if (s.fase !== 'revelar' && s.fase !== 'puntos') {
          assert.equal(x.solucion, null); assert.ok(!txt.includes(p?.explicacion ?? '?') && !txt.includes('"correcta"')); vistas++;
          assert.ok(!Object.values(s.clips).some((a) => a.startsWith('PORQUE')), 'ni en la precarga');
        }
      }
      if (s.fase === 'abrir' && velada === 'todos') s = M.actua(s, 'a', { opcion: buena(s) }, t, ent(t));
      const f = M.falta(s, t); assert.notEqual(f, null); t += f ?? 0; s = M.avanza(s, ent(t));
    }
    assert.ok(vistas > 60);
  }
});

test('la pausa congela el tiempo y sobrevive a guardar y cargar', () => {
  let [s, t] = hasta(M.empieza(conGente(['a', 'b'], { velada: 'todos' }), ent(1000)), 1000, 'abrir');
  const antes = M.falta(s, t + 3000);
  s = JSON.parse(JSON.stringify(M.pausa(s, 'manual', t + 3000))) as Sala;
  assert.equal(M.falta(s, t + 90_000), null);
  s = M.sigue(s, t + 90_000);
  assert.equal(M.falta(s, t + 90_000), antes);
  s = M.actua(s, 'a', { opcion: buena(s) }, t + 90_000, ent(t + 90_000));
  [s] = hasta(s, t + 90_000, 'revelar');
  assert.equal(total(s.libro, 'a'), porVelocidad(3000 / 15_000));
});

test('reloj: la hora se acota y falsear la latencia casi no da ventaja', () => {
  assert.equal(acota(1000, 1100, 200), 1000); assert.equal(acota(0, 1100, 20), 1050); assert.equal(acota(5000, 1100, 20), 1100);
  assert.equal(acota(0, 1100, 99_999), 1100 - 150 - 30, 'con tope');
  assert.equal(mediana([10, 12, 11, 900, 950]), 12, 'unas pocas medidas infladas no cuentan');
  assert.equal(ventana([20, 200]), 240); assert.equal(ventana([5]), 120); assert.equal(ventana([900]), 250);
  /* Retrasos de ida y vuelta de 20 y 200 ms: el lento pulsó 15 ms antes y su aviso llega 75 ms después. */
  const lento = acota(5000, 5100, 200); const rapido = acota(5015, 5025, 20);
  assert.ok(lento < rapido);
});

test('estilos de lectura: cambian ritmo, voz y opciones', () => {
  const dura = (estilo: EstiloLectura): number => { const [s] = hasta(M.empieza(conGente(['a'], { velada: 'todos', estilo }), ent(1000)), 1000, 'leer'); return (s.lectura?.fin ?? 0) - (s.lectura?.inicio ?? 0); };
  assert.ok(dura('ametralladora') < dura('rapido') && dura('rapido') < dura('normal') && dura('normal') < dura('lento') && dura('lento') < dura('suspense'));
  assert.ok(dura('solo-pregunta') < dura('normal'));
  const [m] = hasta(M.empieza(conGente(['a'], { velada: 'todos', estilo: 'muda' }), ent(1000)), 1000, 'leer');
  assert.ok(m.lectura?.piezas.every((p) => p.clip === null));
});

test('no repite preguntas entre partidas y quien presenta no compite', () => {
  let s = M.empieza(conGente(['a', 'b'], { velada: 'corta' }), ent(1)); const una = s.vistas;
  s = M.empieza(M.termina(s, ent(2)), ent(3));
  assert.equal(new Set(s.vistas).size, 20); assert.ok(una.every((x) => s.vistas.includes(x)));
  const p = M.presentador(conGente(['a', 'b'], { velada: 'todos' }), 'a', true);
  const [x, t] = hasta(M.empieza(p, ent(1)), 1, 'abrir');
  assert.equal(M.actua(x, 'a', { opcion: 0 }, t, ent(t)), x);
  assert.equal(M.compiten(M.presentador(x, 'a', false)).length, 1, 'no puede volver a jugar a mitad');
});

test('entradas de fuera', () => {
  assert.equal(limpiaNombre('  <b>Ana</b>  '), 'bAnab'); assert.equal(limpiaNombre('   '), null); assert.equal(limpiaNombre('p.u.t.a'), null);
  assert.equal(leePreguntas([{ texto: '¿?', opciones: ['a', 'a', 'b', 'c'] }], 'x').errores.length, 1);
  assert.deepEqual(anulaPregunta([], 0), []);
});
