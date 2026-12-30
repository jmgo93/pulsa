import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Sala } from '../src/dominio/tipos.ts';
import type { Vista } from '../src/dominio/vistas.ts';
import { creaMesa } from '../src/mesa/mesa.ts';
import type { Almacen, Extremo, Mesa } from '../src/mesa/mesa.ts';
import { banco, conGente, juega } from './comun.ts';

const espera = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
let n = 0;
type Mando = { v: Vista | null; textos: string[]; manda: (tipo: string, datos?: unknown, id?: string) => void; corta: () => void };
const enchufa = (m: Mesa, hola: object): Mando => {
  let abierto = true; const c: Mando = { v: null, textos: [], manda: () => undefined, corta: () => undefined };
  const x: Extremo = m.conecta({ abierto: () => abierto, envia: (t) => { c.textos.push(t); const y = JSON.parse(t) as { vista?: Vista }; if (y.vista) c.v = y.vista; }, sonda: (s) => setTimeout(() => x.eco(s), 1), cierra: () => { abierto = false; x.fin(); } });
  c.manda = (tipo, datos, id = `o${n++}`) => x.mensaje(JSON.stringify({ id, tipo, datos })); c.corta = () => { abierto = false; x.fin(); };
  c.manda('hola', hola); return c;
};
const abre = (sala: Sala | null): { mesa: Mesa; ultima: () => Sala | null } => {
  let u: Sala | null = sala; const almacen: Almacen = { lee: () => (sala ? { sala, hora: Date.now() } : null), guarda: (s) => { u = s; } };
  return { mesa: creaMesa({ fonoteca: () => null, banco: () => banco, almacen, urls: () => [] }), ultima: () => u };
};
/** Pregunta abierta en la que «a» ya ha contestado, tal como quedaría en disco. */
const aMedias = (): Sala => { const p = juega(conGente(['a', 'b'], { velada: 'todos' })); p.hasta('abrir'); p.hace('a', { opcion: 0 }); const d = Date.now() - p.t; return { ...p.s, desde: p.s.desde + d, hasta: (p.s.hasta ?? 0) + d, abierto: p.s.abierto + d }; };

test('tras reiniciar, no se cierra la pregunta hasta que vuelven todos', async () => {
  const { mesa } = abre(aMedias()); const tele = enchufa(mesa, { papel: 'pantalla' });
  await espera(50); assert.equal(tele.v?.pausa?.motivo, 'sin-jugadores', 'sin nadie, espera');
  const a = enchufa(mesa, { papel: 'movil', testigo: 'TESTIGO-a' }); await espera(150);
  assert.equal(a.v?.pausa, null, 'vuelve uno y el reloj sigue'); assert.equal(tele.v?.fase, 'abrir', 'pero no se cierra: falta otro');
  const b = enchufa(mesa, { papel: 'movil', testigo: 'TESTIGO-b' }); await espera(100);
  assert.equal(b.v?.pausa, null); assert.equal(b.v?.fase, 'abrir');
  b.manda('accion', { opcion: 1, numero: b.v?.numero }); await espera(50); assert.equal(b.v?.fase, 'cerrar'); mesa.cierra();
});

test('tras reiniciar, vale la respuesta que se envió sin conexión; y no se espera sin fin', async () => {
  const s = aMedias(); const { mesa } = abre({ ...s, estadoModo: { respuestas: {} } }); enchufa(mesa, { papel: 'pantalla' });
  const a = enchufa(mesa, { papel: 'movil', testigo: 'TESTIGO-a' }); a.manda('accion', { opcion: 2, numero: 1 }); await espera(60);
  assert.ok(a.v?.juego?.tipo === 'todos' && a.v.juego.mia === 2); assert.equal(a.v.fase, 'abrir');
  await espera(8200); assert.notEqual(a.v?.fase, 'abrir', 'quien no vuelve deja de contar'); mesa.cierra();
});

test('un corte breve no da por ausente a nadie; uno largo, sí', async () => {
  const { mesa } = abre(aMedias()); enchufa(mesa, { papel: 'pantalla' });
  const a = enchufa(mesa, { papel: 'movil', testigo: 'TESTIGO-a' }); const b = enchufa(mesa, { papel: 'movil', testigo: 'TESTIGO-b' }); await espera(100);
  b.corta(); await espera(1200); assert.equal(a.v?.fase, 'abrir', 'espera a quien se ha cortado');
  const b2 = enchufa(mesa, { papel: 'movil', testigo: 'TESTIGO-b' }); await espera(2300); assert.equal(a.v?.fase, 'abrir'); assert.ok(a.v?.jugadores.every((j) => j.conectado));
  b2.corta(); await espera(3200); assert.notEqual(a.v?.fase, 'abrir', 'al rato, sigue sin él'); mesa.cierra();
});

test('una acción repetida o de otra pregunta no cuenta', async () => {
  const { mesa, ultima } = abre(aMedias()); enchufa(mesa, { papel: 'pantalla' });
  enchufa(mesa, { papel: 'movil', testigo: 'TESTIGO-a' }); const b = enchufa(mesa, { papel: 'movil', testigo: 'TESTIGO-b' }); await espera(100);
  b.manda('accion', { opcion: 1, numero: 99 }); await espera(40); assert.equal(b.v?.fase, 'abrir', 'es de otra pregunta');
  b.manda('empezar'); b.manda('ajustes', { segundos: 60 }); b.manda('sumar', { quien: 'b', puntos: 5000 }); await espera(40);
  assert.equal(ultima()?.ajustes.segundos, 15, 'quien no lleva el mando no manda'); assert.equal(ultima()?.libro.length, 0); mesa.cierra();
});

test('solo quien presenta da puntos, y con tope', async () => {
  const { mesa, ultima } = abre(null); const tele = enchufa(mesa, { papel: 'pantalla' }); await espera(30);
  const entra = async (nombre: string): Promise<Mando> => { const c = enchufa(mesa, { papel: 'movil' }); c.manda('entrar', { nombre, codigo: tele.v?.codigo, color: 0, figura: 0 }); await espera(30); return c; };
  const a = await entra('Ana'); const b = await entra('Luis'); const luis = b.v?.yo;
  a.manda('presentar', { si: true }); a.manda('empezar'); await espera(40); assert.equal(a.v?.fase, 'presentacion');
  a.manda('sumar', { quien: luis, puntos: 200 }); a.manda('sumar', { quien: luis, puntos: 50_000 }); a.manda('sumar', { quien: luis, puntos: 0.5 }); await espera(40);
  assert.deepEqual(ultima()?.libro.map((x) => x.puntos), [200]);
  a.manda('gesto'); a.manda('gesto'); await espera(20); assert.equal(tele.textos.filter((t) => t.includes('"gesto"')).length, 1, 'los saludos tienen freno'); mesa.cierra();
});
