/** Canciones guardadas en este mismo aparato, para la versión web: no salen de él. */
import type { Cancion } from '../pantalla/musica.ts';

const BASE = 'pulsa.canciones';
const CAJON = 'canciones';
export const MAX_CANCION = 40 * 1024 * 1024;
export const MAX_CANCIONES = 60;
export const ACEPTA = 'audio/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac';
const ES_AUDIO = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac)$/i;
export const esCancion = (f: File): boolean => f.size > 0 && f.size <= MAX_CANCION && (f.type.indexOf('audio/') === 0 || ES_AUDIO.test(f.name));
export const sinApellido = (nombre: string): string => nombre.replace(/\.\w{2,4}$/, '').replace(/_/g, ' ').trim().slice(0, 80);

const abre = (): Promise<IDBDatabase> => new Promise((si, no) => {
  if (!('indexedDB' in window) || !window.indexedDB) return no(new Error('sin memoria'));
  const p = indexedDB.open(BASE, 1);
  p.onupgradeneeded = () => { p.result.createObjectStore(CAJON, { keyPath: 'id' }); };
  p.onsuccess = () => si(p.result);
  p.onerror = () => no(p.error ?? new Error('sin memoria'));
});
type Guardada = { readonly id: string; readonly nombre: string; readonly archivo: Blob };
const haz = <R>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<R>): Promise<R> => abre().then((b) => new Promise<R>((si, no) => {
  const t = b.transaction(CAJON, modo);
  const p = f(t.objectStore(CAJON));
  t.oncomplete = () => { b.close(); si(p.result); };
  t.onerror = t.onabort = () => { b.close(); no(t.error ?? new Error('no cabe')); };
}));

const claves = (): Promise<readonly string[]> => haz('readonly', (s) => s.getAllKeys()).then((ks) => ks.map(String));
/** El nombre va dentro de la clave, para hacer la lista sin cargar en memoria todas las canciones. */
const nombreDe = (id: string): string => id.slice(id.indexOf('|') + 1);
export const cancionesDeAqui = (): Promise<readonly Cancion[]> => claves().then((ids) => {
  let anterior = '';
  return ids.map((id): Cancion => ({ id, nombre: nombreDe(id), abre: () => haz<Guardada>('readonly', (s) => s.get(id) as IDBRequest<Guardada>).then((g) => {
    /* Solo hay una abierta a la vez: las demás no ocupan sitio. */
    if (anterior) URL.revokeObjectURL(anterior);
    return (anterior = URL.createObjectURL(g.archivo));
  }) }));
}, () => []);
/** Devuelve cuántas se han guardado. */
export const guardaAqui = async (archivos: readonly File[]): Promise<number> => {
  const hay = await claves().catch((): readonly string[] => []);
  let n = 0;
  for (const f of archivos.filter(esCancion).slice(0, Math.max(0, MAX_CANCIONES - hay.length))) {
    const g: Guardada = { id: `${f.size}-${f.lastModified}|${sinApellido(f.name)}`, nombre: sinApellido(f.name), archivo: f };
    try { await haz('readwrite', (s) => s.put(g)); n += 1; } catch { break; }
  }
  return n;
};
export const quitaDeAqui = (id: string): Promise<void> => haz('readwrite', (s) => s.delete(id)).then(() => undefined, () => undefined);
