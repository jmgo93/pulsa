/**
 * La pantalla en un navegador de tele antigua. Playwright no maneja versiones tan viejas, así que se habla con él directamente.
 * Uso: CHROMIUM_VIEJO=ruta/a/chrome.exe npm run antigua   (Chromium 66: chromium-browser-snapshots, revisión 540270)
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import type { Vista } from '../src/dominio/vistas.ts';
import { CAP, casa, espera, recorre } from './navegador.ts';

const RUTA = process.env.CHROMIUM_VIEJO; assert.ok(RUTA, 'falta CHROMIUM_VIEJO');
const c = await casa(8153, { velada: 'propia', propia: { todos: 1, cifras: 1, pulsador: 1, lluvia: 2, escalera: 2 }, estilo: 'ametralladora', leeExplicacion: false, segundos: 45, temasFuera: ['Naturaleza', 'Historia', 'Comida', 'Números', 'Cuerpo humano'] });
await c.arranca();
const viejo = spawn(RUTA, ['--headless', '--no-first-run', '--remote-debugging-port=9366', '--window-size=1920,1080', '--autoplay-policy=no-user-gesture-required', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'viejo-'))}`, 'about:blank'], { stdio: 'ignore' });
process.on('exit', () => viejo.kill());
type Pestana = { readonly type: string; readonly webSocketDebuggerUrl: string };
let hoja: Pestana | undefined;
for (let i = 0; i < 100 && !hoja; i++) { hoja = await fetch('http://127.0.0.1:9366/json').then((r) => r.json() as Promise<Pestana[]>).then((x) => x.find((p) => p.type === 'page'), () => undefined); await espera(100); }
assert.ok(hoja);
const cdp = new WebSocket(hoja.webSocketDebuggerUrl); await new Promise((r) => cdp.once('open', r));
const esperan = new Map<number, (x: Record<string, unknown>) => void>(); const fallos: string[] = []; let n = 0;
cdp.on('message', (b) => {
  const m = JSON.parse(String(b)) as { id?: number; method?: string; result?: Record<string, unknown>; params?: { exceptionDetails?: { text: string; exception?: { description?: string } } } };
  if (m.id !== undefined) { esperan.get(m.id)?.(m.result ?? {}); esperan.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') fallos.push(m.params?.exceptionDetails?.exception?.description ?? m.params?.exceptionDetails?.text ?? '?');
});
const pide = (method: string, params: object = {}): Promise<Record<string, unknown>> => new Promise((r) => { n += 1; esperan.set(n, r); cdp.send(JSON.stringify({ id: n, method, params })); });
const evalua = async (expression: string): Promise<unknown> => ((await pide('Runtime.evaluate', { expression, returnByValue: true })).result as { value?: unknown } | undefined)?.value;
const foto = async (nombre: string): Promise<void> => { const d = (await pide('Page.captureScreenshot')).data; if (typeof d === 'string') writeFileSync(join(CAP, `${nombre}.png`), Buffer.from(d, 'base64')); };
const hasta = async (f: () => Promise<boolean> | boolean, que: string): Promise<void> => { for (let i = 0; i < 200; i++) { if (await f()) return; await espera(50); } assert.fail(que); };

await pide('Runtime.enable'); await pide('Page.enable'); await pide('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
console.log('Navegador:', await evalua('navigator.userAgent'));
await pide('Page.navigate', { url: `${c.local}/pantalla` }); await hasta(async () => (await evalua("!!document.querySelector('.apagado')")) === true, 'no carga'); await espera(400); await foto('a0-apagada');
for (const type of ['keyDown', 'keyUp']) await pide('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
await hasta(async () => (await evalua("!!document.querySelector('.codigo b')")) === true, 'no llega a la sala');

type Movil = { v: Vista | null; manda: (tipo: string, datos?: unknown) => void };
const movil = async (nombre: string, figura: number): Promise<Movil> => {
  const ws = new WebSocket(`ws://127.0.0.1:8153/ws`); await new Promise((r) => ws.once('open', r)); let k = 0;
  const m: Movil = { v: null, manda: (tipo, datos) => ws.send(JSON.stringify({ id: `${nombre}${k++}`, tipo, datos, horaCliente: Date.now() })) };
  ws.on('message', (b) => { const x = JSON.parse(String(b)) as { vista?: Vista }; if (x.vista) m.v = x.vista; });
  m.manda('hola', { papel: 'movil' }); m.manda('entrar', { nombre, codigo: c.sala().codigo, color: figura, figura }); await hasta(() => m.v !== null, `entra ${nombre}`); return m;
};
await hasta(() => c.sala().codigo !== 'AYER', 'sala nueva');
const [ana, luis] = [await movil('Ana', 1), await movil('Luis', 4)];
await espera(700); await foto('a1-sala'); ana.manda('empezar');
const cuenta = await recorre({
  sala: c.sala, limiteMs: 100_000,
  alPresentar: async (x) => { await espera(700); if (x.modo === 'todos') await foto('a2-presenta'); ana.manda('siguiente'); },
  alContestar: async ({ modo, n: i, buena, mala, sala }) => {
    const numero = (ana.v?.numero ?? 0); await espera(250);
    if (i === 0) await foto(`a3-${modo}`);
    const manda = (m: Movil, x: object): void => m.manda('accion', { ...x, numero });
    if (modo === 'cifras') { manda(ana, { valor: sala.rondas[sala.ronda]?.preguntas[i]?.numero?.valor }); manda(luis, { valor: 7 }); }
    else if (modo === 'pulsador') { manda(luis, { pulso: true }); await hasta(() => luis.v?.juego?.tipo === 'pulsador' && luis.v.juego.miPulso === 'ganado', 'turno'); await espera(250); await foto('a4-turno'); manda(luis, { opcion: buena }); }
    else { manda(ana, { opcion: buena }); manda(luis, { opcion: mala }); }
  },
  alRevelar: async ({ modo, n: i }) => { if (modo === 'lluvia') return; await espera(900); if (i === 0) await foto(`a5-${modo}-revela`); ana.manda('siguiente'); },
  alClasificar: async ({ modo }) => { await espera(900); if (modo === 'todos') await foto('a6-clasifica'); ana.manda('siguiente'); },
});
await espera(3500); await foto('a7-podio');
const e = (await evalua('JSON.stringify(pulsaEstado())')) as string; console.log(Object.fromEntries(cuenta), e);
assert.deepEqual(fallos, []); assert.match(e, /"suena":true/); assert.match(e, /"video":true/);
c.mata(); console.log('TELE ANTIGUA: BIEN'); process.exit(0);
