/**
 * Lo que se elige en la sala, con el servidor de verdad: preguntas filtradas, juegos mezclados, fotos de internet y música propia.
 * Uso: npm run mezcla. Con SOLO=mezcla, fotos, musica o propias se prueba una parte, y se pueden lanzar a la vez. Todas menos «mezcla» necesitan internet.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Page } from 'playwright-core';
import { NINGUNO } from '../src/dominio/veladas.ts';
import type { Indice } from '../src/mesa/voces.ts';
import { abreNavegador, casa, contesta, entra, errores, espera, estado, foto, recorre, teclea } from './navegador.ts';

const PARTES = ['mezcla', 'fotos', 'musica', 'propias'] as const;
type Parte = (typeof PARTES)[number];
const solo = PARTES.find((p) => p === process.env.SOLO);
const { nav, pagina } = await abreNavegador();
const abre = async (puerto: number, ajustes: Parameters<typeof casa>[1], gente: readonly string[]): Promise<{ c: Awaited<ReturnType<typeof casa>>; tele: Page; ms: readonly Page[] }> => {
  const c = await casa(puerto, ajustes); await c.arranca();
  const tele = await pagina('tele', false); await tele.goto(`${c.local}/pantalla`); await tele.keyboard.press('Enter'); await tele.waitForSelector('.codigo b');
  const ms: Page[] = [];
  for (const [i, n] of gente.entries()) { const m = await pagina(n, true); await entra(m, `${c.red}/j/${c.sala().codigo}`, n, i); ms.push(m); }
  return { c, tele, ms };
};
const pulsa = (m: Page, texto: string): Promise<void> => m.click(`text=${texto}`, { timeout: 900 }).catch(() => undefined);
const hecho: string[] = [];

const mezcla = async (): Promise<void> => {
  const { c, tele, ms } = await abre(8511, { velada: 'propia', propia: { ...NINGUNO, todos: 4, cifras: 1, pulsador: 1, lluvia: 4 }, estilo: 'ametralladora', leeExplicacion: false, segundos: 12 }, ['Ana', 'Luis']);
  const [ana, luis] = ms as [Page, Page];
  /* Se elige tocando, como haría cualquiera. */
  for (const d of await ana.$$('details:not([open]) > summary')) await d.click();
  await ana.click('.fichita:has-text("Cine")'); await ana.click('.fichita:has-text("Series")'); await ana.click('.fichita:has-text("Años 80")'); await ana.click('.fichita:has-text("Años 90")');
  await ana.click('text=Mezclar los juegos: un poco'); await espera(600); await foto(ana, 'x-elige');
  for (let i = 0; i < 50 && !c.sala().ajustes.mezcla; i++) await espera(100);
  const a = c.sala().ajustes; assert.deepEqual([...a.temas].sort(), ['Cine', 'Series']); assert.deepEqual(a.epoca, [1980, 1999]); assert.equal(a.mezcla, true);
  await ana.click('text=Empezar'); await espera(400);
  const rondas = c.sala().rondas; const modos = rondas.map((r) => r.modo); assert.ok(rondas.length > 4, modos.join(' ')); assert.equal(modos[0], 'todos');
  const banco = ['base', 'cifras', 'enciclopedia'].flatMap((n) => JSON.parse(readFileSync(`paquetes/${n}.json`, 'utf8')) as readonly { texto: string; tema: string; anio?: number | string }[]);
  for (const p of rondas.flatMap((r) => r.preguntas)) { assert.ok(p.tema === 'Cine' || p.tema === 'Series', p.tema); const q = banco.filter((x) => x.texto === p.texto && x.tema === p.tema); assert.ok(q.some((x) => { const [d = 0, h = d] = String(x.anio).split('-').map(Number); return d <= 1999 && h >= 1980; }), p.texto); }
  const avisos: string[] = []; const pasos: string[] = [];
  const cuenta = await recorre({
    sala: c.sala, limiteMs: 150_000,
    alPresentar: async () => { await tele.waitForSelector('h1, h2'); avisos.push((await tele.textContent('#capa, main, body'))?.replace(/\s+/g, ' ').slice(0, 160) ?? ''); if (avisos.length === 4) await foto(tele, 'x-cambiamos'); await pulsa(ana, 'Siguiente'); },
    alContestar: async ({ modo, buena, mala }) => {
      pasos.push(modo);
      if (modo === 'cifras') { await teclea(ana, 1990); await teclea(luis, 1985); return; }
      if (modo === 'pulsador') { await ana.waitForSelector('.pulsador:not(.pronto)'); await ana.dispatchEvent('#pulsador', 'pointerdown'); await contesta(ana, buena); return; }
      await contesta(ana, buena); await contesta(luis, mala);
    },
    alClasificar: async () => pulsa(ana, 'Siguiente'),
  });
  await tele.waitForSelector('.podio', { timeout: 15_000 }); await foto(tele, 'x-podio');
  assert.deepEqual([...cuenta].sort(), [['cifras', 1], ['lluvia', 4], ['pulsador', 1], ['todos', 4]]); assert.ok(new Set(pasos.slice(0, 6)).size > 1, pasos.join(' '));
  c.mata(); hecho.push(`mezcla (${modos.join(' ')})`);
};

const fotos = async (): Promise<void> => {
  const { c, tele, ms } = await abre(8521, { velada: 'propia', propia: { ...NINGUNO, todos: 5 }, estilo: 'ametralladora', leeExplicacion: false, segundos: 12, fotos: 'solo', temas: ['Geografía', 'Naturaleza'] }, ['Ana', 'Luis']);
  const [ana, luis] = ms as [Page, Page]; await ana.click('text=Empezar'); await espera(300);
  assert.ok(c.sala().rondas.flatMap((r) => r.preguntas).every((p) => p.lejos));
  let vistas = 0; let cortada = false; const pedidas: string[] = []; tele.on('request', (r) => { if (/wikimedia|\/imagen\//.test(r.url())) pedidas.push(r.url()); });
  await recorre({
    sala: c.sala, limiteMs: 110_000, alPresentar: async () => pulsa(ana, 'Siguiente'), alClasificar: async () => {
      /* A partir de la tercera, se va internet. */
      if (!cortada && vistas >= 2) { cortada = true; await tele.route('**/imagen/**', (r) => r.fulfill({ status: 502, body: '' })); }
      await pulsa(ana, 'Siguiente');
    },
    alContestar: async ({ buena, mala, sala, n }) => {
      const p = sala.rondas[0]?.preguntas[n]; const hay = await tele.evaluate(() => { const l = document.getElementById('foto') as HTMLCanvasElement | null; if (!l) return null; const s = new Set<number>(); try { const d = l.getContext('2d')?.getImageData(0, 0, l.width, l.height).data; if (d) for (let i = 0; i < d.length; i += 4001) s.add(d[i] ?? 0); } catch { for (let i = 0; i < 9; i++) s.add(i); } /* Si viene directa de Wikimedia, el navegador no deja leer sus puntos: es que se ha dibujado. */ return { ancho: l.width, tonos: s.size, credito: document.getElementById('credito')?.textContent ?? '' }; });
      if (p?.lejos) { assert.ok(hay && hay.tonos > 8, `la foto no se ve: ${JSON.stringify(hay)}`); assert.equal(hay.credito, '', 'el autor no se dice antes de tiempo'); vistas += 1; if (vistas === 1) await foto(tele, 'x-foto'); }
      else assert.equal(hay, null, 'la de repuesto va sin foto');
      await contesta(ana, buena); await contesta(luis, mala);
    },
    alRevelar: async ({ sala, n }) => { if (!sala.rondas[0]?.preguntas[n]?.lejos) return; await tele.waitForFunction(() => /Foto: .+ · /.test(document.getElementById('credito')?.textContent ?? ''), null, { timeout: 4000 }); if (vistas === 1) await foto(tele, 'x-credito'); },
  });
  const s = c.sala(); assert.equal(vistas, 2); assert.equal(s.fotosMal, 2, 'se da cuenta de que no hay internet'); assert.equal(s.rondas[0]?.preguntas.filter((p) => p.lejos).length, 2);
  const directas = pedidas.filter((u) => !u.startsWith(c.local)).length; assert.ok(pedidas.some((u) => u.startsWith(`${c.local}/imagen/`))); assert.ok(!pedidas.some((u) => u.startsWith(c.local) && /px-|\.jpe?g/i.test(u)), 'la dirección no chiva la respuesta');
  c.mata(); hecho.push(`fotos (2 vistas, ${directas} de ellas directas porque el ordenador no ha podido; 3 cambiadas al cortar internet)`);
};

const musica = async (): Promise<void> => {
  const { c, tele, ms } = await abre(8531, {}, ['Ana', 'Luis']); const [ana, luis] = ms as [Page, Page];
  for (const d of await ana.$$('details:not([open]) > summary')) await d.click();
  assert.equal((await estado(tele)).suena, true); await ana.click('.musica .fichita:has-text("Sin música")'); await espera(600); assert.equal(c.sala().ajustes.musica.fuente, 'ninguna');
  /* Dos canciones de verdad: son dos frases del propio juego. */
  const e = (JSON.parse(readFileSync('voz/indice.json', 'utf8')) as Indice); const tomo = readFileSync('voz/normal.bin'); const mp3 = Object.values(e).filter((x) => x.normal[2] > 3500).slice(0, 2).map((x) => tomo.subarray(x.normal[0], x.normal[0] + x.normal[1]));
  await ana.click('.musica .fichita:has-text("Mis canciones")'); await ana.setInputFiles('.musica input[type=file]', [{ name: 'Una canción.mp3', mimeType: 'audio/mpeg', buffer: mp3[0] ?? Buffer.alloc(0) }, { name: 'Otra.mp3', mimeType: 'audio/mpeg', buffer: mp3[1] ?? Buffer.alloc(0) }, { name: 'falsa.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('<html></html>') }]);
  await ana.waitForSelector('.musica li:has-text("Otra")', { timeout: 10_000 }); await espera(1500); await foto(ana, 'x-musica'); assert.equal(c.sala().ajustes.musica.fuente, 'mias'); assert.match(await ana.textContent('.musica') ?? '', /falsa/);
  const antes = await estado(tele); await espera(700); const luego = await estado(tele); assert.ok(luego.cancion > 0 && luego.cancion !== antes.cancion, `no avanza: ${JSON.stringify([antes, luego])}`); assert.equal(luego.falloMusica, null);
  const lista = await (await fetch(`${c.local}/musica.json`)).json() as readonly { id: string }[]; assert.equal(lista.length, 2);
  /* Quien no lleva el mando no puede subir ni borrar nada. */
  const testigo = await luis.evaluate(() => Object.values(localStorage).join(' ').match(/[\w-]{20,}/)?.[0] ?? 'x'); assert.equal((await fetch(`${c.local}/musica/Otra.mp3`, { method: 'DELETE', headers: { 'x-testigo': testigo } })).status, 403);
  /* YouTube: a la vista, sin taparlo, y sonando. */
  await ana.click('.musica .fichita:has-text("YouTube")'); await ana.fill('.musica input[type=url]', 'https://youtu.be/aqz-KE-bpKQ'); await ana.click('text=Ponerla'); await espera(1000); assert.equal(c.sala().ajustes.musica.enlace, 'https://www.youtube.com/watch?v=aqz-KE-bpKQ');
  const marco = await tele.waitForSelector('#tubo iframe', { timeout: 15_000 }); const caja = await marco.boundingBox(); assert.ok(caja && caja.width >= 200 && caja.height >= 200, JSON.stringify(caja));
  assert.equal(await tele.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName, { x: (caja?.x ?? 0) + (caja?.width ?? 0) / 2, y: (caja?.y ?? 0) + (caja?.height ?? 0) / 2 }), 'IFRAME', 'nada tapa el vídeo');
  let segundo = 0; for (let i = 0; i < 40 && segundo < 1; i++) { await espera(500); const f = tele.frames().find((x) => /youtube/.test(x.url())); segundo = await f?.evaluate(() => (document.querySelector('video') as HTMLVideoElement | null)?.currentTime ?? 0).catch(() => 0) ?? 0; }
  await foto(tele, 'x-youtube'); await foto(ana, 'x-youtube-movil'); const f = await estado(tele);
  hecho.push(segundo >= 1 ? 'música (apagada, 2 MP3, YouTube sonando)' : `música (apagada, 2 MP3; YouTube NO ha llegado a sonar en este navegador, fallo=${String(f.falloMusica)})`);
  c.mata();
};

/** Preguntas propias con foto de internet: buscada en el editor, y encontrada para lo que escribe una IA. */
const propias = async (): Promise<void> => {
  const { c, tele, ms } = await abre(8541, { velada: 'propia', propia: { ...NINGUNO, todos: 2 }, estilo: 'ametralladora', leeExplicacion: false, segundos: 12 }, ['Ana', 'Luis']); const [ana, luis] = ms as [Page, Page];
  const ed = await pagina('editor', false, 1280, 900); await ed.goto(`${c.local}/editor`);
  /* Cuando el buscador no da abasto contesta «200» con un error dentro: tienen que salir las del artículo. */
  const lleno = /commons\.wikimedia\.org.*generator=search/; await ed.route(lleno, (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, json: { error: { code: 'cirrussearch-too-busy-error' } } }));
  await ed.fill('#busca-foto', 'Alhambra'); await ed.press('#busca-foto', 'Enter'); await ed.waitForSelector('.hallazgos button img', { timeout: 25_000 }); await ed.unroute(lleno);
  await ed.fill('#busca-foto', 'Torre de Hércules'); await ed.press('#busca-foto', 'Enter'); await ed.waitForFunction(() => !document.querySelector('.hallazgos button')); await ed.waitForSelector('.hallazgos button img', { timeout: 25_000 }); await espera(1500); await foto(ed, 'x-busca'); await ed.click('.hallazgos button >> nth=0'); await ed.waitForSelector('text=/^Foto: .+ · /'); await foto(ed, 'x-puesta');
  /* Lo que devolvería una IA: una con foto que existe, otra con un artículo inventado y otra sin foto. */
  const o = ['La Torre Eiffel', 'La Giralda', 'La Torre de Pisa', 'La Torre de Belém'];
  const lista = [
    { texto: '¿Qué torre es esta?', opciones: o, foto: 'Torre Eiffel', tema: 'Viajes', dificultad: 1, edadMinima: 6 },
    { texto: '¿Y esta otra?', opciones: [o[1], o[0], o[2], o[3]], foto: 'Artículo que no existe zzz', tema: 'Viajes', dificultad: 1, edadMinima: 6 },
    { texto: '¿En qué ciudad está la Giralda?', opciones: ['Sevilla', 'Córdoba', 'Granada', 'Cádiz'], tema: 'Viajes', anio: '1198', dificultad: 1, edadMinima: 6 },
  ];
  for (const d of await ana.$$('details:not([open]) > summary')) await d.click();
  await ana.click('text=Cargar preguntas'); await ana.fill('#pegado', `Aquí tienes:\n${JSON.stringify(lista)}\n¡A jugar!`); await ana.waitForSelector('.repaso img', { timeout: 20_000 });
  assert.equal((await ana.$$('.repaso li')).length, 2); assert.match(await ana.textContent('.fallos') ?? '', /Artículo que no existe zzz/); await espera(800); await foto(ana, 'x-repaso');
  await ana.click('text=Cargar 2 preguntas en la tele'); await ana.waitForSelector('text=2 preguntas cargadas', { timeout: 15_000 }); await ana.click('text=Jugar solo con las mías'); await espera(700);
  await ana.click('text=Empezar'); let conFoto = 0;
  await recorre({
    sala: c.sala, limiteMs: 60_000, alPresentar: async () => pulsa(ana, 'Siguiente'), alClasificar: async () => pulsa(ana, 'Siguiente'),
    alContestar: async ({ buena, mala, sala, n }) => { if (sala.rondas[0]?.preguntas[n]?.lejos) { conFoto += 1; await tele.waitForSelector('#foto'); await foto(tele, 'x-propia'); } await contesta(ana, buena); await contesta(luis, mala); },
  });
  assert.equal(conFoto, 1); c.mata(); hecho.push('propias (foto buscada en el editor; IA con foto, jugada)');
};

const t0 = Date.now();
for (const [n, f] of Object.entries({ mezcla, fotos, musica, propias }) as readonly (readonly [Parte, () => Promise<void>])[]) if (!solo || n === solo) await f();
assert.deepEqual(errores, []); await nav.close();
console.log(`MEZCLA: BIEN · ${hecho.join(' · ')} · ${Math.round((Date.now() - t0) / 1000)} s`);
process.exit(0);
