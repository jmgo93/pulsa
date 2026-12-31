/** Fotos libres de Wikimedia Commons, con su autoría y su licencia. Se piden desde el navegador de quien prepara las preguntas. */
export type FotoLibre = { readonly url: string; readonly mini: string; readonly credito: string };

const COMMONS = 'https://commons.wikimedia.org/w/api.php';
const WIKI = 'https://es.wikipedia.org/w/api.php';
const CALMA_MS = 1500;
const INTENTOS = 3;
/** Las que se pueden usar citando a su autor, también en algo que no sea gratis. */
const LIBRE = /^(cc0|public domain|pd|cc by(-sa)? [\d.]+|cc by(-sa)?( |$)|no restrictions|attribution|copyrighted free use)/i;
const PUBLICA = /public domain|^pd|no restrictions/i;

type Meta = Readonly<Record<string, { readonly value?: string } | undefined>>;
type Info = { readonly url: string; readonly thumburl?: string; readonly width: number; readonly height: number; readonly mime: string; readonly extmetadata?: Meta };
type Pagina = { readonly title: string; readonly pageimage?: string; readonly index?: number; readonly imageinfo?: readonly Info[] };
type Respuesta = { readonly error?: { readonly code: string }; readonly query?: { readonly prefixsearch?: readonly { readonly title: string }[]; readonly pages?: readonly Pagina[]; readonly normalized?: readonly { from: string; to: string }[]; readonly redirects?: readonly { from: string; to: string }[] } };

const pide = async (base: string, params: Readonly<Record<string, string>>): Promise<Respuesta> => {
  const una = (): Promise<Response> => fetch(`${base}?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', origin: '*', ...params }).toString()}`, { signal: AbortSignal.timeout ? AbortSignal.timeout(12_000) : null });
  for (let n = 1; ; n++) {
    const r = await una();
    const llena = r.status === 429 || r.status === 503;
    if (!r.ok && !llena) throw new Error(String(r.status));
    const x = llena ? null : await r.json() as Respuesta;
    /* Cuando no da abasto contesta «200» con el error dentro: no es lo mismo que no encontrar nada. */
    if (x && !x.error) return x;
    if (n >= INTENTOS || (x?.error && !/too-busy|ratelimited|maxlag/.test(x.error.code))) throw new Error(x?.error?.code ?? String(r.status));
    await new Promise((si) => setTimeout(si, CALMA_MS * n));
  }
};
/** El autor llega como un trozo de página: se queda solo el texto, sin ejecutar nada. */
const aTexto = (html: string): string => (new DOMParser().parseFromString(html.replace(/<style[\s\S]*?<\/style>/gi, ''), 'text/html').body.textContent ?? '').replace(/\s+/g, ' ').trim();
const deInfo = (i: Info | undefined): FotoLibre | null => {
  const licencia = aTexto(i?.extmetadata?.LicenseShortName?.value ?? '');
  if (!i || !LIBRE.test(licencia) || !/^image\/(jpeg|png|webp|gif|tiff|svg)/.test(i.mime) || Math.min(i.width, i.height) < 200) return null;
  const autor = aTexto(i.extmetadata?.Artist?.value ?? '').slice(0, 60);
  /* Wikimedia solo tiene preparados algunos anchos. */
  const ancho = i.height > i.width * 1.15 ? 500 : 960;
  const cabe = [960, 500, 330, 250].find((a) => a <= ancho && a < i.width);
  const de = (px: number | undefined): string => ((px && i.thumburl ? i.thumburl.replace(/\/\d+px-/, `/${px}px-`) : i.url).split('?')[0] ?? i.url);
  return { url: de(cabe), mini: de(i.width > 250 ? 250 : 120), credito: `${autor || 'autoría sin indicar'} · ${PUBLICA.test(licencia) ? 'dominio público' : licencia}` };
};
const INFO = { prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '960', iiextmetadatafilter: 'LicenseShortName|Artist' } as const;

/** Con muchas fotos de golpe, alguna puede no llegar a la primera: se vuelve a pedir una vez y, si tampoco, `sinFoto`. */
export const reintenta = (sinFoto: () => void): ((e: Event) => void) => {
  let veces = 0;
  return (e) => {
    const img = e.target as HTMLImageElement;
    veces += 1;
    if (veces > 1) return sinFoto();
    /* Con la misma dirección, el navegador no la volvería a pedir. */
    setTimeout(() => { img.src = `${img.src}?otra`; }, CALMA_MS + Math.random() * CALMA_MS);
  };
};

const enCommons = async (texto: string): Promise<readonly FotoLibre[]> => {
  const { query } = await pide(COMMONS, { generator: 'search', gsrsearch: `filetype:bitmap ${texto}`, gsrnamespace: '6', gsrlimit: '24', ...INFO });
  return [...(query?.pages ?? [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).map((p) => deInfo(p.imageinfo?.[0])).filter((f): f is FotoLibre => f !== null).slice(0, 12);
};

/** La foto principal de cada artículo de la Wikipedia en español. */
export const fotosDe = async (articulos: readonly string[]): Promise<ReadonlyMap<string, FotoLibre>> => {
  const salida = new Map<string, FotoLibre>();
  const unicos = [...new Set(articulos)];
  for (let i = 0; i < unicos.length; i += 50) {
    const lote = unicos.slice(i, i + 50);
    const { query } = await pide(WIKI, { titles: lote.join('|'), redirects: '1', prop: 'pageimages', piprop: 'name', pilicense: 'free', pilimit: '50' });
    const salto = new Map([...(query?.normalized ?? []), ...(query?.redirects ?? [])].map((r) => [r.from, r.to] as const));
    const archivos = new Map<string, string>();
    lote.forEach((t) => {
      let fin = t;
      for (let k = 0; k < 4 && salto.has(fin); k++) fin = salto.get(fin) ?? fin;
      const a = query?.pages?.find((p) => p.title === fin)?.pageimage;
      if (a) archivos.set(t, `File:${a.replace(/_/g, ' ')}`);
    });
    if (archivos.size === 0) continue;
    const r = await pide(COMMONS, { titles: [...new Set(archivos.values())].join('|'), ...INFO });
    archivos.forEach((a, t) => { const f = deInfo(r.query?.pages?.find((p) => p.title === a)?.imageinfo?.[0]); if (f) salida.set(t, f); });
  }
  return salida;
};

/** Si el buscador de fotos no da abasto, valen las de los artículos que empiezan así. Falla solo si no contesta ninguno de los dos. */
export const buscaFotos = async (texto: string): Promise<readonly FotoLibre[]> => {
  const t = texto.trim().slice(0, 100);
  try { return await enCommons(t); } catch (fallo) {
    const titulos = await pide(WIKI, { list: 'prefixsearch', pssearch: t, pslimit: '12' }).then((r) => (r.query?.prefixsearch ?? []).map((x) => x.title)).catch(() => []);
    const hay = [...new Map([...(await fotosDe([t, ...titulos])).values()].map((f) => [f.url, f] as const)).values()];
    if (hay.length === 0) throw fallo;
    return hay;
  }
};
