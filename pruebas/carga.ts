/** 40 móviles y una tele por WebSocket: responden a la vez, repiten órdenes y uno falsea la hora. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import type { Vista } from '../src/dominio/vistas.ts';

const P = '8133'; const U = `ws://127.0.0.1:${P}/ws`;
const s = spawn('node', ['programa/servidor.mjs'], { env: { ...process.env, PUERTO: P, PULSA_NO_ABRIR: '1', PULSA_DATOS: mkdtempSync(join(tmpdir(), 'pulsa-')) }, stdio: 'ignore' });
process.on('exit', () => s.kill('SIGKILL'));
const espera = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${P}/salud`); break; } catch { await espera(100); } }
let n = 0;
type C = { ws: WebSocket; v: Vista | null; error: string; manda: (tipo: string, datos?: unknown, hora?: number, id?: string) => void };
const abre = async (papel: string): Promise<C> => {
  const ws = new WebSocket(U); await new Promise((r) => ws.once('open', r));
  const c: C = { ws, v: null, error: '', manda: (tipo, datos, horaCliente, id = `o${n++}`) => ws.send(JSON.stringify({ id, tipo, datos, horaCliente })) };
  ws.on('message', (b) => { const m = JSON.parse(String(b)) as { tipo: string; vista?: Vista; texto?: string }; if (m.vista) c.v = m.vista; if (m.texto) c.error = m.texto; });
  c.manda('hola', { papel }); return c;
};
const hasta = async (f: () => boolean, que: string, ms = 30_000): Promise<number> => { const t = performance.now(); while (!f()) { assert.ok(performance.now() - t < ms, que); await espera(3); } return performance.now() - t; };
const tele = await abre('pantalla'); await hasta(() => tele.v !== null, 'vista de tele');
const js: C[] = [];
for (let i = 0; i < 40; i++) { const c = await abre('movil'); c.manda('entrar', { nombre: `J${i}`, codigo: tele.v?.codigo, color: i, figura: i }); await hasta(() => c.v !== null, `entra ${i}: ${c.error}`); js.push(c); }
const extra = await abre('movil'); extra.manda('entrar', { nombre: 'Mas', codigo: tele.v?.codigo }); await hasta(() => extra.error !== '', 'sala llena');
const malo = await abre('movil'); malo.manda('entrar', { nombre: 'X', codigo: 'ZZZZ' }); await hasta(() => malo.error.includes('código'), 'código malo');
js[1]?.manda('empezar'); await espera(100); assert.equal(tele.v?.fase, 'sala', 'solo manda el anfitrión');
js[0]?.manda('ajustes', { velada: 'todos', estilo: 'ametralladora' }); js[0]?.manda('empezar');
await hasta(() => tele.v?.fase === 'preparar', 'preparar'); tele.manda('lista', { numero: 1 });
const [clip] = tele.v?.precarga ?? []; const r = await fetch(`http://127.0.0.1:${P}/voz/${clip}`); assert.equal(r.headers.get('content-type'), 'audio/mpeg');
for (const ruta of ['/paquetes/base.json', '/voz/indice.json', '/../paquetes/base.json', '/datos/partida.json', '/programa/servidor.mjs']) assert.equal((await fetch(`http://127.0.0.1:${P}${ruta}`)).status, 404, ruta);
await hasta(() => js.every((c) => c.v?.fase === 'abrir'), 'abrir');
js.forEach((c, i) => { c.manda('accion', { opcion: i % 4 }, i === 7 ? 1 : Date.now(), `x${i}`); c.manda('accion', { opcion: i % 4 }, Date.now(), `x${i}`); });
const ms = await hasta(() => js.every((c) => c.v?.fase === 'cerrar'), 'todos ven el cierre');
await hasta(() => js.every((c) => c.v?.fase === 'revelar'), 'revelar');
const rep = js[0]?.v?.juego; assert.ok(rep?.tipo === 'todos'); assert.deepEqual(rep.reparto, [10, 10, 10, 10]);
const max = Math.max(...(js[0]?.v?.jugadores.map((j) => j.puntos) ?? [])); assert.ok(max <= 1000);
const ajeno = new WebSocket(U, { origin: 'http://malo.example' }); await new Promise<void>((ok) => { ajeno.once('error', () => ok()); ajeno.once('open', () => { throw new Error('acepta otro origen'); }); });
console.log(`CARGA: BIEN · 40 respuestas a la vez, todos informados en ${Math.round(ms)} ms`); process.exit(0);
