/** Juega en la web ya publicada, con los intermediarios públicos de verdad. Uso: npm run publicada [con SITIO=https://…/] */
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { AJUSTES, salaNueva } from '../src/dominio/motor.ts';
import { NINGUNO } from '../src/dominio/veladas.ts';
import type { Sala } from '../src/dominio/tipos.ts';
import { abreNavegador, contesta, entra, errores, espera, estado, foto, recorre, teclea } from './navegador.ts';

const U = process.env.SITIO ?? 'https://jmgo93.github.io/pulsa/';
const PROPIA = { ...NINGUNO, todos: 4, cifras: 1, pulsador: 1, lluvia: 1, escalera: 5 };
const { nav, pagina } = await abreNavegador();
const tele = await pagina('tele', false);
await tele.goto(U); await foto(tele, 'w0-inicio');
await tele.evaluate((x) => { localStorage.setItem('pulsa.partida', x); }, JSON.stringify({ version: 1, hora: 0, sala: { ...salaNueva('AYERNO'), ajustes: { ...AJUSTES, velada: 'propia', propia: PROPIA, estilo: 'rapido', leeExplicacion: false, segundos: 45, temasFuera: ['Números', 'Cuerpo humano', 'Cajón de sastre', 'Comida', 'Naturaleza', 'Geografía'] } } }));
await tele.click('#tele'); await tele.waitForSelector('.apagado'); await tele.keyboard.press('Enter'); await tele.waitForSelector('.codigo b', { timeout: 30_000 });
const codigo = (await tele.textContent('.codigo b')) ?? ''; const nombres = ['Ana', 'Luis', 'Marta', 'Hugo'];
const ms = await Promise.all(nombres.map((n) => pagina(n, true))); const [ana, luis, marta, hugo] = ms as [Page, Page, Page, Page];
const t = Date.now(); for (const [i, m] of ms.entries()) await entra(m, `${U}movil.html#${codigo}`, nombres[i] ?? '', i);
console.log(`Cuatro móviles dentro en ${((Date.now() - t) / 1000).toFixed(1)} s`);
await espera(900); await Promise.all([foto(tele, 'w1-sala'), foto(luis, 'wm1-dentro'), foto(ana, 'wm0-mando')]);
const sala = (): Promise<Sala> => tele.evaluate(() => (JSON.parse(localStorage.getItem('pulsa.partida') ?? '{}') as { sala: Sala }).sala);
const sigue = (): Promise<void> => ana.click('text=Siguiente', { timeout: 900 }).catch(() => undefined);
const vistos = new Set<string>(); const una = async (k: string, f: () => Promise<unknown>): Promise<void> => { if (!vistos.has(k)) { vistos.add(k); await f(); } };
const retrasos: number[] = [];
await ana.click('text=Empezar');
const cuenta = await recorre({
  sala, limiteMs: 300_000, alPresentar: sigue,
  alContestar: async ({ modo, n, buena, mala, sala: s }) => {
    const p = s.rondas[s.ronda]?.preguntas[n];
    if (modo === 'todos') {
      await contesta(ana, buena); const antes = Date.now(); await tele.waitForFunction(() => document.querySelectorAll('.presentes .hecho').length > 0, null, { timeout: 8000 }); retrasos.push(Date.now() - antes);
      if (p?.imagen) await una('bandera', () => foto(tele, 'w2-bandera')); else await una('abierta', () => foto(luis, 'wm2-respuestas'));
      await contesta(luis, n % 2 ? buena : mala); await contesta(marta, buena); await contesta(hugo, n === 2 ? buena : mala);
    }
    if (modo === 'cifras') { const v = p?.numero?.valor ?? 0; await marta.waitForSelector('.teclado'); for (const d of String(v + 1).slice(0, 3)) await marta.click(`.tecla:text-is("${d}")`); await foto(marta, 'wm3-numero'); for (let i = 0; i < 3; i++) await marta.click('[aria-label=Borrar]'); await teclea(marta, v + 1); await teclea(ana, v); await teclea(luis, v + 40); await teclea(hugo, 12); }
    if (modo === 'pulsador') { await hugo.waitForSelector('.pulsador:not(.pronto)'); await foto(hugo, 'wm4-pulsador'); await hugo.dispatchEvent('#pulsador', 'pointerdown'); await hugo.waitForSelector('.contesta', { timeout: 10_000 }); await contesta(hugo, buena); }
    if (modo === 'lluvia') await Promise.all(ms.map((m) => contesta(m, buena).catch(() => undefined)));
    if (modo === 'escalera') {
      if (n === 3) { await espera(400); await foto(tele, 'w3-escalera'); await foto(marta, 'wm5-escalera'); }
      const elige = [buena, n === 1 ? mala : buena, buena, n === 2 ? mala : buena];
      for (const [i, m] of ms.entries()) { await contesta(m, elige[i] ?? buena); await m.click('text=Sí, definitiva', { timeout: 900 }).catch(() => undefined); }
    }
  },
  alRevelar: async ({ modo, n, sala: s }) => { if (modo === 'todos' && !s.rondas[s.ronda]?.preguntas[n]?.imagen) await una('revela', async () => { await espera(900); await foto(tele, 'w4-pregunta'); await foto(ana, 'wm6-resultado'); }); if (modo !== 'lluvia') await sigue(); },
  alClasificar: sigue,
});
await espera(4500); await foto(tele, 'w5-podio');
const g = await estado(tele); console.log({ codigo: codigo.length, cuenta: Object.fromEntries(cuenta), 'respuesta en la tele (ms)': retrasos, g, errores });
assert.deepEqual(errores, []); assert.ok(g.video && g.suena); assert.equal(cuenta.get('todos'), 4);
await nav.close(); console.log('WEB PUBLICADA: BIEN'); process.exit(0);
