/** A cada navegador, su guía de instalación. Uso: npm test */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { GUIAS, casoDe } from '../src/web/instala.ts';
import type { Caso } from '../src/web/instala.ts';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko)';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)';
const CASOS: readonly (readonly [string, number, Caso])[] = [
  [`${IPHONE} Version/26.1 Mobile/15E148 Safari/604.1`, 5, 'safari-nuevo'], [`${IPHONE} Version/18.6 Mobile/15E148 Safari/604.1`, 5, 'safari'],
  [`${MAC} Version/26.0 Safari/605.1.15`, 5, 'safari-nuevo'], [`${MAC} Version/26.0 Safari/605.1.15`, 0, 'mac'],
  [`${IPHONE} CriOS/140.0.0.0 Mobile/15E148 Safari/604.1`, 5, 'iphone-otro'], [`${IPHONE} FxiOS/140.0 Mobile/15E148 Safari/605.1.15`, 5, 'iphone-otro'],
  [`${IPHONE} Mobile/15E148 Instagram 350.0.0.0`, 5, 'incrustado-iphone'], [`${IPHONE} Mobile/15E148`, 5, 'incrustado-iphone'],
  [`${ANDROID} Chrome/140.0.0.0 Mobile Safari/537.36`, 5, 'android'], [`${ANDROID} SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36`, 5, 'samsung'],
  ['Mozilla/5.0 (Android 14; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0', 5, 'firefox-android'], [`${ANDROID.replace('Pixel 8', 'Pixel 8; wv')} Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36`, 5, 'incrustado-android'],
  [`${WIN} Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0`, 0, 'ordenador'], [`${WIN} Chrome/140.0.0.0 Safari/537.36`, 10, 'ordenador'], [`${MAC.replace('605.1.15', '537.36')} Chrome/140.0.0.0 Safari/537.36`, 0, 'ordenador'],
  ['Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0', 0, 'firefox'],
];
test('reconoce el navegador, y si ya está instalada no enseña nada', () => {
  for (const [ua, dedos, caso] of CASOS) { assert.equal(casoDe({ ua, dedos, suelta: false }), caso, ua); assert.equal(casoDe({ ua, dedos, suelta: true }), 'puesta'); }
  assert.deepEqual([...new Set(CASOS.map((c) => c[2]))].sort(), Object.keys(GUIAS).sort(), 'todas las guías están probadas');
});
test('el manifiesto apunta a archivos que existen y tienen el tamaño que dice', () => {
  const m = JSON.parse(readFileSync('paginas/manifest.webmanifest', 'utf8')) as { icons: { src: string; sizes: string }[]; screenshots: { src: string }[]; shortcuts: { url: string }[] };
  for (const i of m.icons) { const b = readFileSync(`paginas/${i.src}`); assert.equal(`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`, i.sizes, i.src); }
  for (const s of [...m.screenshots.map((x) => x.src), ...m.shortcuts.map((x) => x.url.split('#')[0] ?? '')]) assert.ok(readFileSync(`paginas/${s}`).length > 0, s);
});
