/** Elegir de qué se pregunta, mezclar juegos, las fotos que no llegan y la música de cada uno. Uso: npm test */
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { escribeCsv, leeCsv } from '../src/dominio/csv.ts';
import { PEDIDO, creaPrompt, leeRespuesta } from '../src/dominio/ia.ts';
import * as M from '../src/dominio/motor.ts';
import { leeEnlace, youtubeDe } from '../src/dominio/musica.ts';
import type { ModoId, Pregunta, Sala } from '../src/dominio/tipos.ts';
import { leeEpoca, leePreguntas, mezclaAjustes } from '../src/dominio/validar.ts';
import { aptas, eligePreguntas, planDe, saltea } from '../src/dominio/veladas.ts';
import { creaMusica } from '../src/servidor/musica.ts';
import { EPOCAS, dentroDe, nombreEpoca, tocaEpoca, tocaTema } from '../src/web/filtros.ts';
import { banco, conGente, dePrueba, entorno, juega } from './comun.ts';

const LEJOS = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/960px-X.jpg';
/** Azar que se repite, uno distinto por semilla. */
const azarDe = (semilla: number) => { let a = semilla * 7919 + 1; return (n: number): number => { a = (Math.imul(a, 1103515245) + 12345) >>> 0; return (a >>> 8) % n; }; };
const ids = (s: Sala): readonly string[] => s.rondas.flatMap((r) => r.preguntas.map((p) => p.id));

test('cada filtro deja solo lo que se pide, y juntos también', () => {
  const b: readonly Pregunta[] = [
    dePrueba(1, { tema: 'Cine', epoca: [1994, 1994], dificultad: 2 }), dePrueba(2, { tema: 'Cine', epoca: [1977, 1977], dificultad: 5, imagen: LEJOS }), dePrueba(3, { tema: 'Libros', epoca: null, dificultad: 1 }),
    dePrueba(4, { tema: 'Música', epoca: [1971, 2009], dificultad: 4 }), dePrueba(5, { tema: 'Libros', epoca: [1605, 1605], dificultad: 1, edadMinima: 12 }),
  ];
  const da = (x: object, sin = false): readonly string[] => aptas(b, mezclaAjustes(M.AJUSTES, x), sin).map((p) => p.id);
  assert.deepEqual(da({}), ['p1', 'p2', 'p3', 'p4', 'p5']);
  assert.deepEqual(da({ temas: ['Cine', 'Música'] }), ['p1', 'p2', 'p4']); assert.deepEqual(da({ temas: ['Cine'], epoca: [1990, 1999] }), ['p1']);
  assert.deepEqual(da({ epoca: [1980, 1989] }), ['p4'], 'quien vivió entonces cuenta, aunque empezara antes'); assert.deepEqual(da({ epoca: [-5000, 1899] }), ['p5']);
  assert.deepEqual(da({ nivel: 'facil' }), ['p1', 'p3', 'p5']); assert.deepEqual(da({ nivel: 'dificil' }), ['p2', 'p4']);
  assert.deepEqual(da({ fotos: 'no' }), ['p1', 'p3', 'p4', 'p5']); assert.deepEqual(da({ fotos: 'solo' }), ['p2']);
  assert.deepEqual(da({ peques: true, temas: ['Libros'] }), ['p3']); assert.deepEqual(da({ temas: ['Cine'], nivel: 'facil' }, true), ['p1', 'p3', 'p5'], 'para contar por temas no se mira el tema');
  const a = mezclaAjustes(M.AJUSTES, { epoca: [1980, 1999] }); assert.deepEqual(a.epoca, [1980, 1999]); assert.equal(mezclaAjustes(a, { epoca: null }).epoca, null); assert.deepEqual(mezclaAjustes(a, { epoca: 'ayer' }).epoca, [1980, 1999]);
});

test('un tema con diez veces más preguntas no se come la partida, ni sale dos veces el mismo asunto', () => {
  const b: readonly Pregunta[] = [
    ...Array.from({ length: 300 }, (_, i) => dePrueba(i, { tema: 'Cine', texto: `¿Quién dirigió «Película ${i >> 1}»?`, sobre: `peli${i >> 1}`, dificultad: 1 + (i % 5) })),
    ...['Libros', 'Música', 'Arte', 'Historia'].flatMap((tema, k) => Array.from({ length: 30 }, (_, i) => dePrueba(1000 * (k + 1) + i, { tema, texto: `${tema} suelta ${i}`, dificultad: 1 + (i % 5) }))),
  ];
  for (let v = 0; v < 20; v++) {
    const [r] = eligePreguntas([{ modo: 'todos', n: 15 }], b, [], azarDe(v), () => true);
    const cuenta = (t: string): number => (r?.preguntas ?? []).filter((p) => p.tema === t).length;
    for (const t of ['Cine', 'Libros', 'Música', 'Arte', 'Historia']) assert.ok(cuenta(t) >= 2 && cuenta(t) <= 4, `vuelta ${v}: ${cuenta(t)} de ${t}`);
    const asuntos = (r?.preguntas ?? []).map((p) => p.sobre).filter((x) => x); assert.equal(new Set(asuntos).size, asuntos.length);
  }
  /* Primero, lo que nunca ha salido. */
  const vistas = b.filter((p) => p.tema !== 'Cine').map((p) => p.id);
  assert.ok(eligePreguntas([{ modo: 'todos', n: 10 }], b, vistas, azarDe(3), () => true)[0]?.preguntas.every((p) => p.tema === 'Cine'));
});

test('al mezclar no se pierde ni se repite ninguna pregunta, los juegos se alternan y la escalera cierra', () => {
  const trozo: Readonly<Record<ModoId, number>> = { todos: 2, cifras: 1, trola: 1, pulsador: 2, bomba: 10, apuesta: 2, lluvia: 4, vidas: 3, escalera: 3 };
  for (const velada of ['corta', 'media', 'larga', 'maraton', 'sorpresa'] as const) for (let v = 0; v < 30; v++) {
    const plan = planDe(mezclaAjustes(M.AJUSTES, { velada, mezcla: true }), 5, azarDe(v));
    const juntas = new Set(plan.map((r) => r.modo)); assert.equal(juntas.size, plan.length, 'un montón por juego');
    let i = 0;
    const antes = plan.map((r) => ({ modo: r.modo, preguntas: Array.from({ length: r.n }, () => dePrueba(i++)) }));
    const r = saltea(antes, (m) => trozo[m], azarDe(v + 100));
    const salen = r.flatMap((x) => x.preguntas.map((p) => p.id)); assert.equal(salen.length, i); assert.equal(new Set(salen).size, i);
    r.forEach((x) => assert.equal(x.trozoDe, plan.find((y) => y.modo === x.modo)?.n));
    if (juntas.has('escalera')) assert.equal(r[r.length - 1]?.modo, 'escalera');
    if (juntas.has('todos')) assert.equal(r[0]?.modo, 'todos');
    const seguidos = r.filter((x, k) => k > 0 && k < r.length - 1 && r[k - 1]?.modo === x.modo).length; assert.ok(seguidos <= (plan.length === 2 ? 1 : 0), `${velada} ${v}: ${r.map((x) => x.modo).join(' ')}`);
  }
});

test('una partida mezclada se juega entera: explica cada juego una vez y luego solo avisa del cambio', () => {
  const p = juega(conGente(['ana', 'luis', 'eva'], { velada: 'media', mezcla: true }));
  const total = M.totalPreguntas(p.s); assert.equal(new Set(ids(p.s)).size, total);
  const explicados = new Map<ModoId, number>(); let cambios = 0; let jugadas = 0; let ultima = '';
  for (let i = 0; i < 6000 && p.s.fase !== 'podio'; i++) {
    const r = M.rondaActual(p.s); const clave = `${p.s.ronda}/${p.s.indice}/${p.s.fase}`;
    if (clave !== ultima && r) {
      ultima = clave;
      if (p.s.fase === 'presentacion') { if (M.otraVez(p.s)) { cambios++; assert.equal(p.s.lectura?.piezas.length, 1); } else explicados.set(r.modo, (explicados.get(r.modo) ?? 0) + 1); }
      if (p.s.fase === 'revelar') jugadas++;
      if (p.s.fase === 'abrir') for (const [k, j] of ['ana', 'luis', 'eva'].entries()) p.hace(j, r.modo === 'cifras' ? { numero: 1000 + k } : { opcion: (i + k) % 4 });
    }
    const queda = M.falta(p.s, p.t); assert.notEqual(queda, null, `se para en ${p.s.fase}`);
    p.t += queda ?? 0; p.s = M.avanza(p.s, entorno(p.t));
  }
  assert.equal(p.s.fase, 'podio'); assert.ok([...explicados.values()].every((n) => n === 1), JSON.stringify([...explicados])); assert.equal(explicados.size, 5); assert.ok(cambios >= 5, `${cambios} cambios`);
  assert.ok(jugadas > 20, `${jugadas} jugadas de ${total}`);
});

/** Banco con fotos de internet y suficientes preguntas sin ella. */
const conFotos: readonly Pregunta[] = [...Array.from({ length: 30 }, (_, i) => dePrueba(500 + i, { imagen: LEJOS, credito: 'Alguien · CC BY 4.0', texto: `Foto ${i}` })), ...banco];
test('si una foto no llega, sale otra pregunta y nadie lo nota; a la segunda, ya no se piden más', () => {
  /* Primero, solo con fotos, para que haya. */
  let s = M.empieza(conGente(['ana', 'luis'], { velada: 'todos', fotos: 'solo' }), entorno(1000, conFotos));
  s = { ...s, ajustes: { ...s.ajustes, fotos: 'si' } };
  let t = 1000;
  const hasta = (f: Sala['fase']): void => { for (let i = 0; i < 400 && s.fase !== f; i++) { t += M.falta(s, t) ?? 0; s = M.avanza(s, entorno(t, conFotos)); } assert.equal(s.fase, f); };
  assert.ok(s.rondas[0]?.preguntas.every((p) => p.lejos)); hasta('preparar');
  const antes = M.preguntaActual(s); const e = entorno(t, conFotos);
  assert.equal(M.sinFoto(s, 99, e), s, 'un aviso de otra pregunta no cuenta'); assert.equal(M.sinFoto({ ...s, fotoVista: true }, 0, e).fotosMal, 0, 'ni si ya se ha visto');
  s = M.sinFoto(s, 0, e); assert.equal(s.fotosMal, 1); assert.notEqual(M.preguntaActual(s)?.id, antes?.id); assert.equal(s.fase, 'preparar'); assert.ok(!s.vistas.includes(antes?.id ?? '')); assert.ok(s.vistas.includes(M.preguntaActual(s)?.id ?? 'x'));
  assert.equal(M.preguntaActual(s)?.lejos, false, 'la de repuesto no depende de internet'); assert.equal(new Set(ids(s)).size, 10);
  hasta('revelar'); t += M.falta(s, t) ?? 0; s = M.avanza(s, entorno(t, conFotos)); hasta('preparar');
  /* La tele no dice nada: al acabarse el tiempo también cambia. */
  assert.equal(M.preguntaActual(s)?.lejos, true); t += M.falta(s, t) ?? 0; s = M.avanza(s, entorno(t, conFotos));
  assert.equal(s.fotosMal, 2); assert.equal(s.fase, 'preparar'); assert.ok(s.rondas[0]?.preguntas.every((p) => !p.lejos), 'sin red no se pide ninguna más'); assert.equal(new Set(ids(s)).size, 10);
  hasta('revelar');
});

test('en los juegos de respuestas rápidas no se esperan fotos de internet', () => {
  for (const velada of ['lluvia', 'bomba', 'escalera'] as const) {
    const s = M.empieza(conGente(['ana', 'luis', 'eva'], { velada }), entorno(1000, conFotos));
    const lejanas = s.rondas.flatMap((r) => r.preguntas).filter((p) => p.lejos).length;
    if (velada !== 'escalera') assert.equal(lejanas, 0, velada);
  }
});

test('los años: uno, un tramo o antes de Cristo; y los botones de la sala', () => {
  assert.deepEqual(leeEpoca(1994), [1994, 1994]); assert.deepEqual(leeEpoca('1971-2009'), [1971, 2009]); assert.deepEqual(leeEpoca('1994'), [1994, 1994]); assert.equal(leeEpoca('hace mucho'), null); assert.equal(leeEpoca(''), null);
  const [a70, a80, a90] = [4, 5, 6].map((i) => EPOCAS[i]?.tramo ?? [0, 0] as const) as [readonly [number, number], readonly [number, number], readonly [number, number]];
  const uno = tocaEpoca(null, a70); assert.deepEqual(uno, [1970, 1979]); const tres = tocaEpoca(uno, a90); assert.deepEqual(tres, [1970, 1999]); assert.equal(nombreEpoca(tres ?? [0, 0]), '1970-1999'); assert.ok(dentroDe(a80, tres));
  assert.deepEqual(tocaEpoca(tres, a90), [1970, 1989]); assert.deepEqual(tocaEpoca(tres, a80), [1980, 1989]); assert.equal(tocaEpoca(uno, a70), null);
  assert.deepEqual(tocaTema([], 'Cine'), ['Cine']); assert.deepEqual(tocaTema(['Cine', 'Arte'], 'Cine'), ['Arte']);
});

test('el año, la foto y su autoría van y vuelven en la hoja de cálculo', () => {
  const { buenas, errores } = leePreguntas([{ texto: '¿Qué torre es esta?', opciones: ['Pisa', 'Eiffel', 'Giralda', 'Belém'], anio: '1173-1372', imagen: LEJOS, credito: 'Ana; «la fotógrafa» · CC BY 4.0', tema: 'Viajes', dificultad: 1 }], 'x');
  assert.deepEqual(errores, []); const otra = leeCsv(escribeCsv(buenas), 'x').buenas[0];
  assert.deepEqual(otra?.epoca, [1173, 1372]); assert.equal(otra?.imagen, LEJOS); assert.equal(otra?.credito, 'Ana; «la fotógrafa» · CC BY 4.0');
  assert.deepEqual(leeCsv('pregunta;correcta;falsa1;falsa2;falsa3;Año\n¿A?;b;c;d;e;1994', 'x').buenas[0]?.epoca, [1994, 1994]);
});

test('la IA dice de qué artículo es la foto, y nunca se cuela una pregunta sin ella', () => {
  const p = creaPrompt({ ...PEDIDO, fotos: true }); assert.match(p, /"foto": solo en/); assert.match(p, /"foto":"Torre inclinada de Pisa"/); assert.doesNotMatch(creaPrompt(PEDIDO), /"foto"/); assert.match(creaPrompt(PEDIDO), /"anio"/);
  const r = leeRespuesta('[{"texto":"¿Qué monumento es este?","opciones":["Pisa","Eiffel","Giralda","Belém"],"foto":"Torre inclinada de Pisa","tema":"Viajes","dificultad":1},{"texto":"¿Quién canta «Thriller»?","opciones":["Michael Jackson","Prince","Madonna","Sting"],"año":1982,"tema":"Música","dificultad":1}]', { nombre: 'x', propia: true });
  assert.equal(r.buenas.length, 1); assert.deepEqual(r.buenas[0]?.epoca, [1982, 1982]); assert.equal(r.porBuscar[0]?.articulo, 'Torre inclinada de Pisa'); assert.equal(r.porBuscar[0]?.pregunta.imagen, null);
});

test('de la música se admite YouTube y archivos de sonido; Spotify se explica y lo demás se rechaza', () => {
  const V = 'dQw4w9WgXcQ';
  for (const x of [`https://www.youtube.com/watch?v=${V}`, `youtu.be/${V}?si=abc`, `https://m.youtube.com/watch?app=desktop&v=${V}&t=3s`, `https://music.youtube.com/watch?v=${V}`, `https://www.youtube.com/shorts/${V}`]) assert.deepEqual(leeEnlace(x), { enlace: `https://www.youtube.com/watch?v=${V}` }, x);
  assert.deepEqual(youtubeDe('https://www.youtube.com/playlist?list=PL1234567890ab'), { video: '', lista: 'PL1234567890ab' });
  assert.deepEqual(leeEnlace('https://ejemplo.org/a/cancion.mp3?x=1'), { enlace: 'https://ejemplo.org/a/cancion.mp3?x=1' });
  for (const x of ['https://open.spotify.com/playlist/37i9', 'https://spotify.link/abc']) assert.deepEqual(leeEnlace(x), { fallo: 'spotify' });
  for (const x of ['', 'hola', 'javascript:alert(1)', 'https://malo.com/youtube.com/watch?v=dQw4w9WgXcQ', 'http://ejemplo.org/a.mp3', 'https://ejemplo.org/a.mp3"onerror=', 'https://youtube.com.malo.com/watch?v=dQw4w9WgXcQ', 'x'.repeat(600), null, 7]) assert.deepEqual(leeEnlace(x), { fallo: 'nada' }, String(x));
});

test('las canciones se guardan con un nombre seguro y no se sale de su carpeta', () => {
  const datos = mkdtempSync(join(tmpdir(), 'pulsa-m-')); writeFileSync(join(datos, 'secreto.mp3'), 'ID3 no'); const m = creaMusica(datos); const mp3 = Buffer.from([0xff, 0xfb, 0x90, 0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(m.lista(), []); assert.deepEqual(m.guarda('Mi canción (1).MP3', mp3), { id: 'Mi canción (1).mp3' }); assert.deepEqual(m.guarda('../../fuera.mp3', mp3), { id: 'fuera.mp3' }); assert.deepEqual(m.guarda('con.mp3', mp3), { id: '_con.mp3' });
  assert.ok('fallo' in m.guarda('virus.exe', mp3)); assert.ok('fallo' in m.guarda('pagina.mp3', Buffer.from('<html><script>alert(1)</script>')));
  assert.deepEqual(readdirSync(join(datos, 'musica')).sort(), ['Mi canción (1).mp3', '_con.mp3', 'fuera.mp3']); assert.deepEqual(m.lista().map((c) => c.nombre).sort(), ['Mi canción (1)', '_con', 'fuera']);
  assert.equal(m.quita('../secreto.mp3'), false); assert.equal(m.quita('..\\secreto.mp3'), false); assert.equal(m.quita('fuera.mp3'), true); assert.deepEqual(readdirSync(datos).sort(), ['musica', 'secreto.mp3']);
});
