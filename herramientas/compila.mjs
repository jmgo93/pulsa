/** Compila las dos versiones: `publico` + `programa` (servidor en casa) y `sitio` (GitHub Pages). */
import { createHash } from 'node:crypto';
import { transform as swc } from '@swc/core';
import { build, transform } from 'esbuild';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { paginaCreditos } from './creditos.mjs';
import { deEnciclopedia, preguntas, textos } from './textos.mjs';

const f = 'node_modules/@fontsource/';
/* El .woff es la misma letra en el formato de antes: Chromium 38 dice que entiende woff2, pero es un borrador anterior. Está convertida una vez, con fontTools. */
copyFileSync(`${f}bowlby-one/files/bowlby-one-latin-400-normal.woff2`, 'publico/bowlby.woff2');
for (const p of [600, 800]) copyFileSync(`${f}figtree/files/figtree-latin-${p}-normal.woff2`, `publico/figtree-${p}.woff2`);
rmSync('sitio', { recursive: true, force: true });
mkdirSync('sitio');

const base = { bundle: true, minify: true, legalComments: 'none', external: ['*.woff2', '*.woff'], logLevel: 'warning' };
/**
 * La tele puede ser de 2016. TypeScript y esbuild ya no escriben JavaScript tan antiguo: esbuild junta el código, SWC lo traduce a ES5
 * y esbuild lo encoge. En los estilos, las variables de `:root` nunca cambian, así que se ponen los valores.
 */
const jsTele = async (entrada, salida) => {
  const { outputFiles } = await build({ ...base, minify: false, write: false, format: 'iife', target: 'es2022', entryPoints: [entrada], outfile: salida });
  const { code } = await swc(outputFiles[0].text, { isModule: false, swcrc: false, configFile: false, jsc: { target: 'es5', parser: { syntax: 'ecmascript' } } });
  writeFileSync(salida, (await transform(code, { minify: true, target: 'es5', legalComments: 'none' })).code);
};
const cssTele = async (entrada, salida) => {
  const { outputFiles } = await build({ ...base, write: false, target: 'chrome38', entryPoints: [entrada], outfile: salida });
  const texto = outputFiles[0].text;
  const valores = Object.fromEntries([...(/:root\{([^}]*)\}/.exec(texto)?.[1] ?? '').matchAll(/(--[\w-]+):([^;]+)/g)].map((m) => [m[1], m[2]]));
  writeFileSync(salida, texto.replace(/var\((--[\w-]+)\)/g, (v, n) => valores[n] ?? v));
};
const MOVIL = ['chrome80', 'safari14.1'];
const js = (entrada, salida, target) => build({ ...base, format: 'iife', target, entryPoints: [entrada], outfile: salida });
const css = (entrada, salida, target) => build({ ...base, target, entryPoints: [entrada], outfile: salida });
await Promise.all([
  jsTele('src/pantalla/local.ts', 'publico/pantalla.js'), cssTele('src/pantalla/estilo.css', 'publico/pantalla.css'),
  js('src/web/local.ts', 'publico/movil.js', MOVIL), css('src/web/estilo.css', 'publico/movil.css', MOVIL),
  js('src/editor/local.ts', 'publico/editor.js', MOVIL), css('src/editor/estilo.css', 'publico/editor.css', MOVIL),
  jsTele('src/pages/pantalla.ts', 'sitio/pantalla.js'), js('src/pages/movil.ts', 'sitio/movil.js', MOVIL), js('src/pages/editor.ts', 'sitio/editor.js', MOVIL),
  js('src/pages/lleva.ts', 'sitio/lleva.js', MOVIL), css('src/pages/lleva.css', 'sitio/lleva.css', MOVIL), jsTele('src/pages/tele.ts', 'sitio/tele.js'),
  jsTele('src/pages/inicio.ts', 'sitio/inicio.js'), cssTele('src/pages/inicio.css', 'sitio/inicio.css'),
  build({ ...base, external: [], minify: false, entryPoints: ['src/servidor/principal.ts'], outfile: 'programa/servidor.mjs', format: 'esm', platform: 'node', target: 'node20', banner: { js: "import{createRequire}from'node:module';const require=createRequire(import.meta.url);" } }),
]);
for (const a of readdirSync('paginas')) copyFileSync(`paginas/${a}`, `sitio/${a}`);
for (const a of readdirSync('publico').filter((x) => /\.(css|woff2?|mp4|webm|svg)$/.test(x))) copyFileSync(`publico/${a}`, `sitio/${a}`);
writeFileSync('sitio/preguntas.json', JSON.stringify(preguntas()));
for (const a of ['sitio', 'publico']) writeFileSync(`${a}/fotos.html`, paginaCreditos(preguntas()));
writeFileSync('sitio/.nojekyll', '');

/* Las voces van en un tomo por ritmo, y las de la enciclopedia, en uno por tema. Lo que no esté grabado lo lee el navegador, si puede. */
const indice = existsSync('voz/indice.json') ? JSON.parse(readFileSync('voz/indice.json', 'utf8')) : {};
for (const a of existsSync('voz') ? readdirSync('voz') : []) copyFileSync(`voz/${a}`, a === 'indice.json' ? 'sitio/voz.json' : `sitio/voz-${a}`);
const mas = existsSync('voz/enciclopedia.json') ? JSON.parse(readFileSync('voz/enciclopedia.json', 'utf8')).textos : {};
const faltan = [...(await textos()).filter((t) => !indice[t]), ...Object.values(await deEnciclopedia()).flat().filter((t) => !mas[t])];
if (faltan.length) {
  console.warn(`Sin voz grabada: ${faltan.length} textos (por ejemplo, «${faltan[0]}»). Grábalos con herramientas/genera_voz.py`);
  if (process.argv.includes('--estricto')) process.exit(1);
}
/* La app instalada guarda lo que funciona sin la tele. La versión cambia sola si cambia cualquiera de estos archivos. */
const DE_APP = ['index.html', 'inicio.css', 'inicio.js', 'movil.html', 'movil.css', 'movil.js', 'config.js', 'editor.html', 'editor.css', 'editor.js', 'bowlby.woff2', 'figtree-600.woff2', 'figtree-800.woff2', 'icono.svg', 'icono-192.png', 'manifest.webmanifest'];
const version = createHash('sha256').update(DE_APP.map((a) => readFileSync(`sitio/${a}`).toString('base64')).join('|')).digest('hex').slice(0, 12);
await build({ ...base, format: 'iife', target: MOVIL, entryPoints: ['src/pages/sw.ts'], outfile: 'sitio/sw.js', define: { ARCHIVOS: JSON.stringify(['./', ...DE_APP]), VERSION: JSON.stringify(version) } });
const archivos = readdirSync('sitio');
if (archivos.length > 95) throw new Error('GitHub no admite más de 100 archivos en una subida desde el navegador.');
console.log(`Compilado. sitio: ${archivos.length} archivos, ${(archivos.reduce((s, a) => s + statSync(`sitio/${a}`).size, 0) / 1e6).toFixed(1)} MB`);
