import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { salaNueva } from '../dominio/motor.ts';
import type { Almacen } from '../mesa/mesa.ts';
import type { Fonoteca, Pregunta, Sala } from '../dominio/tipos.ts';
import { esObjeto, leePreguntas } from '../dominio/validar.ts';

const json = (ruta: string): unknown => JSON.parse(readFileSync(ruta, 'utf8').replace(/^\uFEFF/, '')) as unknown;

export const cargaVoz = (carpeta: string): Fonoteca => {
  const ruta = join(carpeta, 'indice.json');
  const indice = existsSync(ruta) ? json(ruta) : {};
  return (texto, ritmo) => {
    const h = createHash('sha1').update(texto).digest('hex').slice(0, 16);
    const e = esObjeto(indice) ? indice[h] : null;
    const ms = esObjeto(e) ? e[ritmo] : null;
    return typeof ms === 'number' ? { archivo: `${h}.${ritmo}.mp3`, ms } : null;
  };
};

export const cargaPreguntas = (carpeta: string): { readonly banco: readonly Pregunta[]; readonly errores: readonly string[] } => {
  const leidos = readdirSync(carpeta)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      try {
        return leePreguntas(json(join(carpeta, f)), f);
      } catch {
        return { buenas: [], errores: [`${f}: no es un JSON válido`] };
      }
    });
  return { banco: leidos.flatMap((l) => l.buenas), errores: leidos.flatMap((l) => l.errores) };
};

const VERSION = 1;

export const almacen = (carpeta: string): Almacen => {
  const ruta = join(carpeta, 'partida.json');
  mkdirSync(carpeta, { recursive: true });
  return {
    lee: () => {
      try {
        const x = json(ruta);
        if (!esObjeto(x) || x.version !== VERSION || typeof x.hora !== 'number' || !esObjeto(x.sala)) return null;
        return { sala: { ...salaNueva(''), ...(x.sala as Partial<Sala>) }, hora: x.hora };
      } catch {
        return null;
      }
    },
    /** Escribe aparte y renombra: un corte de luz no deja el archivo a medias. */
    guarda: (sala, hora) => {
      try {
        writeFileSync(`${ruta}.tmp`, JSON.stringify({ version: VERSION, hora, sala }));
        renameSync(`${ruta}.tmp`, ruta);
      } catch (e) {
        console.error('No se ha podido guardar la partida:', e instanceof Error ? e.message : e);
      }
    },
  };
};
