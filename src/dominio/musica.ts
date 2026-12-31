/** Enlaces de música: qué se admite y cómo se guarda. */

const VIDEO = /^[\w-]{11}$/;
const LISTA = /^[\w-]{10,64}$/;
const AUDIO = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac)$/i;
export type Youtube = { readonly video: string; readonly lista: string };

/** Los trozos de una dirección, sin `URL`: esto también corre en teles antiguas. */
const parte = (x: string): { readonly sitio: string; readonly ruta: string; readonly datos: Readonly<Record<string, string>> } | null => {
  const m = /^(?:https?:\/\/)?([a-z0-9-]+(?:\.[a-z0-9-]+)+)(\/[^?#\s]*)?(?:\?([^#\s]*))?(?:#\S*)?$/i.exec(x.trim());
  if (!m) return null;
  const datos: Record<string, string> = {};
  (m[3] ?? '').split('&').forEach((p) => { const i = p.indexOf('='); if (i > 0) datos[p.slice(0, i)] = p.slice(i + 1); });
  return { sitio: (m[1] ?? '').toLowerCase().replace(/^(www|m|music)\./, ''), ruta: m[2] ?? '/', datos };
};

export const youtubeDe = (enlace: string): Youtube | null => {
  const p = parte(enlace);
  if (!p || (p.sitio !== 'youtube.com' && p.sitio !== 'youtu.be' && p.sitio !== 'youtube-nocookie.com')) return null;
  const trozos = p.ruta.split('/').filter((x) => x);
  const crudo = p.sitio === 'youtu.be' ? (trozos[0] ?? '') : ['shorts', 'embed', 'live', 'v'].includes(trozos[0] ?? '') ? (trozos[1] ?? '') : (p.datos.v ?? '');
  const video = VIDEO.test(crudo) && crudo !== 'videoseries' ? crudo : '';
  const lista = LISTA.test(p.datos.list ?? '') ? (p.datos.list ?? '') : '';
  return video || lista ? { video, lista } : null;
};

export type EnlaceMusica = { readonly enlace: string } | { readonly fallo: 'spotify' | 'nada' };
/** Un vídeo o una lista de YouTube, o un archivo de sonido. Se guarda siempre escrito igual. */
export const leeEnlace = (x: unknown): EnlaceMusica => {
  if (typeof x !== 'string' || x.length > 500) return { fallo: 'nada' };
  const y = youtubeDe(x);
  if (y) return { enlace: y.video ? `https://www.youtube.com/watch?v=${y.video}${y.lista ? `&list=${y.lista}` : ''}` : `https://www.youtube.com/playlist?list=${y.lista}` };
  const p = parte(x);
  if (p && /(^|\.)spotify\.(com|link)$/.test(p.sitio)) return { fallo: 'spotify' };
  const limpio = x.trim();
  return p && /^https:\/\//i.test(limpio) && AUDIO.test(p.ruta) && !/["'<>\\]/.test(limpio) ? { enlace: limpio } : { fallo: 'nada' };
};
