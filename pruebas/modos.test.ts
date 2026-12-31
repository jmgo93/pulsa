import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as M from '../src/dominio/motor.ts';
import { idEquipo, total } from '../src/dominio/puntos.ts';
import type { Sala, VistaModo } from '../src/dominio/tipos.ts';
import { mezclaAjustes } from '../src/dominio/validar.ts';
import { NINGUNO, ORDEN } from '../src/dominio/veladas.ts';
import { vista } from '../src/dominio/vistas.ts';
import { banco, buena, conGente, deNumero, dePrueba, entorno, extras, juega, mala } from './comun.ts';

const jugador = <T extends VistaModo['tipo']>(s: Sala, quien: string, t: number, tipo: T): Extract<VistaModo, { tipo: T }> => {
  const j = vista(s, 'jugador', quien, entorno(t), extras).juego;
  assert.equal(j?.tipo, tipo);
  return j as Extract<VistaModo, { tipo: T }>;
};

test('escalera: sube, se planta, cae al seguro y pasa a la grada', () => {
  const p = juega(conGente(['a', 'b', 'c'], { velada: 'propia', propia: { todos: 0, cifras: 0, pulsador: 0, lluvia: 0, escalera: 8 } }));
  p.hasta('abrir');
  p.hace('a', { planta: true });
  assert.equal(jugador(p.s, 'a', p.t, 'escalera').mio?.hecho, null, 'sin escalones no hay nada que guardar');
  for (let i = 0; i < 6; i++) {
    for (const j of ['a', 'b', 'c']) p.hace(j, { opcion: buena(p.s) });
    p.hasta('revelar');
    if (i < 5) p.hasta('abrir');
  }
  assert.deepEqual(['a', 'b', 'c'].map((j) => total(p.s.libro, j)), [6000, 6000, 6000]);
  p.hasta('abrir');
  p.hace('a', { planta: true }); p.hace('b', { opcion: mala(p.s) }); p.hace('c', { opcion: buena(p.s) });
  p.hasta('revelar');
  assert.deepEqual(['a', 'b', 'c'].map((j) => total(p.s.libro, j)), [6000, 5000, 7000], 'se planta con 6, cae al seguro del 5, sube a 7');
  assert.deepEqual(['a', 'b', 'c'].map((j) => jugador(p.s, j, p.t, 'escalera').mio?.estado), ['planta', 'cae', 'sube']);
  p.s = M.anula(p.s, entorno(p.t));
  assert.deepEqual(['a', 'b', 'c'].map((j) => total(p.s.libro, j)), [6000, 6000, 6000], 'anular deshace la caída');
  p.hasta('abrir');
  assert.equal(jugador(p.s, 'b', p.t, 'escalera').mio?.estado, 'sube', 'y devuelve al escalón');
  p.hace('a', { planta: true }); p.hace('b', { opcion: mala(p.s) }); p.hace('c', { opcion: buena(p.s) });
  p.hasta('podio');
  assert.equal(p.s.rondas[0]?.preguntas.length, 8);
});

test('escalera: acaba antes si nadie sigue subiendo; desde la grada también se puntúa', () => {
  const p = juega(conGente(['a', 'b'], { velada: 'propia', propia: { todos: 0, cifras: 0, pulsador: 0, lluvia: 0, escalera: 8 } }));
  p.hasta('abrir'); p.hace('a', { opcion: buena(p.s) }); p.hace('b', { opcion: mala(p.s) });
  p.hasta('abrir', true); p.hace('b', { comodin: 'mitad' });
  assert.deepEqual(jugador(p.s, 'b', p.t, 'escalera').mio?.gastados, [], 'en la grada no hay comodines');
  p.hace('b', { opcion: buena(p.s) }); p.hace('a', { opcion: mala(p.s) });
  p.hasta('revelar');
  assert.equal(total(p.s.libro, 'b'), 200); assert.equal(total(p.s.libro, 'a'), 0);
  p.hasta('podio');
  assert.equal(M.numeroPregunta(p.s), 1, 'solo se han hecho dos preguntas');
});

test('escalera: los comodines valen una vez y el 50 % nunca quita la buena', () => {
  for (let v = 0; v < 12; v++) {
    const p = juega(conGente(['a', 'b'], { velada: 'escalera' }));
    p.hasta('abrir');
    p.hace('a', { comodin: 'mitad' });
    const uno = jugador(p.s, 'a', p.t, 'escalera').mio;
    assert.equal(uno?.quitadas.length, 2); assert.ok(!uno?.quitadas.includes(buena(p.s)));
    assert.equal(jugador(p.s, 'b', p.t, 'escalera').mio?.quitadas.length, 0, 'lo de cada cual es suyo');
    p.hace('a', { opcion: uno?.quitadas[0] });
    assert.equal(jugador(p.s, 'a', p.t, 'escalera').mio?.opcion, null, 'una opción quitada no se puede elegir');
    p.hace('b', { opcion: mala(p.s) }); p.hace('a', { comodin: 'publico' });
    assert.deepEqual(jugador(p.s, 'a', p.t, 'escalera').mio?.publico?.reduce((x, y) => x + y, 0), 1);
    p.hace('a', { comodin: 'salto' });
    p.hasta('revelar');
    const tras = jugador(p.s, 'a', p.t, 'escalera').mio;
    assert.equal(tras?.nivel, 0); assert.equal(tras?.estado, 'sube', 'saltar no hace caer'); assert.deepEqual([...(tras?.gastados ?? [])].sort(), ['mitad', 'publico', 'salto']);
    p.hasta('abrir'); p.hace('a', { comodin: 'mitad' });
    assert.equal(jugador(p.s, 'a', p.t, 'escalera').mio?.quitadas.length, 0, 'ya estaba gastado');
  }
});

test('escalera: quien se queda sin conexión no cae', () => {
  const p = juega(conGente(['a', 'b'], { velada: 'escalera' }));
  p.hasta('abrir'); p.s = M.conecta(p.s, 'a', false); p.hace('b', { opcion: buena(p.s) });
  p.hasta('revelar'); p.s = M.conecta(p.s, 'a', true);
  p.hasta('abrir');
  assert.equal(jugador(p.s, 'a', p.t, 'escalera').mio?.estado, 'sube');
});

test('lluvia: se contesta mientras lee, va encadenada y la clasificación espera al final', () => {
  const p = juega(conGente(['a', 'b'], { velada: 'propia', propia: { todos: 0, cifras: 0, pulsador: 0, lluvia: 4, escalera: 0 }, restar: true }));
  const fases: string[] = [];
  for (let i = 0; i < 4; i++) {
    p.hasta('leer'); p.hace('a', { opcion: buena(p.s) }, 700); if (i === 0) p.hace('b', { opcion: mala(p.s) });
    p.hasta('revelar'); p.s = { ...p.s }; fases.push(p.s.fase);
    const antes = p.t; if (i < 3) { p.hasta('preparar'); assert.ok(p.t - antes < 2000, 'sin parada entre preguntas'); }
  }
  assert.equal(total(p.s.libro, 'a'), 800); assert.equal(total(p.s.libro, 'b'), -100);
  p.hasta('puntos'); assert.equal(p.s.indice, 3);
});

test('aproxímate: premia la cercanía, reparte según la gente y celebra clavarlo', () => {
  const solo = [deNumero(1, 100)];
  const p = juega(conGente(['a', 'b', 'c', 'd', 'e'], { velada: 'cifras' }), solo);
  p.hasta('abrir');
  p.hace('a', { valor: 100 }); p.hace('a', { valor: 3 }); p.hace('b', { valor: 90 }); p.hace('c', { valor: 110 }); p.hace('d', { valor: 130 }); p.hace('e', { valor: -4 }); p.hace('e', { valor: 1.5 }); p.hace('e', { valor: 9000 });
  p.hasta('revelar');
  assert.deepEqual(['a', 'b', 'c', 'd', 'e'].map((j) => total(p.s.libro, j)), [1500, 600, 600, 0, 0], 'empatar en cercanía comparte premio');
  const v = vista(p.s, 'pantalla', null, entorno(p.t, solo), extras);
  assert.equal(v.solucion?.numero, 100); assert.ok(v.juego?.tipo === 'cifras' && v.juego.lista?.[0]?.quien === 'a');
  const dos = juega(conGente(['a', 'b'], { velada: 'cifras' }), solo);
  dos.hasta('abrir'); dos.hace('a', { valor: 1 }); dos.hace('b', { valor: 99 }); dos.hasta('revelar');
  assert.deepEqual(['a', 'b'].map((j) => total(dos.s.libro, j)), [0, 1000], 'entre dos, solo puntúa uno');
});

test('equipos: media de miembros, pulsador entero y fallo que deja fuera a todo el equipo', () => {
  let sala = conGente(['a', 'b', 'c'], { equipos: 2, velada: 'todos' });
  assert.deepEqual(sala.jugadores.map((j) => j.equipo), [0, 1, 0], 'entran repartidos');
  sala = M.cambiaEquipo(sala, 'a', 9); assert.equal(sala.jugadores[0]?.equipo, 0);
  const p = juega(sala);
  p.hasta('abrir'); p.hace('a', { opcion: buena(p.s) }, 0); p.hace('b', { opcion: buena(p.s) }, 0); p.hace('c', { opcion: mala(p.s) }, 0); p.hasta('revelar');
  assert.deepEqual([idEquipo(0), idEquipo(1)].map((e) => total(p.s.libro, e)), [500, 1000]);
  p.s = M.conAjustes(p.s, mezclaAjustes(p.s.ajustes, { equipos: 0 })); assert.equal(p.s.ajustes.equipos, 2, 'no se cambian a mitad');
  const q = juega(conGente(['a', 'b', 'c'], { equipos: 2, velada: 'pulsador' }));
  q.hasta('abrir'); q.hace('a', { pulso: true }); q.t += 130; q.s = M.avanza(q.s, entorno(q.t)); q.hace('a', { opcion: mala(q.s) }); q.hace('c', { pulso: true });
  q.t += 130; q.s = M.avanza(q.s, entorno(q.t));
  const v = vista(q.s, 'pantalla', null, entorno(q.t), extras);
  assert.ok(v.juego?.tipo === 'pulsador' && v.juego.turno === null && v.juego.fuera.includes('c'), 'su compañero ya no puede');
  q.hace('b', { pulso: true }); q.t += 130; q.s = M.avanza(q.s, entorno(q.t)); q.hace('b', { opcion: buena(q.s) }); q.hasta('revelar');
  assert.deepEqual([idEquipo(0), idEquipo(1)].map((e) => total(q.s.libro, e)), [0, 250]);
});

test('empate en cabeza: una pregunta de oro, solo para quienes empatan', () => {
  const p = juega(conGente(['a', 'b', 'c'], { velada: 'propia', propia: { todos: 1, cifras: 0, pulsador: 0, lluvia: 0, escalera: 0 }, velocidad: false }));
  p.hasta('abrir'); p.hace('a', { opcion: buena(p.s) }); p.hace('b', { opcion: buena(p.s) }); p.hace('c', { opcion: mala(p.s) });
  p.hasta('puntos'); p.hasta('leer');
  assert.deepEqual(M.rondaActual(p.s)?.oro, ['a', 'b']); assert.equal(vista(p.s, 'pantalla', null, entorno(p.t), extras).modo?.nombre, 'Pregunta de oro');
  p.hace('c', { pulso: true }, 900); assert.equal(p.s.fase, 'leer', 'quien no empata, mira');
  p.hace('b', { pulso: true }); p.t += 130; p.s = M.avanza(p.s, entorno(p.t)); p.hace('b', { opcion: buena(p.s) });
  p.hasta('podio');
  assert.equal(vista(p.s, 'pantalla', null, entorno(p.t), extras).jugadores.find((j) => j.id === 'b')?.puesto, 1);
  const nadie = juega(conGente(['a', 'b'], { velada: 'propia', propia: { todos: 1, cifras: 0, pulsador: 0, lluvia: 0, escalera: 0 } }));
  nadie.hasta('podio'); assert.equal(nadie.s.rondas.length, 1, 'a cero no hay desempate');
});

test('nada delata la solución antes de revelar, en ningún modo', () => {
  const conFoto = [...banco.map((q) => ({ ...q, imagen: 'data:image/png;base64,FOTOSECRETA', aclara: true }))];
  for (const velada of ORDEN) {
    const p = juega(conGente(['a', 'b'], { velada: 'propia', propia: { ...NINGUNO, [velada]: velada === 'bomba' ? 10 : 6 } }), conFoto); let miradas = 0; let votando = 0;
    for (let i = 0; i < 3000 && p.s.fase !== 'podio'; i++) {
      const q = M.preguntaActual(p.s);
      for (const [papel, quien] of [['pantalla', null], ['jugador', 'a']] as const) {
        const x = vista(p.s, papel, quien, entorno(p.t, conFoto), extras); const txt = JSON.stringify(x);
        assert.ok(!txt.includes('TESTIGO') && !txt.includes('FOTOSECRETA') && !txt.includes(q?.id ?? '?'), 'ni testigos, ni la imagen, ni el nombre interno de la pregunta');
        if (p.s.fase === 'revelar' || p.s.fase === 'puntos') continue;
        miradas++;
        assert.equal(x.solucion, null); assert.ok(!txt.includes('PORQUE') && !txt.includes('"correcta"'));
        if (velada === 'cifras') assert.ok(!txt.includes('76543'), 'ni la cifra');
        assert.ok(!Object.values(p.s.clips).some((a) => a.startsWith('PORQUE') || txt.includes(a)), 'ni la voz');
        /* La verdad sale mezclada con las trolas, pero solo al votar y sin decir cuál es ni de quién es cada una. */
        if (x.juego?.tipo === 'trola') { assert.equal(x.juego.quien, null); if (x.juego.fase === 'escribe') assert.ok(!txt.includes('SECRETO')); else votando++; }
        if (velada === 'apuesta' && p.s.fase === 'preparar') assert.ok(!txt.includes(q?.texto ?? '?'), 'se apuesta sin ver la pregunta');
      }
      if (p.s.fase === 'abrir' && velada === 'bomba') p.hace('b', { opcion: buena(p.s) });
      if (p.s.fase === 'abrir' && velada !== 'pulsador') p.hace('a', velada === 'cifras' ? { valor: 5 } : velada === 'trola' ? { trola: `mentira ${i}` } : { opcion: buena(p.s) });
      const f = M.falta(p.s, p.t); assert.notEqual(f, null); p.t += f ?? 0; p.s = M.avanza(p.s, entorno(p.t, conFoto));
    }
    assert.equal(p.s.fase, 'podio', velada); assert.ok(miradas > 10, `${velada}: ${miradas} miradas`); assert.equal(votando > 0, velada === 'trola');
  }
});

test('quien llega tarde empieza con la puntuación más baja, si la sala quiere', () => {
  for (const alcanza of [true, false]) {
    const p = juega(conGente(['a', 'b'], { velada: 'todos', alcanza, velocidad: false }));
    p.hasta('abrir'); p.hace('a', { opcion: buena(p.s) }); p.hace('b', { opcion: buena(p.s) }); p.hasta('puntos');
    p.s = M.entra(p.s, { id: 'z', testigo: 'TESTIGO-z', nombre: 'z', color: 0, figura: 0 }) ?? p.s;
    assert.equal(total(p.s.libro, 'z'), alcanza ? 1000 : 0);
  }
});

test('mando: más tiempo, lectura prestada, puntos a mano y temas apartados', () => {
  const p = juega(conGente(['a', 'b'], { velada: 'todos' }));
  p.s = M.presta(p.s, 'suspense', 1);
  p.hasta('leer'); assert.equal(p.s.lectura?.ritmo, 'lento');
  p.hasta('abrir'); const antes = M.falta(p.s, p.t) ?? 0; p.s = M.masTiempo(p.s, 10, entorno(p.t));
  assert.equal(M.falta(p.s, p.t), antes + 10_000);
  p.s = M.suma(p.s, 'a', 300); p.s = M.suma(p.s, 'nadie', 300); assert.equal(total(p.s.libro, 'a'), 300); assert.equal(p.s.libro.length, 1);
  p.hasta('leer'); assert.equal(p.s.lectura?.ritmo, 'normal', 'el préstamo se acaba');
  const q = juega(conGente(['a'], { velada: 'todos', temasFuera: ['T0', 'T1', 'T2', 'T3'] }));
  assert.ok(q.s.rondas[0]?.preguntas.every((x) => x.tema === 'T4'));
  const nada = M.empieza(conGente(['a'], { velada: 'todos', fuente: 'propias' }), entorno(1));
  assert.equal(nada.fase, 'sala'); assert.ok(nada.aviso?.includes('No hay preguntas'));
});

test('velada sorpresa y velada larga: se preparan con cualquier número de jugadores', () => {
  const mucho = [...Array.from({ length: 120 }, (_, i) => dePrueba(i)), ...Array.from({ length: 12 }, (_, i) => deNumero(200 + i, i))];
  for (const velada of ['sorpresa', 'maraton', 'larga', 'media', 'corta'] as const) for (const gente of [['a'], ['a', 'b', 'c']]) {
    const p = juega(conGente(gente, { velada }), mucho);
    const ids = p.s.rondas.flatMap((r) => r.preguntas.map((x) => x.id)); assert.equal(new Set(ids).size, ids.length, 'sin repetir');
    p.hasta('podio');
  }
});
