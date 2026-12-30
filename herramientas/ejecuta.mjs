/** Ejecuta archivos TypeScript con cualquier Node, a la vez si son varios: `node herramientas/ejecuta.mjs pruebas/x.ts [pruebas/y.ts…]`. */
import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import { basename } from 'node:path';

const entradas = process.argv.slice(2);
const DESTINO = 'node_modules/.cache/pulsa';
await build({ entryPoints: entradas, outdir: DESTINO, outbase: 'pruebas', outExtension: { '.js': '.mjs' }, bundle: true, format: 'esm', platform: 'node', target: 'node20', packages: 'external', sourcemap: 'inline', logLevel: 'warning' });
const lanza = (entrada) => new Promise((fin) => {
  const solo = entradas.length === 1;
  const hijo = spawn(process.execPath, ['--enable-source-maps', `${DESTINO}/${basename(entrada, '.ts')}.mjs`], { stdio: solo ? 'inherit' : ['ignore', 'pipe', 'pipe'] });
  let salida = '';
  hijo.stdout?.on('data', (b) => { salida += b; });
  hijo.stderr?.on('data', (b) => { salida += b; });
  hijo.on('close', (codigo) => {
    /* Si va bien, basta con una línea; si no, hace falta todo. */
    if (!solo) console.log(codigo === 0 ? `BIEN  ${entrada}  ${/^# pass (\d+)/m.exec(salida)?.[1] ?? /BIEN · (.+)/.exec(salida)?.[1] ?? ''}` : `MAL   ${entrada}\n${salida}`);
    fin(codigo ?? 1);
  });
});
const codigos = await Promise.all(entradas.map(lanza));
process.exit(codigos.some((c) => c !== 0) ? 1 : 0);
