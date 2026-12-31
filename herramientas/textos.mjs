/** Todo lo que el juego puede leer en voz alta. Lo usan la compilación (para avisar de lo que falta) y `genera_voz.py`: `node herramientas/textos.mjs [--enciclopedia]`. */
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Los tres primeros están grabados enteros y a los cuatro ritmos. */
const FIJOS = ['base', 'banderas', 'cifras'];
const lee = (p) => JSON.parse(readFileSync(`paquetes/${p}.json`, 'utf8'));
export const preguntas = () => [...FIJOS, 'enciclopedia'].flatMap(lee);

export const textos = async () => {
  const r = await build({ stdin: { contents: `export { FRASES, cambiamos } from './src/dominio/lectura.ts'; export { modos } from './src/modos/indice.ts';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', logLevel: 'warning' });
  const { FRASES, cambiamos, modos } = await import(`data:text/javascript;base64,${Buffer.from(r.outputFiles[0].contents).toString('base64')}`);
  return [...new Set([...Object.values(FRASES), ...Object.values(modos).flatMap((m) => [m.voz, cambiamos(m.nombre)]), ...FIJOS.flatMap(lee).flatMap((p) => [p.texto, ...(p.opciones ?? []), p.explicacion])])].filter(Boolean);
};
/** Las de la enciclopedia van aparte, en un tomo por tema: solo la pregunta y las respuestas. Lo que ya está grabado en las otras no se repite. */
export const deEnciclopedia = async () => {
  const ya = new Set(await textos());
  const tomos = {};
  for (const p of lee('enciclopedia')) for (const t of [p.texto, ...(p.opciones ?? [])]) if (!ya.has(t)) {
    ya.add(t);
    (tomos[`e-${p.tema.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, '-')}`] ??= []).push(t);
  }
  return tomos;
};
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(process.argv.includes('--enciclopedia') ? await deEnciclopedia() : await textos()));
