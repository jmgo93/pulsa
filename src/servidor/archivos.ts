import { copyFileSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { restaura } from '../dominio/motor.ts';
import type { Pregunta, Sala } from '../dominio/tipos.ts';
import { esObjeto, leePreguntas } from '../dominio/validar.ts';
import type { Almacen } from '../mesa/mesa.ts';
import { RITMOS, SIN_VOCES } from '../mesa/voces.ts';
import type { Indices } from '../mesa/voces.ts';
import type { Sitio } from '../web/conexion.ts';

const json = (ruta: string): unknown => JSON.parse(readFileSync(ruta, 'utf8').replace(/^\uFEFF/, '')) as unknown;
/** Escribe aparte y renombra: un corte de luz no deja el archivo a medias. */
const escribe = (ruta: string, x: unknown): void => {
  writeFileSync(`${ruta}.tmp`, JSON.stringify(x));
  renameSync(`${ruta}.tmp`, ruta);
};

/** Los tomos se quedan en el disco: juntos pesan demasiado para tenerlos en memoria. De cada uno se lee solo la frase que toca. */
export const cargaVoz = (carpeta: string): { readonly indice: Indices; readonly lee: (s: Sitio) => Buffer | null } => {
  const lee1 = <T>(f: string, nada: T): T => (existsSync(join(carpeta, f)) ? json(join(carpeta, f)) as T : nada);
  const indice: Indices = { fijas: lee1('indice.json', SIN_VOCES.fijas), ...lee1<Omit<Indices, 'fijas'>>('enciclopedia.json', { tomos: [], textos: {} }) };
  const abiertos = new Map([...RITMOS.map((r) => [r, `${r}.bin`] as const), ...indice.tomos.map((t) => [t, `${t}.mp3`] as const)].filter(([, f]) => existsSync(join(carpeta, f))).map(([t, f]) => [t as string, openSync(join(carpeta, f), 'r')] as const));
  return {
    indice,
    lee: (s) => {
      const de = abiertos.get(s.tomo);
      if (de === undefined) return null;
      const b = Buffer.alloc(s.hasta - s.desde);
      return readSync(de, b, 0, b.length, s.desde) === b.length ? b : null;
    },
  };
};

type Leidas = { readonly buenas: readonly Pregunta[]; readonly errores: readonly string[] };
const lee = (ruta: string, nombre: string, propia: boolean): Leidas => {
  try {
    return leePreguntas(json(ruta), nombre, propia);
  } catch {
    return { buenas: [], errores: [`${nombre}: no es un JSON válido`] };
  }
};
/** Los paquetes que trae el juego; cualquier otro archivo de la carpeta es de la casa. */
const DE_SERIE = ['base.json', 'banderas.json', 'cifras.json', 'enciclopedia.json'];
export const cargaPaquetes = (carpeta: string): Leidas => {
  const leidos = readdirSync(carpeta).filter((f) => f.endsWith('.json')).map((f) => lee(join(carpeta, f), f, !DE_SERIE.includes(f)));
  return { buenas: leidos.flatMap((l) => l.buenas), errores: leidos.flatMap((l) => l.errores) };
};

/** Preguntas del editor. Viven en `datos`, para que actualizar el juego no las pise. */
export type Propias = { readonly texto: () => string; readonly buenas: () => readonly Pregunta[]; readonly guarda: (x: unknown) => readonly string[] };
export const creaPropias = (carpeta: string): Propias => {
  const ruta = join(carpeta, 'mis-preguntas.json');
  mkdirSync(carpeta, { recursive: true });
  let crudo: unknown = [];
  let buenas: readonly Pregunta[] = [];
  if (existsSync(ruta)) {
    try {
      const x = json(ruta);
      if (!Array.isArray(x)) throw new Error('no es una lista');
      crudo = x; buenas = leePreguntas(x, 'mis-preguntas', true).buenas;
    } catch {
      /* Puede ser una coma de más al retocarlo a mano: se aparta una copia antes de que el editor escriba encima. */
      const copia = join(carpeta, `mis-preguntas-sin-leer-${Date.now()}.json`);
      copyFileSync(ruta, copia);
      console.warn(`  Aviso · mis-preguntas.json no se puede leer. Hay una copia en ${copia}`);
    }
  }
  return {
    texto: () => JSON.stringify(crudo),
    buenas: () => buenas,
    guarda: (x) => {
      const r = leePreguntas(x, 'mis-preguntas', true);
      if (!Array.isArray(x)) return r.errores;
      escribe(ruta, x);
      crudo = x;
      buenas = r.buenas;
      return r.errores;
    },
  };
};

const VERSION = 1;

export const almacen = (carpeta: string): Almacen => {
  const ruta = join(carpeta, 'partida.json');
  mkdirSync(carpeta, { recursive: true });
  /* En Windows no se puede renombrar encima de un archivo que otro programa (un antivirus, una copia) está leyendo. */
  let pendiente: ReturnType<typeof setTimeout> | null = null;
  const intenta = (x: unknown, quedan: number): void => {
    if (pendiente) clearTimeout(pendiente);
    pendiente = null;
    try {
      escribe(ruta, x);
    } catch (e) {
      if (quedan > 0) pendiente = setTimeout(() => intenta(x, quedan - 1), 40);
      else console.error('No se ha podido guardar la partida:', e instanceof Error ? e.message : e);
    }
  };
  return {
    lee: () => {
      try {
        const x = json(ruta);
        return esObjeto(x) && x.version === VERSION && typeof x.hora === 'number' && esObjeto(x.sala) ? { sala: restaura(x.sala as Partial<Sala>), hora: x.hora } : null;
      } catch {
        return null;
      }
    },
    guarda: (sala, hora) => intenta({ version: VERSION, hora, sala }, 25),
  };
};
