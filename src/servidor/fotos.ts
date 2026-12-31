/** Las fotos de las preguntas que están en internet. Solo de Wikimedia: de lo demás se encarga la tele, sin que este ordenador pida nada por ella. */
type Foto = { readonly cuerpo: Buffer; readonly tipo: string };
const DE = /^https:\/\/(upload|thumb)\.wikimedia\.org\//;
const MAX_BYTES = 6 * 1024 * 1024;
const LIMITE_MS = 6000;
/** Wikimedia pide calma (429) si le llegan dos peticiones muy seguidas, y dice que se vuelva a probar pasado un segundo. */
const ESPERA_MS = 1200;
const GUARDA = 24;
const guardadas = new Map<string, Foto>();

export const traeFoto = async (url: string): Promise<Foto | null> => {
  const ya = guardadas.get(url);
  if (ya) return ya;
  if (!DE.test(url)) return null;
  try {
    const pide = (): Promise<Response> => fetch(url, { redirect: 'error', headers: { 'user-agent': 'quiz-image-proxy/1.0' }, signal: AbortSignal.timeout(LIMITE_MS) });
    let r = await pide();
    if (r.status === 429) { await new Promise((si) => setTimeout(si, ESPERA_MS)); r = await pide(); }
    const tipo = (r.headers.get('content-type') ?? '').split(';')[0] ?? '';
    if (!r.ok || !/^image\/(jpeg|png|webp|gif)$/.test(tipo) || Number(r.headers.get('content-length') ?? 0) > MAX_BYTES) return null;
    const cuerpo = Buffer.from(await r.arrayBuffer());
    if (cuerpo.length > MAX_BYTES) return null;
    guardadas.set(url, { cuerpo, tipo });
    for (const k of guardadas.keys()) { if (guardadas.size <= GUARDA) break; guardadas.delete(k); }
    return { cuerpo, tipo };
  } catch { return null; }
};
