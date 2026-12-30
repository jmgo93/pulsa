/** Compila las dos versiones: `publico` + `programa` (servidor en casa) y `sitio` (GitHub Pages). */
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
const f = 'node_modules/@fontsource/';
copyFileSync(`${f}bowlby-one/files/bowlby-one-latin-400-normal.woff2`, 'publico/bowlby.woff2');
for (const p of [600, 800]) copyFileSync(`${f}figtree/files/figtree-latin-${p}-normal.woff2`, `publico/figtree-${p}.woff2`);
rmSync('sitio', { recursive: true, force: true });
mkdirSync('sitio');
const base = { bundle: true, minify: true, legalComments: 'none', external: ['*.woff2'], logLevel: 'warning' };
const tele = { ...base, format: 'iife', target: 'chrome66' };
const movil = { ...base, format: 'iife', target: ['chrome80', 'safari14.1'] };
const js = (o, e, s) => build({ ...o, entryPoints: [e], outfile: s });
const css = (e, s, target) => build({ ...base, entryPoints: [e], outfile: s, target });
await Promise.all([
  js(tele, 'src/pantalla/local.ts', 'publico/pantalla.js'), css('src/pantalla/estilo.css', 'publico/pantalla.css', 'chrome66'),
  js(movil, 'src/web/local.ts', 'publico/movil.js'), css('src/web/estilo.css', 'publico/movil.css', ['chrome80', 'safari14.1']),
  js(tele, 'src/pages/pantalla.ts', 'sitio/pantalla.js'), js(movil, 'src/pages/movil.ts', 'sitio/movil.js'),
  js(tele, 'src/pages/inicio.ts', 'sitio/inicio.js'), css('src/pages/inicio.css', 'sitio/inicio.css', 'chrome66'),
  build({ ...base, external: [], minify: false, entryPoints: ['src/servidor/principal.ts'], outfile: 'programa/servidor.mjs', format: 'esm', platform: 'node', target: 'node20', banner: { js: "import{createRequire}from'node:module';const require=createRequire(import.meta.url);" } }),
]);
for (const a of readdirSync('paginas')) copyFileSync(`paginas/${a}`, `sitio/${a}`);
for (const a of readdirSync('publico').filter((x) => /\.(css|woff2|mp4|webm|svg)$/.test(x))) copyFileSync(`publico/${a}`, `sitio/${a}`);
copyFileSync('paquetes/base.json', 'sitio/preguntas.json');
writeFileSync('sitio/.nojekyll', '');
/* 1.380 voces en 4 archivos: GitHub no admite tantos en una subida desde el navegador. */
const indice = JSON.parse(readFileSync('publico/voz/indice.json', 'utf8'));
const frases = [...readFileSync('src/dominio/lectura.ts', 'utf8').matchAll(/^\s+(?:bienvenida|correcta|podio|ultima): '(.+)',$/gm)].map((m) => m[1]);
for (const m of ['todos', 'pulsador']) frases.push(/^ {2}voz: '(.+)',$/m.exec(readFileSync(`src/modos/${m}.ts`, 'utf8'))[1]);
const textos = [...new Set([...frases, ...JSON.parse(readFileSync('paquetes/base.json', 'utf8')).flatMap((p) => [p.texto, ...p.opciones, p.explicacion])])];
const voz = {};
for (const r of ['lento', 'normal', 'rapido', 'ametralladora']) {
  const trozos = []; let en = 0;
  for (const t of textos) {
    const h = createHash('sha1').update(t).digest('hex').slice(0, 16);
    if (!indice[h]) throw new Error(`Falta la voz de: ${t}`);
    const b = readFileSync(`publico/voz/${h}.${r}.mp3`);
    (voz[t] ??= {})[r] = [en, b.length, indice[h][r]]; trozos.push(b); en += b.length;
  }
  writeFileSync(`sitio/voz-${r}.bin`, Buffer.concat(trozos));
}
writeFileSync('sitio/voz.json', JSON.stringify(voz));
