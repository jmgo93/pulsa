/** Sala, equipos, editor de preguntas, imagen propia y presentador con órdenes escritas. Uso: npm run sala */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from 'playwright-core';
import { idEquipo, total } from '../src/dominio/puntos.ts';
import { CAP, abreNavegador, casa, contesta, entra, errores, espera, foto, recorre } from './navegador.ts';

const c = await casa(8143, { velada: 'todos', estilo: 'ametralladora', leeExplicacion: false, segundos: 45 });
await c.arranca();
const { nav, pagina } = await abreNavegador();

/* El editor enseña las soluciones: solo en el propio ordenador y sin que otra web pueda escribir. */
for (const r of ['/editor', '/editor.html', '/mis-preguntas']) assert.equal((await fetch(`${c.red}${r}`)).status, 403, r);
assert.equal((await fetch(`${c.local}/mis-preguntas`, { method: 'PUT', body: '[]', headers: { origin: 'http://malo.example' } })).status, 403);
assert.equal((await fetch(`${c.local}/mis-preguntas`, { method: 'PUT', body: '[]' })).status, 403);

const tele = await pagina('tele', false); await tele.goto(`${c.local}/pantalla`); await tele.keyboard.press('Enter'); await tele.waitForSelector('.codigo b');
const editor = await pagina('editor', false, 1280, 900); editor.on('dialog', (d) => void d.accept());
await editor.goto(`${c.local}/editor`); await editor.waitForSelector('#texto');
await editor.click('text=Guardar'); await editor.waitForSelector('.aviso.mal');
const dibujo = join(CAP, 'dibujo.svg');
writeFileSync(dibujo, "<svg xmlns='http://www.w3.org/2000/svg' width='800' height='600'><rect width='800' height='600' fill='#8ecae6'/><rect y='420' width='800' height='180' fill='#588157'/><circle cx='640' cy='120' r='70' fill='#ffb703'/><path d='M200 420V250l140-110 140 110v170z' fill='#e76f51'/><rect x='300' y='320' width='80' height='100' fill='#6d4c41'/></svg>");
await editor.fill('#texto', '¿De quién es esta casa?'); for (const [i, t] of ['De la abuela', 'Del vecino', 'De la tía Rosa', 'Del alcalde'].entries()) await editor.fill(`#r${i}`, t);
await editor.fill('#tema', 'Familia'); await editor.fill('#explicacion', 'La construyó el abuelo en 1961.'); await editor.setInputFiles('#imagen', dibujo); await editor.waitForSelector('.escena img'); await editor.check('#aclara');
await foto(editor, 'e1-editor'); await editor.click('button[type=submit]'); await editor.waitForSelector('text=Guardadas: 1');
await editor.click('text=Un número (Aproxímate)'); await editor.fill('#texto', '¿En qué año se casaron?'); await editor.fill('#numero', '1968'); await editor.fill('#unidad', 'año'); await editor.click('button[type=submit]'); await editor.waitForSelector('text=Guardadas: 2');
await editor.setInputFiles('#subida', { name: 'lista.csv', mimeType: 'text/csv', buffer: Buffer.from('pregunta;correcta;falsa1;falsa2;falsa3;tema\r\n¿Cómo se llama la gata?;Nube;Luna;Sol;Lola;Familia\r\nMala;solo una;;;;\r\n') });
await editor.waitForSelector('text=Guardadas: 3'); assert.match((await editor.textContent('.aviso')) ?? '', /Fila 3/); await foto(editor, 'e2-editor-lista');
assert.equal((JSON.parse(readFileSync(join(c.datos, 'mis-preguntas.json'), 'utf8')) as unknown[]).length, 3);

const codigo = (await tele.textContent('.codigo b')) ?? ''; const nombres = ['Ana', 'Luis', 'Marta', 'Hugo'];
const ms = await Promise.all(nombres.map((n) => pagina(n, true))); const [ana, luis, marta, hugo] = ms as [Page, Page, Page, Page];
for (const [i, m] of ms.entries()) { m.on('dialog', (d) => void d.accept()); await entra(m, `${c.red}/j/${codigo}`, nombres[i] ?? '', i); }
await ana.click('fieldset:has(legend:text-is("Equipos")) .fichita:text-is("2")'); await luis.waitForSelector('.equipo');
await luis.click('.equipo:text-is("Naranjas")'); await hugo.click('.equipo:text-is("Azules")'); await marta.click('.equipo:text-is("Azules")'); await espera(500);
await ana.click('summary:has-text("Preguntas")'); await ana.click('text=Solo las mías'); await ana.waitForSelector('text=hay 2 preguntas de opciones y 1'); await ana.locator('summary:has-text("Preguntas")').scrollIntoViewIfNeeded();
await Promise.all([foto(tele, 's1-equipos'), foto(ana, 'sm1-preguntas'), foto(luis, 'sm2-equipo')]);
await ana.click('text=Solo presento'); await luis.waitForSelector('.equipo'); await ana.click('text=Empezar');

const escribe = async (t: string): Promise<string> => { await ana.click('footer >> text=Más'); await ana.fill('.dictado input', t); await ana.click('text=Hazlo'); await espera(250); const r = (await ana.textContent('.eco')) ?? ''; if (t.includes('segundos')) await foto(ana, 'sm3-ordenes'); await ana.click('.panel >> text=Cerrar'); return r; };
const vistas = await recorre({
  sala: c.sala, limiteMs: 90_000,
  alContestar: async ({ n, buena, mala, sala }) => {
    const conImagen = sala.rondas[0]?.preguntas[n]?.imagen;
    if (n === 0) {
      assert.ok(await ana.$('.solucion')); assert.equal(await luis.$('.solucion'), null);
      const antes = c.sala().hasta ?? 0; assert.match(await escribe('10 segundos más'), /Hecho/); assert.equal((c.sala().hasta ?? 0) - antes, 10_000);
      assert.match(await escribe('dale 200 puntos a los azules'), /Hecho/); assert.equal(total(c.sala().libro, idEquipo(1)), 200); assert.match(await escribe('haz magia'), /No lo he entendido/);
    }
    if (conImagen) { await Promise.all([foto(tele, 's2-imagen-borrosa'), foto(luis, 'sm4-imagen'), foto(ana, 'sm5-presentador')]); await espera(6000); await foto(tele, 's3-imagen-aclara'); }
    await contesta(luis, buena); await contesta(marta, buena); await contesta(hugo, mala);
  },
  alRevelar: async ({ n, sala }) => { await espera(700); await Promise.all([foto(tele, sala.rondas[0]?.preguntas[n]?.imagen ? 's4-imagen-revela' : 's4-revela'), foto(luis, 'sm6-equipo-resultado')]); },
  alClasificar: async () => { await espera(1200); await foto(tele, 's5-clasifica-equipos'); },
});
assert.equal(vistas.get('todos'), 2, 'solo las dos preguntas propias de opciones');
const s = c.sala(); assert.ok(total(s.libro, idEquipo(0)) > total(s.libro, idEquipo(1)));
await espera(4000); await Promise.all([foto(tele, 's6-podio-equipos'), foto(luis, 'sm7-podio')]);
await ana.click('text=Volver a la sala'); await ana.click('text=Solo presento'); await hugo.close(); await ana.click('text=Quitar a quienes no están', { timeout: 8000 }); await espera(400); assert.equal(c.sala().jugadores.length, 3);
/* En casa también se cargan preguntas desde el móvil que manda, aunque sin https no haya botón de pegar. */
await ana.click('text=Cargar preguntas'); assert.equal(await ana.locator('text="Pegar"').count(), 0); await ana.fill('#pegado', 'Toma: [{"pregunta":"¿Quién ronca?","respuestas":["El tío","La tía","El gato","Nadie"],"correcta":"El gato",},]'); await ana.waitForSelector('.repaso .buena:text-is("El gato")');
await ana.click('text=Cargar 1 pregunta en la tele'); await ana.waitForSelector('text=1 pregunta cargada'); await ana.click('text=Mezclarlas con las del juego'); await ana.waitForSelector('text=Quitar la que has cargado'); assert.equal(c.sala().cargadas[0]?.opciones[0], 'El gato'); await ana.click('text=Quitar la que has cargado'); await espera(400); assert.equal(c.sala().cargadas.length, 0);
/* Banderas: la imagen de serie, sin aclarar. */
await ana.click('text=Todas'); for (const t of await ana.$$eval('fieldset:has(legend:text-is("Temas (toca para quitar o poner)")) .fichita', (xs) => xs.map((x) => x.textContent ?? ''))) if (t !== 'Banderas') await ana.click(`fieldset:has(legend:text-is("Temas (toca para quitar o poner)")) .fichita:text-is("${t}")`);
await ana.click('text=Empezar'); await tele.waitForSelector('.pregunta canvas[data-paso]', { timeout: 20_000 }); await tele.waitForSelector('.opciones'); await espera(900); await foto(tele, 's7-bandera');
await ana.click('text=Pausa'); await tele.waitForSelector('#capa.visible'); await foto(tele, 's8-pausa');
assert.deepEqual(errores, []); await nav.close(); c.mata(); console.log('SALA, EQUIPOS, EDITOR Y PRESENTADOR: BIEN'); process.exit(0);
