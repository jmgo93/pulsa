/** Versión de GitHub Pages: la tele es el servidor y todo pasa por intermediarios que pierden, retrasan y se caen. Uso: npm run pages */
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { AJUSTES, salaNueva } from '../src/dominio/motor.ts';
import { NINGUNO } from '../src/dominio/veladas.ts';
import type { Sala } from '../src/dominio/tipos.ts';
import { abreNavegador, contesta, entra, errores, espera, estado, foto, recorre, teclea } from './navegador.ts';
import { intermediario, sirve, trafico } from './web.ts';

const U = sirve(8201, ['ws://localhost:8211/mqtt', 'ws://localhost:8212/mqtt', 'ws://localhost:8213/no-existe']);
const uno = await intermediario(8211); await intermediario(8212);

const { pagina: abre } = await abreNavegador();
const tele = await abre('tele', false);
await tele.goto(U); await espera(300); await foto(tele, 'g0-inicio');
/* Ajustes de la partida de ayer y una pregunta propia guardada en este navegador. */
const PROPIA = { ...NINGUNO, todos: 3, cifras: 1, pulsador: 1, lluvia: 1, escalera: 1 };
await tele.evaluate((x) => { localStorage.setItem('pulsa.partida', x); }, JSON.stringify({ version: 1, hora: 0, sala: { ...salaNueva('AYERNO'), ajustes: { ...AJUSTES, velada: 'propia', propia: PROPIA, estilo: 'ametralladora', leeExplicacion: false, segundos: 45 } } }));
const editor = await tele.context().newPage(); await editor.goto(`${U}editor.html`); await editor.waitForSelector('#texto');
await editor.fill('#texto', '¿Quién cocina mejor?'); for (const i of [0, 1, 2, 3]) await editor.fill(`#r${i}`, `Persona ${i}`); await editor.click('button[type=submit]'); await editor.waitForSelector('text=Guardadas: 1'); await editor.close();

await tele.click('#tele'); await tele.waitForSelector('.apagado'); await espera(1500);
let g = await estado(tele); assert.ok(g.video && g.cerrojo && !g.encendido, 'protegida sin ningún toque');
await tele.keyboard.press('Enter'); await tele.waitForSelector('.codigo b'); await espera(800); g = await estado(tele); assert.ok(g.suena && g.video);
const codigo = (await tele.textContent('.codigo b')) ?? ''; assert.match(codigo, /^[A-Z]{6}$/); assert.notEqual(codigo, 'AYERNO');
const [ana, luis, marta] = (await Promise.all(['Ana', 'Luis', 'Marta'].map((n) => abre(n, true)))) as [Page, Page, Page];
await entra(ana, `${U}movil.html#${codigo}`, 'Ana', 0);
await luis.goto(U); await luis.fill('#codigo', codigo.toLowerCase()); await luis.click('button[type=submit]'); await luis.waitForSelector('.entrada', { timeout: 15_000 }); await luis.fill('input', 'Luis'); await luis.click('button[type=submit]'); await luis.waitForSelector('header', { timeout: 15_000 });
await entra(marta, `${U}movil.html#${codigo}`, 'Marta', 2);
/* Tres toques seguidos con la red lenta: tienen que contar los tres. */
const mas = ana.locator('[aria-label="Añadir una de Pulsador"]'); await mas.click(); await mas.click(); await mas.click(); const menos = ana.locator('[aria-label="Quitar una de Pulsador"]'); await menos.click(); await menos.click(); await menos.click();
await ana.locator('summary:has-text("Qué preguntamos")').click(); await ana.waitForSelector('text=Solo las mías');
const sala = (): Promise<Sala> => tele.evaluate(() => (JSON.parse(localStorage.getItem('pulsa.partida') ?? '{}') as { sala: Sala }).sala);
await espera(2200); assert.deepEqual((await sala()).ajustes.propia, PROPIA, 'no se pierde ningún toque'); await foto(tele, 'g1-sala');
const malo = await abre('malo', true); const sinTele = malo.goto(`${U}movil.html#ZZZZZZ`).then(() => malo.waitForSelector('text=No encuentro esa tele', { timeout: 60_000 })).then(async () => { await malo.close(); return true; }, () => false);
await ana.click('text=Empezar');

const cortes: string[] = [];
const sigue = (): Promise<void> => ana.click('text=Siguiente', { timeout: 800 }).catch(() => undefined);
const cuenta = await recorre({
  sala, limiteMs: 200_000, alPresentar: sigue, alClasificar: sigue, alRevelar: async ({ modo }) => { if (modo !== 'lluvia') await sigue(); },
  alContestar: async ({ modo, n, buena, mala, sala: s }) => {
    if (modo === 'todos') {
      const texto = await tele.textContent('.enunciado');
      await contesta(ana, buena);
      if (n === 0) { await tele.reload(); await tele.waitForSelector('.enunciado', { timeout: 20_000 }); assert.equal(await tele.textContent('.enunciado'), texto); await tele.keyboard.press('Enter'); cortes.push('tele'); }
      if (n === 1) { uno.corta(); cortes.push('intermediario'); await espera(500); }
      if (n === 2) { await luis.reload(); cortes.push('móvil'); }
      await contesta(luis, mala); await contesta(marta, buena);
    }
    if (modo === 'cifras') { const v = s.rondas[s.ronda]?.preguntas[n]?.numero?.valor ?? 0; await teclea(ana, v); await teclea(luis, 1); await teclea(marta, v + 1); }
    if (modo === 'pulsador') { await marta.waitForSelector('.pulsador:not(.pronto)'); await marta.dispatchEvent('#pulsador', 'pointerdown'); await marta.waitForSelector('.contesta'); await contesta(marta, buena); }
    if (modo === 'lluvia') await Promise.all([contesta(ana, buena), contesta(marta, buena)].map((p) => p.catch(() => undefined)));
    if (modo === 'escalera') for (const [m, i] of [[ana, buena], [luis, mala], [marta, buena]] as const) { await contesta(m, i); await m.click('text=Sí, definitiva', { timeout: 700 }).catch(() => undefined); }
  },
});
await espera(2500); await foto(tele, 'g2-podio');
assert.equal(cuenta.get('todos'), 3); assert.equal(cuenta.get('escalera'), 1); assert.equal(cortes.length, 3);
g = await estado(tele); assert.ok(g.video && g.cerrojo && g.suena);
await tele.evaluate(() => (document.getElementById('fondo') as HTMLVideoElement).pause());
/* El vigilante mira cada 4 s: si mira justo durante la pausa, lo da por parado hasta el repaso siguiente. */
await tele.waitForFunction(() => { const v = document.getElementById('fondo') as HTMLVideoElement; return !v.paused && (window as unknown as { pulsaEstado: () => { video: boolean } }).pulsaEstado().video; }, null, { timeout: 9000 });
assert.ok(await sinTele, 'con un código que no existe, lo dice');
assert.equal(trafico.claros, 0); assert.ok([...trafico.canales].every((t) => !t.includes(codigo)));
console.log({ cortes, perdidos: `${trafico.perdidos} de ${trafico.todos}`, puntos: await tele.$$eval('.cajon', (xs) => xs.map((x) => x.textContent)) }); assert.deepEqual(errores, []);
console.log('PAGES: BIEN'); process.exit(0);
