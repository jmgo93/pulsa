/** Lo común de las pruebas en navegador: arrancar el juego, abrir una tele y varios móviles, y jugar solo. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { networkInterfaces, tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import type { Browser, Page } from 'playwright-core';
import { salaNueva } from '../src/dominio/motor.ts';
import type { Ajustes, ModoId, Sala } from '../src/dominio/tipos.ts';

export const CAP = join(process.cwd(), 'pruebas/capturas');
mkdirSync(CAP, { recursive: true });
export const espera = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
/** Con SIN_FOTOS=1 la prueba comprueba lo mismo en la mitad de tiempo. */
export const foto = (p: Page, n: string): Promise<unknown> => (process.env.SIN_FOTOS ? Promise.resolve() : p.screenshot({ path: join(CAP, `${n}.png`) }));

/** Edge o Chrome del equipo, salvo que `CHROMIUM` diga otra cosa. */
const NAVEGADORES = [process.env.CHROMIUM ?? '', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
export const errores: string[] = [];
export const abreNavegador = async (): Promise<{ nav: Browser; pagina: (n: string, movil: boolean, ancho?: number, alto?: number) => Promise<Page> }> => {
  const ruta = NAVEGADORES.find((r) => r && existsSync(r));
  const nav = await chromium.launch({ ...(ruta ? { executablePath: ruta } : {}), args: ['--no-proxy-server'] });
  return {
    nav,
    pagina: async (n, movil, ancho = movil ? 390 : 1920, alto = movil ? 780 : 1080) => {
      const p = await (await nav.newContext(movil ? { viewport: { width: ancho, height: alto }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: ancho, height: alto } })).newPage();
      p.on('pageerror', (e) => { console.log(n, e.stack); errores.push(`${n}: ${e.message}`); });
      return p;
    },
  };
};

export type Casa = { readonly local: string; readonly red: string; readonly datos: string; readonly arranca: () => Promise<void>; readonly mata: () => void; readonly sala: () => Sala };
/** Servidor de verdad, con los ajustes puestos como si los hubiera dejado la partida de ayer. */
export const casa = async (puerto: number, ajustes: Partial<Ajustes>): Promise<Casa> => {
  const datos = mkdtempSync(join(tmpdir(), 'pulsa-'));
  const nueva = salaNueva('AYER');
  writeFileSync(join(datos, 'partida.json'), JSON.stringify({ version: 1, hora: 0, sala: { ...nueva, ajustes: { ...nueva.ajustes, ...ajustes } } }));
  const ip = Object.values(networkInterfaces()).flat().find((i) => i && i.family === 'IPv4' && !i.internal)?.address ?? '127.0.0.1';
  const local = `http://localhost:${puerto}`;
  let p: ChildProcess | null = null;
  process.on('exit', () => p?.kill('SIGKILL'));
  const arranca = async (): Promise<void> => {
    p = spawn(process.execPath, ['programa/servidor.mjs'], { env: { ...process.env, PUERTO: String(puerto), PULSA_DATOS: datos, PULSA_NO_ABRIR: '1' }, stdio: ['ignore', 'ignore', 'inherit'] });
    for (let i = 0; i < 100; i++) { try { await fetch(`${local}/salud`); return; } catch { await espera(100); } }
    throw new Error('no arranca');
  };
  let ultima: Sala | null = null;
  return {
    local, red: `http://${ip}:${puerto}`, datos, arranca,
    mata: () => { p?.kill('SIGKILL'); p = null; },
    sala: () => { try { ultima = (JSON.parse(readFileSync(join(datos, 'partida.json'), 'utf8')) as { sala: Sala }).sala; } catch { /* lo está escribiendo */ } assert.ok(ultima); return ultima; },
  };
};

export const entra = async (m: Page, url: string, nombre: string, n: number): Promise<void> => {
  await m.goto(url); await m.waitForSelector('.entrada', { timeout: 20_000 });
  await m.fill('input', nombre); await m.click(`.cuerpo >> nth=${(n * 2 + 1) % 8}`); await m.click(`.color >> nth=${(n * 2 + 1) % 8}`);
  await m.click('button[type=submit]'); await m.waitForSelector('header', { timeout: 20_000 });
};

const LISTO = 8000;
export const contesta = async (m: Page, opcion: number): Promise<void> => { await m.waitForSelector(`.op.o${opcion}:not([disabled])`, { timeout: LISTO }); await m.click(`.op.o${opcion}`); };
export const teclea = async (m: Page, n: number): Promise<void> => { await m.waitForSelector('.teclado', { timeout: LISTO }); for (const d of String(n)) await m.click(`.tecla:text-is("${d}")`); await m.click('.envia .principal'); };

export type Momento = { readonly sala: Sala; readonly modo: ModoId; readonly n: number; readonly buena: number; readonly mala: number };
/** Recorre la partida hasta el podio y avisa una vez por pregunta, cuando ya se puede contestar, y otra al revelar. */
export const recorre = async (o: { readonly sala: () => Sala | Promise<Sala>; readonly alContestar: (x: Momento) => Promise<void>; readonly alRevelar?: (x: Momento) => Promise<void>; readonly alPresentar?: (x: Momento) => Promise<void>; readonly alPreparar?: (x: Momento) => Promise<void>; readonly alClasificar?: (x: Momento) => Promise<void>; readonly limiteMs: number }): Promise<Map<ModoId, number>> => {
  const hechas = new Set<string>(); const cuenta = new Map<ModoId, number>(); const fin = Date.now() + o.limiteMs;
  const t0 = Date.now();
  const una = async (k: string, f: () => Promise<void> | undefined): Promise<void> => { if (!hechas.has(k)) { hechas.add(k); const t = Date.now(); await f(); if (process.env.DIARIO) console.log(`${((t - t0) / 1000).toFixed(1)} s  ${k}  ${Date.now() - t} ms`); } };
  for (;;) {
    assert.ok(Date.now() < fin, 'la partida no termina');
    const s = await o.sala(); const r = s.rondas[s.ronda]; const p = r?.preguntas[s.indice];
    if (s.fase === 'podio') return cuenta;
    if (r && p) {
      const k = `${s.ronda}-${s.indice}`; const x: Momento = { sala: s, modo: r.modo, n: s.indice, buena: p.correcta, mala: (p.correcta + 1) % 4 };
      if (s.fase === 'presentacion') await una(`i${s.ronda}`, () => o.alPresentar?.(x));
      if (s.fase === 'preparar') await una(`e${k}`, () => o.alPreparar?.(x));
      if (s.fase === 'abrir' || (s.fase === 'leer' && (r.modo === 'pulsador' || r.modo === 'lluvia' || r.modo === 'bomba'))) await una(`c${k}`, async () => { cuenta.set(r.modo, (cuenta.get(r.modo) ?? 0) + 1); await o.alContestar(x); });
      if (s.fase === 'revelar') await una(`r${k}`, () => o.alRevelar?.(x));
      if (s.fase === 'puntos') await una(`p${k}`, () => o.alClasificar?.(x));
    }
    await espera(40);
  }
};
export type Estado = { readonly encendido: boolean; readonly suena: boolean; /** Segundo por el que va la canción propia. */ readonly cancion: number; readonly falloMusica: string | null; readonly cerrojo: boolean; readonly video: boolean };
export const estado = (p: Page): Promise<Estado> => p.evaluate(() => (window as unknown as { pulsaEstado: () => Estado }).pulsaEstado());
