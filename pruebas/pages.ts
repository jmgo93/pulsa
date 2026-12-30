/** Versión de GitHub Pages: la tele es el servidor y todo pasa por intermediarios que pierden, retrasan y se caen. */
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { extname, join } from 'node:path';
import { Aedes } from 'aedes';
import { chromium } from 'playwright-core';
import type { Page } from 'playwright-core';
import { WebSocketServer, createWebSocketStream } from 'ws';

const SITIO = process.env.PULSA_SITIO ?? 'sitio';
const espera = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const T: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff2': 'font/woff2' };
createServer((q, r) => {
  const ruta = decodeURIComponent((q.url ?? '').split('?')[0] ?? '').replace(/^\/pulsa\/$/, '/pulsa/index.html');
  const a = join(SITIO, ruta.replace('/pulsa/', ''));
  if (!ruta.startsWith('/pulsa/') || !existsSync(a)) return void r.writeHead(404).end();
  r.writeHead(200, { 'content-type': T[extname(a)] ?? 'application/octet-stream' }).end(readFileSync(a));
}).listen(8201);

const temas = new Set<string>(); let claros = 0; let perdidos = 0; let total = 0;
const intermediario = async (puerto: number): Promise<{ http: Server; corta: () => void }> => {
  const b = await Aedes.createBroker({
    authorizePublish: (_c, p, sigue) => { temas.add(p.topic); if (/Ana|pregunta|opcion|testigo/.test(String(p.payload))) claros++; setTimeout(() => sigue(null), 15 + Math.random() * 90); },
    authorizeForward: (_c, p) => { total++; if (Math.random() < 0.15) { perdidos++; return null; } return p; },
  });
  const http = createServer(); const ws = new WebSocketServer({ server: http });
  ws.on('connection', (s, q) => { const d = createWebSocketStream(s); d.on('error', () => undefined); b.handle(d, q); });
  http.listen(puerto);
  return { http, corta: () => { ws.clients.forEach((c) => c.terminate()); ws.close(); http.close(); } };
};
const uno = await intermediario(8211); await intermediario(8212);

const nav = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}), args: ['--no-proxy-server'] });
const errores: string[] = [];
const pagina = async (n: string, movil: boolean): Promise<Page> => {
  const c = await nav.newContext(movil ? { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true } : { viewport: { width: 1920, height: 1080 } });
  await c.route('**/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: "window.PULSA_RELES=['ws://localhost:8211/mqtt','ws://localhost:8212/mqtt','ws://localhost:8213/no-existe']" }));
  const p = await c.newPage(); p.on('pageerror', (e) => { console.log(n, e.stack); errores.push(n + e.message); }); return p;
};
const CAP = 'pruebas/capturas'; mkdirSync(CAP, { recursive: true });
const U = 'http://localhost:8201/pulsa/';
type G = { encendido: boolean; suena: boolean; video: boolean; cerrojo: boolean };
const estado = (p: Page): Promise<G> => p.evaluate(() => (window as unknown as { pulsaEstado: () => G }).pulsaEstado());
const tele = await pagina('tele', false);
await tele.goto(U); await espera(300); await tele.screenshot({ path: `${CAP}/g0-inicio.png` });
await tele.click('#tele'); await tele.waitForSelector('.apagado'); await espera(1500);
let g = await estado(tele); console.log('Antes de tocar nada:', g); assert.ok(g.video && g.cerrojo && !g.encendido, 'protegida sin ningún toque');
await tele.keyboard.press('Enter'); await tele.waitForSelector('.codigo b'); await espera(800); g = await estado(tele); assert.ok(g.suena && g.video);
const codigo = (await tele.textContent('.codigo b')) ?? ''; assert.match(codigo, /^[A-Z]{6}$/);
const ms: Page[] = [];
for (const [i, n] of ['Ana', 'Luis', 'Marta'].entries()) {
  const m = await pagina(n, true); ms.push(m);
  if (i === 1) { await m.goto(U); await m.fill('#codigo', codigo.toLowerCase()); await m.click('button'); } else await m.goto(`${U}movil.html#${codigo}`);
  await m.waitForSelector('.entrada', { timeout: 15_000 }); await m.fill('input', n); await m.click('button[type=submit]'); await m.waitForSelector('header', { timeout: 15_000 });
}
const [ana, luis, marta] = ms as [Page, Page, Page];
await espera(500); await tele.screenshot({ path: `${CAP}/g1-sala.png` });
await ana.click('text=Empezar');
const banco = JSON.parse(readFileSync(join(SITIO, 'preguntas.json'), 'utf8')) as { texto: string; opciones: string[] }[];
const hechas = new Set<string>(); const limite = Date.now() + 400_000; const cortes: string[] = [];
while (!(await tele.$('.podio'))) {
  assert.ok(Date.now() < limite, 'no termina');
  const texto = await tele.$eval('.enunciado', (e) => e.textContent).catch(() => null);
  if (texto && !hechas.has(texto) && !(await tele.$('.opcion.buena'))) {
    const buena = banco.find((b) => b.texto === texto)?.opciones[0] ?? '';
    if ((await tele.$('.pregunta.todos')) && (await ana.$('.op:not([disabled])'))) {
      hechas.add(texto); const n = hechas.size;
      await ana.click(`.op:has-text("${buena}")`);
      if (n === 2) { await tele.reload(); await tele.waitForSelector('.enunciado', { timeout: 20_000 }); assert.equal(await tele.textContent('.enunciado'), texto); await tele.keyboard.press('Enter'); cortes.push('tele'); }
      if (n === 3) { uno.corta(); cortes.push('intermediario'); await espera(500); }
      if (n === 4) { await luis.reload(); await luis.waitForSelector('.op', { timeout: 20_000 }); cortes.push('móvil'); }
      await luis.waitForSelector('.op:not([disabled])', { timeout: 20_000 }); await luis.click('.op >> nth=1');
      await marta.waitForSelector('.op:not([disabled])', { timeout: 20_000 }); await marta.click(`.op:has-text("${buena}")`);
    } else if ((await tele.$('.pregunta.pulsador')) && (await marta.$('.pulsador:not(.pronto)'))) {
      hechas.add(texto); await marta.dispatchEvent('#pulsador', 'pointerdown'); await marta.waitForSelector('.contesta', { timeout: 6000 }); await marta.click(`.op:has-text("${buena}")`);
    }
  }
  await espera(100);
}
await espera(2500); await tele.screenshot({ path: `${CAP}/g2-podio.png` });
assert.equal(hechas.size, 10); assert.equal(cortes.length, 3); g = await estado(tele); assert.ok(g.video && g.cerrojo && g.suena);
await tele.evaluate(() => (document.getElementById('fondo') as HTMLVideoElement).pause()); await espera(1500); assert.ok((await estado(tele)).video, 'el vídeo vuelve solo');
const malo = await pagina('malo', true); await malo.goto(`${U}movil.html#ZZZZZZ`); await malo.waitForSelector('text=No encuentro esa tele', { timeout: 20_000 });
assert.equal(claros, 0); assert.ok([...temas].every((t) => !t.includes(codigo)));
console.log({ cortes, perdidos: `${perdidos} de ${total}`, puntos: await tele.$$eval('.cajon', (xs) => xs.map((x) => x.textContent)), errores }); assert.deepEqual(errores, []);
console.log('PAGES: BIEN'); process.exit(0);
