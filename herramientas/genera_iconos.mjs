/** Iconos y capturas de la app instalable, a partir de `publico/icono.svg` y de `docs/capturas`. Uso: node herramientas/genera_iconos.mjs (hace falta Edge o Chrome). */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const RUTAS = [process.env.CHROMIUM ?? '', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
const ruta = RUTAS.find((r) => r && existsSync(r));
const nav = await chromium.launch(ruta ? { executablePath: ruta } : {});
const svg = readFileSync('publico/icono.svg', 'utf8');
/* Android recorta el icono a su manera y el iPhone redondea las esquinas: esos van a sangre. */
const lleno = svg.replace('rx="22"', '');
for (const [nombre, lado, dibujo] of [['icono-192', 192, svg], ['icono-512', 512, svg], ['icono-recortable', 512, lleno], ['icono-180', 180, lleno]]) {
  const p = await nav.newPage({ viewport: { width: lado, height: lado } });
  await p.setContent(`<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>${dibujo}`);
  writeFileSync(`paginas/${nombre}.png`, await p.screenshot({ omitBackground: true }));
  await p.close();
}
await nav.close();
