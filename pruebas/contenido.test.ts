import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import { PLANTILLA, escribeCsv, filas, leeCsv } from '../src/dominio/csv.ts';
import { FRASES, cambiamos } from '../src/dominio/lectura.ts';
import * as M from '../src/dominio/motor.ts';
import { interpreta } from '../src/dominio/ordenes.ts';
import type { Dicho } from '../src/dominio/ordenes.ts';
import type { Pregunta, VeladaId } from '../src/dominio/tipos.ts';
import { esLejana, leePreguntas, limpiaNombre, llano } from '../src/dominio/validar.ts';
import { creaMesa } from '../src/mesa/mesa.ts';
import { RITMOS, busca, fonotecaDe } from '../src/mesa/voces.ts';
import type { Indice, Indices } from '../src/mesa/voces.ts';
import { modos } from '../src/modos/indice.ts';
import { T } from '../src/web/textos.ts';
import { conGente, entorno } from './comun.ts';

const json = (r: string): unknown => JSON.parse(readFileSync(r, 'utf8')) as unknown;
const paquetes = ['base', 'cifras', 'banderas'].map((p) => leePreguntas(json(`paquetes/${p}.json`), p));
const banco: readonly Pregunta[] = paquetes.flatMap((p) => p.buenas);
const indice = json('voz/indice.json') as Indice;
const voces: Indices = { fijas: indice, ...(json('voz/enciclopedia.json') as Omit<Indices, 'fijas'>) };
const enciclopedia = leePreguntas(json('paquetes/enciclopedia.json'), 'enciclopedia');
const todas: readonly Pregunta[] = [...banco, ...enciclopedia.buenas];

test('los paquetes de serie son válidos, sin repetir y con de todo', () => {
  assert.deepEqual(paquetes.flatMap((p) => p.errores), []);
  assert.equal(new Set(banco.map((p) => (p.imagen ?? '') + p.texto)).size, banco.length);
  const opciones = banco.filter((p) => !p.numero);
  assert.ok(opciones.length >= 120 && banco.filter((p) => p.numero).length >= 24);
  for (const d of [1, 2, 3, 4, 5]) assert.ok(opciones.filter((p) => p.dificultad === d).length >= 15, `dificultad ${d}`);
  assert.ok(opciones.filter((p) => p.edadMinima <= 8).length >= 60, 'una noche entera para peques');
  for (const p of banco) assert.ok(!/\d/.test(p.texto + p.opciones.join('') + p.explicacion), `la voz lee mejor los números con letras: ${p.texto}`);
});

test('la enciclopedia: muchas, variadas, de todos los niveles y sin pistas', () => {
  const ps = enciclopedia.buenas; assert.deepEqual(enciclopedia.errores, []); assert.ok(ps.length > 4000, `${ps.length}`);
  const temas = new Map<string, number>(); ps.forEach((p) => temas.set(p.tema, (temas.get(p.tema) ?? 0) + 1));
  assert.ok(temas.size >= 18); for (const [t, n] of temas) assert.ok(n >= 25, `${t}: ${n}`);
  for (const d of [1, 2, 3, 4, 5]) assert.ok(ps.filter((p) => p.dificultad === d).length >= 90, `dificultad ${d}`);
  assert.ok(ps.filter((p) => p.epoca).length > 2500); for (const [a, b] of [[1950, 1959], [1960, 1969], [1970, 1979], [1980, 1989], [1990, 1999], [2000, 2009], [2010, 2019], [2020, 2100]] as const) assert.ok(ps.filter((p) => p.epoca && p.epoca[0] <= b && p.epoca[1] >= a && !p.numero).length >= 60, `años ${a}`);
  /* La respuesta no está escrita en la pregunta, salvo cuando se pregunta precisamente por una palabra. */
  const canta = ps.filter((p) => { const r = llano(p.opciones[0] ?? ''); return r.length > 4 && p.tema !== 'Lengua y refranes' && llano(p.texto).includes(r); }); assert.deepEqual(canta.map((p) => `${p.texto} → ${p.opciones[0]}`), []);
});

test('cada foto de internet es de Wikimedia, con su autoría y su licencia, y nadie la ve antes de tiempo', () => {
  const fotos = enciclopedia.buenas.filter((p) => p.imagen); assert.ok(fotos.length > 600, `${fotos.length}`);
  for (const p of fotos) {
    assert.ok(esLejana(p.imagen)); assert.match(p.imagen ?? '', /^https:\/\/(upload|thumb)\.wikimedia\.org\/wikipedia\/commons\/[^?#]+$/);
    const ancho = /\/(\d+)px-/.exec(p.imagen ?? '')?.[1]; if (ancho) assert.ok(['250', '330', '500', '960'].includes(ancho), 'solo los anchos que Wikimedia tiene preparados');
    assert.match(p.credito, /^.+ · (dominio público|CC0.*|CC BY(-SA)? .+|.*[Aa]ttribution.*|Copyrighted free use)$/, `${p.texto}: ${p.credito}`);
  }
});

test('todo lo que se lee está grabado, y cada clip cae dentro de su tomo', () => {
  const textos = [...Object.values(FRASES), ...Object.values(modos).flatMap((m) => [m.voz, cambiamos(m.nombre)]), ...banco.flatMap((p) => [p.texto, ...p.opciones, p.explicacion])];
  assert.deepEqual(textos.filter((t) => !indice[t]), []);
  for (const r of RITMOS) {
    const largo = statSync(`voz/${r}.bin`).size;
    assert.equal(Object.values(indice).reduce((s, e) => s + e[r][1], 0), largo);
    for (const [t, e] of Object.entries(indice)) assert.ok(e[r][0] + e[r][1] <= largo && e[r][2] > 150 && e[r][2] < 400 + t.length * 160, `${r}: ${t} (${e[r][2]} ms)`);
  }
  assert.deepEqual([...new Set(enciclopedia.buenas.flatMap((p) => [p.texto, ...p.opciones]))].filter((t) => !indice[t] && !voces.textos[t]), []);
  const largos = voces.tomos.map((t) => statSync(`voz/${t}.mp3`).size); assert.equal(Object.values(voces.textos).reduce((s, e) => s + e[2], 0), largos.reduce((a, b) => a + b, 0));
  for (const [t, [n, desde, bytes, ms]] of Object.entries(voces.textos)) assert.ok(desde + bytes <= (largos[n] ?? 0) && ms > 120 && ms < 700 + t.replace(/\d/g, 'cifra').length * 190, `${t} (${ms} ms)`);
  assert.equal(busca(voces, 'normal|no existe'), null); assert.equal(busca(voces, 'constructor|x'), null); assert.equal(fonotecaDe(voces)('constructor', 'normal'), null); assert.equal(fonotecaDe(voces)('toString', 'rapido'), null);
  const [una] = Object.keys(voces.textos); assert.ok(una); const [n, desde, bytes, ms] = voces.textos[una] ?? [0, 0, 0, 0]; assert.deepEqual(busca(voces, `rapido|${una}`), { tomo: voces.tomos[n], desde, hasta: desde + bytes });
  assert.deepEqual(fonotecaDe(voces)(una, 'normal'), { archivo: `normal|${una}`, ms }); assert.deepEqual(fonotecaDe(voces)(una, 'rapido'), { archivo: `rapido|${una}`, ms: Math.round(ms / 1.18), estira: 1.18 });
});

test('las veladas duran lo que prometen', () => {
  /* Cuatro personas que contestan, de media, a los 6 s; la escalera se sube entera. */
  const dura = (velada: VeladaId): number => {
    const ent = (t: number): ReturnType<typeof entorno> => ({ ...entorno(t, todas), fonoteca: fonotecaDe(voces) });
    let s = M.empieza(conGente(['a', 'b', 'c', 'd'], { velada }), ent(0)); let t = 0;
    for (let i = 0; i < 20_000 && s.fase !== 'podio'; i++) {
      const q = M.preguntaActual(s); const m = M.rondaActual(s)?.modo;
      if (s.fase === 'preparar') s = M.pantallaLista(s, M.numeroPregunta(s), ent(t));
      if (s.fase === 'abrir' && m === 'pulsador') { t += 2500; s = M.actua(s, 'a', { pulso: true }, t, ent(t)); t += 130; s = M.avanza(s, ent(t)); t += 1500; s = M.actua(s, 'a', { opcion: q?.correcta }, t, ent(t)); }
      else if (s.fase === 'preparar' && m === 'apuesta') for (const j of ['a', 'b', 'c', 'd']) { t += 1200; s = M.actua(s, j, { apuesta: 100 }, t, ent(t)); }
      else if (s.fase === 'abrir' && m === 'bomba') { t += 2500; for (const j of ['a', 'b', 'c', 'd']) s = M.actua(s, j, { opcion: q?.correcta }, t, ent(t)); }
      /* Se tarda en inventar: medio minuto la última persona. */
      else if (s.fase === 'abrir' && m === 'trola') { for (const j of ['a', 'b', 'c', 'd']) { t += 7500; s = M.actua(s, j, { trola: `inventada por ${j}` }, t, ent(t)); } for (const j of ['a', 'b', 'c', 'd']) { t += 2500; for (let v = 0; v < 5; v++) s = M.actua(s, j, { voto: v }, t, ent(t)); } }
      else if (s.fase === 'abrir') for (const [n, j] of ['a', 'b', 'c', 'd'].entries()) { t += m === 'lluvia' ? 700 : 2500; s = M.actua(s, j, m === 'cifras' ? { valor: n } : { opcion: q?.correcta }, t, ent(t)); }
      const f = M.falta(s, t); if (f === null) break;
      t += f; s = M.avanza(s, ent(t));
    }
    assert.equal(s.fase, 'podio');
    return t / 60_000;
  };
  const mal: string[] = [];
  for (const [v, texto] of Object.entries(T.velada)) {
    const minutos = Number(/(\d+) min/.exec(texto)?.[1]); if (!minutos) continue;
    const real = dura(v as VeladaId); console.log(`# ${v}: promete ${minutos} min, simulada ${real.toFixed(1)}`);
    if (Math.abs(real - minutos) / minutos >= 0.2) mal.push(`${v}: promete ${minutos} y dura ${real.toFixed(1)}`);
  }
  assert.deepEqual(mal, []);
});

const gente = [{ id: '#0', nombres: ['Verdes', 'los verdes', 'verde'], rotulo: 'Verdes' }, { id: 'j1', nombres: ['Ana'], rotulo: 'Ana' }, { id: 'j2', nombres: ['Ana María'], rotulo: 'Ana María' }];
const dice = (f: string): readonly [string | undefined, unknown] => { const d: Dicho | null = interpreta(f, gente); return [d?.tipo, d?.datos]; };
test('órdenes escritas: entiende las del encargo y no se inventa nada', () => {
  assert.deepEqual(dice('Más despacio'), ['ajustes', { estilo: 'lento' }]);
  assert.deepEqual(dice('repite la pregunta'), ['repetir', undefined]);
  assert.deepEqual(dice('léela con suspense las dos siguientes'), ['prestar', { estilo: 'suspense', preguntas: 2 }]);
  assert.deepEqual(dice('¡10 segundos más!'), ['tiempo', { segundos: 10 }]);
  assert.deepEqual(dice('quita diez segundos'), ['tiempo', { segundos: -10 }]);
  assert.deepEqual(dice('dale 200 puntos a los verdes'), ['sumar', { quien: '#0', puntos: 200 }]);
  assert.deepEqual(dice('quítale 1.000 a Ana María'), ['sumar', { quien: 'j2', puntos: -1000 }]);
  assert.deepEqual(dice('no leas las opciones'), ['ajustes', { estilo: 'solo-pregunta' }]);
  assert.deepEqual(dice('pausa'), ['pausa', undefined]); assert.deepEqual(dice('seguimos'), ['seguir', undefined]); assert.deepEqual(dice('siguiente'), ['siguiente', undefined]);
  for (const f of ['', 'hola', 'dale puntos a Ana', 'dale 99999 a Ana', 'dale 200 a Pepe', 'segundos']) assert.equal(interpreta(f, gente), null, f);
  assert.equal(interpreta('dale 200 a Ana', gente)?.confirma, true); assert.equal(interpreta('anula la pregunta', gente)?.confirma, true); assert.equal(interpreta('más rápido', gente)?.confirma, false);
});

test('CSV: comillas, separadores, errores por fila y viaje de ida y vuelta', () => {
  assert.deepEqual(filas('a;b\r\n"x;1";"di ""hola"""\r\n\r\n'), [['a', 'b'], ['x;1', 'di "hola"']]);
  assert.deepEqual(filas('a,b\n1,2'), [['a', 'b'], ['1', '2']]);
  const p = leeCsv(PLANTILLA, 'x'); assert.deepEqual(p.errores, []); assert.equal(p.buenas.length, 2); assert.equal(p.buenas[1]?.numero?.valor, 1968);
  const v = leeCsv(escribeCsv(p.buenas), 'x'); assert.deepEqual(v.buenas, p.buenas);
  const malo = leeCsv('pregunta;correcta;falsa1;falsa2;falsa3\nUna;a;b;c;d\nDos;a;b;;d\n', 'x'); assert.equal(malo.buenas.length, 1); assert.match(malo.errores[0] ?? '', /^Fila 3/);
  assert.equal(leeCsv('hola', 'x').errores.length, 1);
});

test('preguntas de fuera: imágenes, números y nombres', () => {
  const lee = (x: object): number => leePreguntas([{ texto: '¿?', opciones: ['a', 'b', 'c', 'd'], ...x }], 'x').buenas.length;
  assert.equal(lee({ imagen: 'data:image/png;base64,AA' }), 1); assert.equal(lee({ imagen: 'https://fotos.example/x.png' }), 1); assert.equal(lee({ imagen: 'http://fotos.example/x.png' }), 0); assert.equal(lee({ imagen: 'https://ana:clave@fotos.example/x.png' }), 0); assert.equal(lee({ imagen: 'https://192.168.1.1/x.png' }), 0); assert.equal(lee({ imagen: 'data:text/html,<b>' }), 0);
  assert.equal(lee({ opciones: undefined, numero: 0 }), 1); assert.equal(lee({ numero: 1.5 }), 0); assert.equal(lee({ numero: '7' }), 0); assert.equal(lee({ opciones: ['Sí', 'si', 'b', 'c'] }), 0);
  assert.equal(limpiaNombre('Ignazio'), 'Ignazio'); assert.equal(limpiaNombre('Computadora'), 'Computadora');
});

test('una partida guardada de otro día conserva los ajustes y lo preguntado, no a la gente', () => {
  const guardada = { ...conGente(['a'], { segundos: 33 }), codigo: 'QQQQ', vistas: ['p1'] };
  const abre = (hora: number): string => {
    let ultima = '';
    const mesa = creaMesa({ fonoteca: () => null, banco: () => banco, urls: () => [], almacen: { lee: () => ({ sala: guardada, hora }), guarda: (s) => { ultima = JSON.stringify([s.codigo === 'QQQQ', s.jugadores.length, s.ajustes.segundos, s.vistas]); } } });
    mesa.guardaYa(); mesa.cierra(); return ultima;
  };
  assert.equal(abre(Date.now() - 60_000), JSON.stringify([true, 1, 33, ['p1']]));
  assert.equal(abre(Date.now() - 5 * 3600_000), JSON.stringify([false, 0, 33, ['p1']]));
});
