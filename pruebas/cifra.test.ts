import assert from 'node:assert/strict';
import { pbkdf2Sync } from 'node:crypto';
import { test } from 'node:test';
import { creaCifra } from '../src/pages/cifra.ts';
import { pbkdf2 } from '../src/web/pbkdf2.ts';

const b = (s: string): Uint8Array => new TextEncoder().encode(s);
const hex = (x: Uint8Array): string => Buffer.from(x).toString('hex');

test('el PBKDF2 propio da lo mismo que el de serie', async () => {
  for (const [clave, sal, n, largo] of [['ABCDEF', 'pulsa/sala/v1', 120_000, 48], ['password', 'salt', 1, 32], ['password', 'salt', 2, 20], ['', 'sal', 777, 64], ['x'.repeat(64), 's'.repeat(51), 501, 33]] as const) {
    assert.equal(hex(await pbkdf2(b(clave), b(sal), n, largo)), pbkdf2Sync(clave, sal, n, largo, 'sha256').toString('hex'), `${clave} ${n}`);
  }
  await assert.rejects(pbkdf2(b('x'.repeat(65)), b('s'), 1, 32));
});

test('una tele sin PBKDF2 se entiende con un móvil que sí lo tiene', async () => {
  const movil = await creaCifra('KTWMRF');
  const real = crypto.subtle.importKey.bind(crypto.subtle);
  const sin = (...a: Parameters<typeof real>): Promise<CryptoKey> => ((a[2] as { name?: string }).name === 'PBKDF2' ? Promise.reject(new Error('NotSupportedError')) : real(...a));
  Object.defineProperty(crypto.subtle, 'importKey', { value: sin, configurable: true });
  try {
    const tele = await creaCifra('KTWMRF');
    assert.equal(tele.sala, movil.sala);
    assert.deepEqual(await tele.abre(await movil.cierra({ hola: 'ñandú' })), { hola: 'ñandú' });
    assert.deepEqual(await movil.abre(await tele.cierra([1, 2])), [1, 2]);
  } finally { Reflect.deleteProperty(crypto.subtle, 'importKey'); }
  await assert.rejects(creaCifra('OTRASA').then(async (o) => o.abre(await movil.cierra(1))));
});
