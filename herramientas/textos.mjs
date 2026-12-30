/** Todo lo que el juego puede leer en voz alta. Lo usan la compilación (para avisar de lo que falta) y `genera_voz.py`. */
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const PAQUETES = ['base', 'banderas', 'cifras'];
export const preguntas = () => PAQUETES.flatMap((p) => JSON.parse(readFileSync(`paquetes/${p}.json`, 'utf8')));

export const textos = async () => {
  const r = await build({ stdin: { contents: `export { FRASES } from './src/dominio/lectura.ts'; export { modos } from './src/modos/indice.ts';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', logLevel: 'warning' });
  const { FRASES, modos } = await import(`data:text/javascript;base64,${Buffer.from(r.outputFiles[0].contents).toString('base64')}`);
  return [...new Set([...Object.values(FRASES), ...Object.values(modos).map((m) => m.voz), ...preguntas().flatMap((p) => [p.texto, ...(p.opciones ?? []), p.explicacion])])].filter(Boolean);
};
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(await textos()));
