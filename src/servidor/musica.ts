/** Las canciones de la casa: archivos en `datos/musica`. Se copian a mano o se mandan desde el móvil que lleva el mando. */
import { createReadStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join } from 'node:path';

const TIPOS: Readonly<Record<string, string>> = { '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav', '.flac': 'audio/flac' };
const MAX_BYTES = 40 * 1024 * 1024;
const MAX_CUANTAS = 200;
/** Por cómo empieza el archivo: el apellido lo puede poner cualquiera. */
const suena = (b: Buffer): boolean => {
  const t = b.toString('latin1', 0, 12);
  return t.startsWith('ID3') || t.startsWith('OggS') || t.startsWith('fLaC') || (t.startsWith('RIFF') && t.slice(8) === 'WAVE') || t.slice(4, 8) === 'ftyp' || (b[0] === 0xff && ((b[1] ?? 0) & 0xe0) === 0xe0);
};
const limpio = (nombre: string): string => nombre.normalize('NFC').replace(/[^\p{L}\p{N} ()_,&'-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 70).trim();

export type Musica = {
  readonly lista: () => readonly { readonly id: string; readonly nombre: string }[];
  readonly sirve: (req: IncomingMessage, res: ServerResponse, id: string) => boolean;
  /** El nombre con el que se ha guardado, o el motivo por el que no. */
  readonly guarda: (nombre: string, cuerpo: Buffer) => { readonly id: string } | { readonly fallo: string };
  readonly quita: (id: string) => boolean;
  readonly maximo: number;
};
export const creaMusica = (datos: string): Musica => {
  const carpeta = join(datos, 'musica');
  /** Solo vale lo que está en la carpeta: ninguna ruta de fuera llega al disco. */
  const archivos = (): readonly string[] => (existsSync(carpeta) ? readdirSync(carpeta).filter((f) => TIPOS[extname(f).toLowerCase()]).sort((a, b) => a.localeCompare(b, 'es')).slice(0, MAX_CUANTAS) : []);
  const ruta = (id: string): string | null => (archivos().includes(id) ? join(carpeta, id) : null);
  return {
    maximo: MAX_BYTES,
    lista: () => archivos().map((id) => ({ id, nombre: id.slice(0, -extname(id).length) })),
    sirve: (req, res, id) => {
      const r = ruta(id);
      if (!r) return false;
      const total = statSync(r).size;
      const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
      const desde = m ? Number(m[1]) : 0;
      const hasta = m?.[2] ? Math.min(Number(m[2]), total - 1) : total - 1;
      if (desde > hasta) { res.writeHead(416, { 'content-range': `bytes */${total}` }).end(); return true; }
      res.writeHead(m ? 206 : 200, { 'content-type': TIPOS[extname(r).toLowerCase()] ?? 'audio/mpeg', 'content-length': hasta - desde + 1, 'accept-ranges': 'bytes', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...(m ? { 'content-range': `bytes ${desde}-${hasta}/${total}` } : {}) });
      if (req.method === 'HEAD') { res.end(); return true; }
      const s = createReadStream(r, { start: desde, end: hasta });
      s.on('error', () => res.destroy());
      res.on('close', () => s.destroy());
      s.pipe(res);
      return true;
    },
    guarda: (nombre, cuerpo) => {
      const ext = extname(nombre).toLowerCase();
      if (!TIPOS[ext] || !suena(cuerpo)) return { fallo: 'no es un archivo de música' };
      if (archivos().length >= MAX_CUANTAS) return { fallo: 'ya hay demasiadas' };
      const base = limpio(nombre.slice(0, -ext.length)) || 'cancion';
      /* CON, NUL y compañía no se pueden usar como nombre en Windows. */
      const seguro = /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(base) ? `_${base}` : base;
      const id = `${seguro}${ext}`;
      mkdirSync(carpeta, { recursive: true });
      try { writeFileSync(join(carpeta, `${id}.tmp`), cuerpo); renameSync(join(carpeta, `${id}.tmp`), join(carpeta, id)); } catch { return { fallo: 'no se ha podido guardar en el disco' }; }
      return { id };
    },
    quita: (id) => { const r = ruta(id); if (!r) return false; try { rmSync(r); return true; } catch { return false; } },
  };
};
