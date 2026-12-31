/** Acelerar y frenar la voz sin cambiarle el tono. Uso: npm test */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { estira } from '../src/pantalla/estira.ts';

const HZ = 44_100;
/** Frecuencia dominante, contando los pasos por cero hacia arriba en la parte central. */
const tono = (x: Float32Array): number => { let n = 0; const [a, b] = [Math.floor(x.length * 0.2), Math.floor(x.length * 0.8)]; for (let i = a + 1; i < b; i++) if ((x[i - 1] ?? 0) < 0 && (x[i] ?? 0) >= 0) n++; return (n * HZ) / (b - a); };
const fuerza = (x: Float32Array): number => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);

test('cambia la duración y respeta el tono y el volumen', () => {
  for (const f of [110, 180, 240]) for (const v of [0.82, 0.91, 1.18, 1.41, 1.7]) {
    const x = Float32Array.from({ length: HZ * 2 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * f * i) / HZ));
    const y = estira(x, v, HZ);
    assert.equal(y.length, Math.floor(x.length / v)); assert.ok(Math.abs(tono(y) - f) < f * 0.03, `${f} Hz a ${v}: ${tono(y).toFixed(1)}`); assert.ok(Math.abs(fuerza(y) / fuerza(x) - 1) < 0.12, `volumen ${fuerza(y) / fuerza(x)}`);
    assert.ok(y.every((n) => Number.isFinite(n) && Math.abs(n) <= 0.75));
  }
});

test('ni lo muy corto ni lo vacío rompen nada, y va deprisa', () => {
  assert.equal(estira(new Float32Array(0), 1.35, HZ).length, 0); assert.equal(estira(new Float32Array(100), 1.7, HZ).length, 58);
  const largo = Float32Array.from({ length: HZ * 6 }, (_, i) => Math.sin(i / 40) * Math.sin(i / 9000)); const t = performance.now(); estira(largo, 1.35, HZ); assert.ok(performance.now() - t < 400, 'una tele es unas diez veces más lenta que este ordenador');
});
