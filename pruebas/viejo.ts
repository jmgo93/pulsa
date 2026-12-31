/** Un navegador de tele antigua. Playwright no maneja versiones tan viejas, así que se habla con él directamente. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { CAP, espera } from './navegador.ts';

const RUTA = process.env.CHROMIUM_VIEJO ?? '';
/**
 * Las versiones libres de Chromium no traen el lector de MP3, que las teles sí llevan. Se simula solo eso: si lo que llega es un MP3 de verdad,
 * se cambia por un tono igual de largo. Lo demás (bajar el trozo, cambiar el ritmo y sonar a su hora) lo hace el navegador antiguo.
 */
const LECTOR = `(function(){
  var A = window.AudioContext || window.webkitAudioContext; if (!A || new Audio().canPlayType('audio/mpeg')) return;
  A.prototype.decodeAudioData = function (b, si, no) {
    var u = new Uint8Array(b), id3 = u[0] === 73 && u[1] === 68 && u[2] === 51, mp3 = u[0] === 255 && (u[1] & 224) === 224;
    if (u.length < 400 || !(id3 || mp3)) { setTimeout(no, 0); return; }
    var a = this.createBuffer(1, Math.round(this.sampleRate * u.length * 8 / 24000), this.sampleRate), x = a.getChannelData(0);
    for (var i = 0; i < x.length; i++) x[i] = 0.2 * Math.sin(i / 20);
    setTimeout(function () { si(a); }, 0);
  };
})()`;
export const hasta = async (f: () => Promise<boolean> | boolean, que: string, ms = 12_000): Promise<void> => { for (const fin = Date.now() + ms; Date.now() < fin;) { if (await f()) return; await espera(50); } assert.fail(que); };
type Respuesta = Record<string, unknown>;
export type Viejo = { readonly evalua: (js: string) => Promise<unknown>; readonly hay: (css: string, ms?: number) => Promise<void>; readonly foto: (n: string) => Promise<void>; readonly intro: () => Promise<void>; readonly abre: (url: string) => Promise<void>; readonly fallos: string[]; readonly version: number };

export const abreViejo = async (puerto: number, nombre: string): Promise<Viejo> => {
  assert.ok(RUTA, 'falta CHROMIUM_VIEJO=ruta/a/chrome.exe');
  /* Antes de la versión 59 no se puede ocultar: la ventana se abre fuera de la pantalla. */
  const oculto = process.env.CON_VENTANA ? ['--window-position=-2600,0', '--disable-gpu', '--no-sandbox'] : ['--headless'];
  const p = spawn(RUTA, [...oculto, '--no-first-run', '--no-default-browser-check', `--remote-debugging-port=${puerto}`, '--window-size=1936,1160', '--autoplay-policy=no-user-gesture-required', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'viejo-'))}`, 'about:blank'], { stdio: 'ignore' });
  process.on('exit', () => p.kill());
  type Pestana = { readonly type: string; readonly webSocketDebuggerUrl: string };
  let hoja: Pestana | undefined;
  for (let i = 0; i < 150 && !hoja; i++) { hoja = await fetch(`http://127.0.0.1:${puerto}/json`).then((r) => r.json() as Promise<Pestana[]>).then((x) => x.find((q) => q.type === 'page'), () => undefined); await espera(100); }
  assert.ok(hoja, 'el navegador antiguo no arranca');
  const cdp = new WebSocket(hoja.webSocketDebuggerUrl, { perMessageDeflate: false }); await new Promise((r) => cdp.once('open', r));
  const esperan = new Map<number, (x: Respuesta) => void>(); const fallos: string[] = []; let n = 0;
  cdp.on('message', (b) => {
    const m = JSON.parse(String(b)) as { id?: number; method?: string; result?: Respuesta; params?: { exceptionDetails?: { text: string; exception?: { description?: string } }; message?: { level: string; text: string; url?: string; line?: number; stackTrace?: readonly { readonly functionName: string; readonly columnNumber: number }[] } } };
    if (m.id !== undefined) { esperan.get(m.id)?.(m.result ?? {}); esperan.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') fallos.push(m.params?.exceptionDetails?.exception?.description ?? m.params?.exceptionDetails?.text ?? '?');
    /* Hasta la 54, los errores salen por la consola. */
    if (m.method === 'Console.messageAdded' && m.params?.message?.level === 'error' && !/Failed to load resource|WebSocket connection/.test(m.params.message.text)) fallos.push(`${m.params.message.text} (${m.params.message.url ?? ''}:${m.params.message.line ?? ''}, columnas ${(m.params.message.stackTrace ?? []).slice(0, 4).map((x) => x.columnNumber).join(' < ')})`);
  });
  const pide = (method: string, params: object = {}): Promise<Respuesta> => new Promise((r) => { n += 1; esperan.set(n, r); cdp.send(JSON.stringify({ id: n, method, params })); });
  const evalua = async (expression: string): Promise<unknown> => ((await pide('Runtime.evaluate', { expression, returnByValue: true })).result as { value?: unknown } | undefined)?.value;
  await pide('Runtime.enable'); await pide('Page.enable'); await pide('Console.enable');
  /* Según la versión, se llama de una manera o de otra. */
  await pide('Page.addScriptToEvaluateOnLoad', { scriptSource: LECTOR }); await pide('Page.addScriptToEvaluateOnNewDocument', { source: LECTOR });
  await pide('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false, fitWindow: false });
  const ua = String(await evalua('navigator.userAgent')); console.log('Navegador:', ua);
  return {
    evalua, fallos, version: Number(/Chrome\/(\d+)/.exec(ua)?.[1] ?? 0),
    abre: async (url) => { await pide('Page.navigate', { url }); await hasta(async () => (await evalua("document.readyState === 'complete' && location.href !== 'about:blank'")) === true, `no abre ${url}`); },
    hay: (css, ms) => hasta(async () => (await evalua(`!!document.querySelector(${JSON.stringify(css)})`)) === true, `${nombre}: no aparece ${css}. ${fallos.join(' / ')}`, ms),
    foto: async (x) => { const d = await Promise.race([pide('Page.captureScreenshot'), espera(5000).then(() => ({ data: undefined }))]); if (typeof d.data === 'string') writeFileSync(join(CAP, `${x}.png`), Buffer.from(d.data, 'base64')); },
    intro: async () => { for (const type of ['keyDown', 'keyUp']) await pide('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', keyIdentifier: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 }); },
  };
};
