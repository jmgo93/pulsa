import assert from 'node:assert/strict';
import { closeSync, mkdtempSync, openSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { salaNueva } from '../src/dominio/motor.ts';
import { almacen, cargaPaquetes, creaPropias } from '../src/servidor/archivos.ts';

test('guardar: aguanta que otro programa tenga abierto el archivo, y vuelve a leerse entero', async () => {
  const d = mkdtempSync(join(tmpdir(), 'pulsa-')); const a = almacen(d);
  a.guarda(salaNueva('UNO1'), 1);
  const f = openSync(join(d, 'partida.json'), 'r');
  a.guarda(salaNueva('DOS2'), 2);
  setTimeout(() => closeSync(f), 200);
  await new Promise((r) => setTimeout(r, 600));
  assert.equal(a.lee()?.sala.codigo, 'DOS2'); assert.equal(a.lee()?.hora, 2);
  writeFileSync(join(d, 'partida.json'), '{"version":1,"ho'); assert.equal(a.lee(), null, 'un archivo roto no impide arrancar');
});

test('preguntas propias: se guardan, avisan de las malas y sobreviven a un archivo roto', () => {
  const d = mkdtempSync(join(tmpdir(), 'pulsa-')); const p = creaPropias(d);
  assert.equal(p.guarda([{ texto: '¿?', opciones: ['a', 'b', 'c', 'd'] }, { texto: 'mala' }]).length, 1);
  assert.equal(p.buenas().length, 1); assert.equal(p.buenas()[0]?.propia, true); assert.equal(creaPropias(d).buenas().length, 1);
  assert.equal(p.guarda({ no: 'es una lista' }).length, 1); assert.equal(p.buenas().length, 1, 'lo que no es una lista no borra nada');
  writeFileSync(join(d, 'mis-preguntas.json'), '[{'); assert.equal(creaPropias(d).buenas().length, 0);
  assert.equal(readdirSync(d).filter((f) => f.startsWith('mis-preguntas-sin-leer')).length, 1, 'deja una copia aparte');
  assert.equal(readFileSync(join(d, 'mis-preguntas.json'), 'utf8'), '[{', 'ni toca el archivo');
  const otra = mkdtempSync(join(tmpdir(), 'pulsa-')); writeFileSync(join(otra, 'mis-preguntas.json'), '{"texto":"suelta"}');
  assert.equal(creaPropias(otra).texto(), '[]'); assert.equal(readdirSync(otra).length, 2, 'lo que no es una lista también se aparta');
});

test('un paquete de la casa en la carpeta cuenta como propio', () => {
  const d = mkdtempSync(join(tmpdir(), 'pulsa-')); writeFileSync(join(d, 'casa.json'), '\uFEFF[{"texto":"¿?","opciones":["a","b","c","d"]}]'); writeFileSync(join(d, 'roto.json'), '{');
  const r = cargaPaquetes(d); assert.equal(r.buenas[0]?.propia, true); assert.deepEqual(r.errores, ['roto.json: no es un JSON válido']);
});
