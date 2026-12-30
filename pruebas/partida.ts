/** Partida completa en navegador real: una tele y tres móviles, con cortes a mitad. Uso: node pruebas/partida.ts */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { networkInterfaces, tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import type { Page } from 'playwright-core';

const RAIZ = process.env.PULSA_PRUEBA ?? process.cwd();
const PUERTO = '8123';
const ip = Object.values(networkInterfaces()).flat().find((i) => i && i.family === 'IPv4' && !i.internal)?.address ?? '127.0.0.1';
const LOCAL = `http://localhost:${PUERTO}`; const RED = `http://${ip}:${PUERTO}`;
const datos = mkdtempSync(join(tmpdir(), 'pulsa-'));
const CAP = join(process.cwd(), 'pruebas/capturas'); mkdirSync(CAP, { recursive: true });
const espera = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const arranca = async (): Promise<ChildProcess> => {
  const p = spawn('node', [join(RAIZ, 'programa/servidor.mjs')], { env: { ...process.env, PUERTO, PULSA_DATOS: datos, PULSA_NO_ABRIR: '1' }, stdio: 'inherit' });
  for (let i = 0; i < 60; i++) { try { await fetch(`${LOCAL}/salud`); return p; } catch { await espera(100); } }
  throw new Error('no arranca');
};
let servidor = await arranca();
process.on('exit', () => servidor.kill('SIGKILL'));
const nav = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}), args: ['--no-proxy-server'] });
const errores: string[] = [];
const vigila = (p: Page, n: string): Page => { p.on('pageerror', (e) => { console.log(n, e.stack); errores.push(`${n}: ${e.message}`); }); return p; };
const tele = vigila(await (await nav.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(), 'tele');
const moviles: Page[] = [];
for (const n of ['Ana', 'Luis', 'Marta']) moviles.push(vigila(await (await nav.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })).newPage(), n));
const [ana, luis, marta] = moviles as [Page, Page, Page];
const foto = (p: Page, n: string): Promise<unknown> => p.screenshot({ path: join(CAP, `${n}.png`) });
const banco = JSON.parse(readFileSync(join(RAIZ, 'paquetes/base.json'), 'utf8')) as { texto: string; opciones: string[] }[];
const estadoTele = (p: Page): Promise<{ encendido: boolean; suena: boolean; cerrojo: boolean; video: boolean }> => p.evaluate(() => (window as unknown as { pulsaEstado: () => { encendido: boolean; suena: boolean; cerrojo: boolean; video: boolean } }).pulsaEstado());

await tele.goto(`${LOCAL}/pantalla`);
await espera(600); await foto(tele, 't0-apagada');
await tele.keyboard.press('Enter'); await espera(1500);
let e = await estadoTele(tele); console.log('Tele por localhost:', e);
assert.ok(e.suena && e.video && e.cerrojo, 'sonido, vídeo y bloqueo activos');
await foto(tele, 't1-sala-vacia');
const codigo = (await tele.textContent('.codigo b')) ?? '';
for (const [i, m] of moviles.entries()) {
  await m.goto(`${RED}/j/${codigo}`);
  await m.fill('input', ['Ana', 'Luis', 'Marta'][i] ?? '');
  await m.click('.cuerpo >> nth=' + (i * 2 + 1)); await m.click('.color >> nth=' + (i * 2 + 1));
  if (i === 0) await foto(m, 'm0-entrada');
  await m.click('button[type=submit]');
  await m.waitForSelector('header');
}
await espera(700); await foto(tele, 't2-sala'); await foto(ana, 'm1-mando'); await foto(luis, 'm2-dentro');
console.log('Vela del móvil por http:', await ana.evaluate(() => !(document.getElementById('vela') as HTMLVideoElement).paused));
await ana.click('text=Empezar');
await tele.waitForSelector('.presenta'); await espera(600); await foto(tele, 't3-presenta');

const respuestas = new Set<string>(); const hechas = new Set<string>(); const cortes = new Set<string>();
const una = async (n: string, f: () => Promise<unknown>): Promise<void> => { if (!hechas.has(n)) { hechas.add(n); await f(); } };
const limite = Date.now() + 420_000;
while (!(await tele.$('.podio'))) {
  assert.ok(Date.now() < limite, 'la partida no termina');
  if (await tele.$('.prepara')) await una('prepara', () => foto(tele, 't4-prepara'));
  const sec = await tele.$('.pregunta');
  if (sec) {
    const texto = (await tele.textContent('.enunciado')) ?? '';
    const p = banco.find((b) => b.texto === texto);
    const revelada = (await tele.$('.opcion.buena')) !== null;
    const buena = p?.opciones[0] ?? '';
    if ((await tele.$('.pregunta.todos')) && !revelada) {
      if (await tele.$('.opcion.suena')) await una('leyendo', async () => { await foto(tele, 't5-leyendo'); await foto(luis, 'm3-escucha'); });
      if (!respuestas.has(texto) && (await ana.$('.op:not([disabled])'))) {
        respuestas.add(texto); const num = respuestas.size;
        await una('abierta', () => foto(luis, 'm4-opciones'));
        await ana.click(`.op:has-text("${buena}")`);
        await una('mia', () => foto(ana, 'm5-enviada'));
        if (num === 2) { await tele.reload(); await espera(1500); cortes.add('tele'); await foto(tele, 't6-tele-recargada'); assert.equal(await tele.textContent('.enunciado'), texto); await tele.keyboard.press('Enter'); await espera(500); }
        if (num === 3) { await luis.reload(); await luis.waitForSelector('.op'); cortes.add('móvil'); }
        if (num === 4) { servidor.kill('SIGKILL'); await espera(700); await foto(tele, 't7-sin-programa'); servidor = await arranca(); await tele.waitForFunction(() => document.getElementById('capa')?.className !== 'visible'); cortes.add('programa'); assert.equal(await tele.textContent('.enunciado'), texto); }
        await luis.waitForSelector('.op:not([disabled])', { timeout: 8000 });
        await luis.click('.op >> nth=0');
        if (num !== 5) await marta.click(`.op:has-text("${buena}")`);
        else { await espera(6000); await foto(tele, 't8-apuro'); }
      }
    }
    if ((await tele.$('.pregunta.pulsador')) && !revelada && !respuestas.has(texto) && (await luis.$('.pulsador:not(.pronto)'))) {
      respuestas.add(texto);
      await una('buzz', async () => { await foto(tele, 't9-pulsador'); await foto(luis, 'm6-pulsador'); });
      await Promise.all([luis.dispatchEvent('#pulsador', 'pointerdown'), marta.dispatchEvent('#pulsador', 'pointerdown')]);
      await espera(700);
      const g = (await luis.$('.contesta')) ? luis : marta;
      await una('turno', async () => { await foto(tele, 't10-turno'); await foto(g, 'm7-turno'); await foto(ana, 'm8-otro'); });
      if (respuestas.size % 2) await g.click(`.op:has-text("${buena}")`);
      else {
        await g.click(`.op:not(:has-text("${buena}")) >> nth=0`); await espera(300);
        await una('rebote', () => foto(tele, 't11-rebote'));
        await ana.dispatchEvent('#pulsador', 'pointerdown'); await ana.waitForSelector('.contesta'); await ana.click(`.op:has-text("${buena}")`);
      }
    }
    if (revelada) { const modo = (await tele.$('.pregunta.todos')) ? 'todos' : 'pulsador'; await una(`rev-${modo}`, async () => { await espera(900); await foto(tele, `t12-revela-${modo}`); await foto(ana, `m9-resultado-${modo}`); await foto(luis, `m10-resultado2-${modo}`); }); }
  }
  if (await tele.$('.clasifica')) await una('puntos', async () => { await espera(1100); await foto(tele, 't13-puntos'); });
  await espera(90);
}
await espera(2800); await foto(tele, 't14-podio'); await foto(ana, 'm11-podio');
assert.equal(respuestas.size, 10); assert.deepEqual([...cortes].sort(), ['móvil', 'programa', 'tele']);
const totales = (JSON.parse(readFileSync(join(datos, 'partida.json'), 'utf8')) as { sala: { jugadores: { id: string; nombre: string }[]; libro: { para: string; puntos: number }[] } }).sala;
console.log(totales.jugadores.map((j) => `${j.nombre}: ${totales.libro.filter((a) => a.para === j.id).reduce((s, a) => s + a.puntos, 0)}`));

/* La tele por la wifi, sin https: no hay cerrojo y tiene que bastar el vídeo. */
const tele2 = vigila(await (await nav.newContext({ viewport: { width: 1280, height: 720 } })).newPage(), 'tele2');
await tele2.goto(`${RED}/pantalla`); await tele2.keyboard.press('Enter'); await espera(1500);
e = await estadoTele(tele2); console.log('Tele por la wifi:', e);
assert.ok(e.video && e.suena && !e.cerrojo);
await tele2.evaluate(() => (document.getElementById('fondo') as HTMLVideoElement).pause()); await espera(900);
assert.ok((await estadoTele(tele2)).video, 'si algo para el vídeo, vuelve solo');
await tele2.close();
/* Presentador: ve la solución y no juega. */
await ana.click('text=Volver a la sala'); await ana.click('text=Solo presento'); await ana.click('text=Empezar');
await tele.waitForSelector('.pregunta'); await espera(500);
assert.ok(await ana.$('.solucion')); assert.equal(await luis.$('.solucion'), null); await foto(ana, 'm12-presentador');
await ana.click('text=Más'); await espera(200); await foto(ana, 'm13-hoja');
await ana.click('.acciones >> text=Repetir'); await espera(200);
await ana.click('text=Pausa'); await espera(300); await foto(tele, 't15-pausa');
console.log('Errores de página:', errores); assert.deepEqual(errores, []);
await nav.close(); servidor.kill(); console.log('PARTIDA COMPLETA: BIEN'); process.exit(0);
