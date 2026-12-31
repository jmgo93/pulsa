/**
 * Contrasta las fichas con Wikipedia, Wikidata y Wikimedia Commons, y guarda lo que ha encontrado en `fichas/contraste.json`.
 *   node herramientas/contrasta.mjs [carpeta de caché]
 * Una ficha solo da preguntas si su año, su autoría o su país cuadran con Wikidata. Una foto solo sirve si su licencia es libre.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fichas, llano } from './fichas.mjs';

const CACHE = process.argv[2] ?? '.cache-fichas';
mkdirSync(CACHE, { recursive: true });
/** Entre petición y petición, para no abusar de un servicio gratuito. */
const PAUSA = 1500;
const duerme = (ms) => new Promise((s) => setTimeout(s, ms));
const pide = async (base, params) => {
  const cuerpo = new URLSearchParams({ format: 'json', formatversion: '2', ...params }).toString();
  const f = `${CACHE}/${createHash('sha1').update(base + cuerpo).digest('hex')}.json`;
  if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'));
  for (let k = 0; ; k++) {
    await duerme(PAUSA);
    const r = await fetch(base, { method: 'POST', headers: { 'user-agent': 'quiz-data-builder/1.0', 'content-type': 'application/x-www-form-urlencoded' }, body: cuerpo, signal: AbortSignal.timeout(30_000) }).catch((e) => ({ ok: false, status: String(e) }));
    if (r.ok) { const j = await r.json(); if (!j.error) { writeFileSync(f, JSON.stringify(j)); return j; } }
    if (k === 6) throw new Error(`${base}: ${r.status}`);
    /* Si piden calma, se espera lo que digan. */
    await duerme(1000 * Math.max(Number(r.headers?.get('retry-after')) || 0, 5 * (k + 1)));
  }
};
const lotes = (xs, n) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
const enSerie = async (xs, f) => { for (const x of xs) await f(x); };
const WIKI = 'https://es.wikipedia.org/w/api.php', DATA = 'https://www.wikidata.org/w/api.php', COMMONS = 'https://commons.wikimedia.org/w/api.php';

/* 1. Título de la ficha → artículo de la Wikipedia en español → elemento de Wikidata. */
const lista = fichas();
/* Los apuntados aparte van al final: así los lotes de antes siguen siendo los mismos y valen los ya descargados. */
const titulos = [...new Set([...lista.flatMap((x) => x.articulos), ...lista.flatMap((x) => x.otros ?? [])])];
const aQ = new Map();
await enSerie(lotes(titulos, 50), async (l) => {
  const { query: q } = await pide(WIKI, { action: 'query', titles: l.join('|'), redirects: '1', prop: 'pageprops', ppprop: 'wikibase_item|disambiguation' });
  const salto = new Map([...(q.normalized ?? []), ...(q.redirects ?? [])].map((r) => [r.from, r.to]));
  const pag = new Map((q.pages ?? []).map((p) => [p.title, p]));
  for (const t of l) { let f = t; for (let i = 0; i < 4 && salto.has(f); i++) f = salto.get(f); const p = pag.get(f)?.pageprops; if (p?.wikibase_item && p.disambiguation === undefined) aQ.set(t, p.wikibase_item); }
});

/* 2. Los datos de cada elemento, y los nombres de lo que citan. */
const cosas = new Map();
const trae = (ids, props, n = 50) => enSerie(lotes([...new Set(ids)].filter((i) => !cosas.has(i)), n), async (l) => {
  const { entities } = await pide(DATA, { action: 'wbgetentities', ids: l.join('|'), props, languages: 'es|en|mul' });
  for (const [k, v] of Object.entries(entities)) cosas.set(k, v);
  /* Si la respuesta pesa demasiado, Wikidata la recorta sin avisar: pasa con los países. Lo que falta se pide en lotes pequeños. */
  if (n > 4 && l.some((i) => !cosas.has(i))) await trae(l, props, 4);
});
await trae([...aQ.values()], 'labels|aliases|claims|sitelinks');
const vals = (e, p) => { const c = (e?.claims?.[p] ?? []).filter((s) => s.rank !== 'deprecated' && s.mainsnak.datavalue).map((s) => s.mainsnak.datavalue.value); return c; };
/** Wikidata guarda también las banderas de antes: vale la preferida y, si no hay, una que no tenga fecha de fin (P582). */
const vigente = (e, p) => {
  const todas = (e?.claims?.[p] ?? []).filter((s) => s.rank !== 'deprecated' && s.mainsnak.datavalue);
  const mejores = todas.filter((s) => s.rank === 'preferred');
  return (mejores.length ? mejores : todas).find((s) => !s.qualifiers?.P582)?.mainsnak.datavalue.value;
};
const refs = (e, p) => vals(e, p).map((v) => v.id).filter(Boolean);
const anios = (e, ...ps) => ps.flatMap((p) => vals(e, p)).map((v) => (v.precision >= 9 ? Number(v.time.slice(0, v.time.indexOf('-', 1))) : null)).filter((n) => n !== null && Number.isFinite(n));
const CITAS = ['P36', 'P57', 'P50', 'P170', 'P175', 'P86', 'P178', 'P123', 'P495', 'P17', 'P131', 'P276', 'P31', 'P159', 'P27', 'P162', 'P61', 'P189', 'P1080', 'P1441', 'P112', 'P287', 'P2012', 'P676'];
await trae([...cosas.values()].flatMap((e) => CITAS.flatMap((p) => refs(e, p))), 'labels|aliases');
const nombres = (id) => { const e = cosas.get(id); return [...Object.values(e?.labels ?? {}), ...Object.values(e?.aliases ?? {}).flat()].map((x) => llano(x.value)); };
const casa = (e, esperado, ...ps) => {
  const quiere = llano(esperado); const corto = quiere.split(' ').at(-1);
  return ps.flatMap((p) => refs(e, p)).some((id) => nombres(id).some((n) => n === quiere || n.includes(quiere) || (n.length > 3 && quiere.includes(n)) || (corto.length > 4 && n.split(' ').at(-1) === corto)));
};

/* 3. Cada ficha con su mejor candidato. */
const salida = {}; const fotos = new Map(); const fallan = [];
for (const x of lista) {
  const notas = [...(x.otros ?? []), ...x.articulos].map((t) => ({ t, q: aQ.get(t), e: cosas.get(aQ.get(t)) })).filter((c) => c.e).map((c) => {
    const fallos = [];
    if (x.anio !== undefined && x.anio !== null) { const a = anios(c.e, ...x.fechas); if (a.length === 0) fallos.push('sin año'); else if (!a.some((n) => Math.abs(n - x.anio) <= (x.holgura ?? 1))) fallos.push(`año ${Math.min(...a)}≠${x.anio}`); }
    /* Si el año cuadra y Wikidata no dice nada de lo otro, vale: falta el dato, no lo contradice. */
    const conAnio = x.anio !== undefined && x.anio !== null && fallos.length === 0;
    for (const [valor, ...ps] of x.casa ?? []) if (!casa(c.e, valor, ...ps) && !(conAnio && ps.every((p) => refs(c.e, p).length === 0))) fallos.push(`${valor}≠${ps.flatMap((p) => refs(c.e, p)).map((i) => nombres(i)[0]).slice(0, 4).join(',')}`);
    if (x.es && !refs(c.e, 'P31').some((i) => x.es.includes(i))) fallos.push('otro tipo');
    return { ...c, fallos };
  }).sort((a, b) => a.fallos.length - b.fallos.length);
  const m = notas[0];
  if (!m || m.fallos.length > 0) { fallan.push(`${x.clave}: ${m ? `${m.t} (${m.q}) ${m.fallos.join('; ')}` : 'no hay artículo'}`); }
  if (!m) continue;
  const foto = (x.laFoto ? vigente(m.e, x.laFoto) : vals(m.e, 'P18')[0]) ?? null;
  const nace = anios(m.e, 'P569')[0] ?? null; const muere = anios(m.e, 'P570')[0] ?? null;
  salida[x.clave] = { q: m.q, bien: m.fallos.length === 0, enlaces: Object.keys(m.e.sitelinks ?? {}).filter((k) => k.endsWith('wiki')).length, ...(nace === null ? {} : { nace, muere }), ...(x.clave.startsWith('gente/') ? { paises: refs(m.e, 'P27').slice(0, 3) } : {}), ...(x.foto && foto ? { foto } : {}) };
  if (x.foto && foto) fotos.set(foto, null);
}

/* 4. Licencia, autoría y tamaño de cada foto. */
const LIBRE = /^(cc0|public domain|pd|cc by(-sa)? [\d.]+|cc by(-sa)?( |$)|no restrictions|attribution|copyrighted free use|cc-by(-sa)?-)/i;
const limpia = (h) => (h ?? '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#\d+;|&\w+;/g, ' ').replace(/\s+/g, ' ').trim();
await enSerie(lotes([...fotos.keys()], 50), async (l) => {
  const { query: q } = await pide(COMMONS, { action: 'query', titles: l.map((f) => `File:${f}`).join('|'), prop: 'imageinfo', iiprop: 'url|extmetadata|size|mime', iiurlwidth: '960', iiextmetadatafilter: 'LicenseShortName|Artist|Credit|LicenseUrl|Restrictions' });
  const norma = new Map((q.normalized ?? []).map((r) => [r.from, r.to]));
  const pag = new Map((q.pages ?? []).map((p) => [p.title, p.imageinfo?.[0]]));
  for (const f of l) { const i = pag.get(norma.get(`File:${f}`) ?? `File:${f}`); if (i) fotos.set(f, i); }
});
let sinFoto = 0;
for (const v of Object.values(salida)) {
  if (!v.foto) continue;
  const i = fotos.get(v.foto); const lic = limpia(i?.extmetadata?.LicenseShortName?.value);
  const sirve = i && LIBRE.test(lic) && /^image\/(jpeg|png|webp|tiff|svg)/.test(i.mime) && Math.min(i.width, i.height) >= 240 && i.width / i.height < 2.6 && i.height / i.width < 2.2;
  if (!sirve) { sinFoto++; delete v.foto; continue; }
  /* Las verticales, más estrechas: si no, son enormes. Solo se piden los anchos que Wikimedia tiene preparados. */
  const ancho = i.height > i.width * 1.15 ? 500 : 960;
  const cabe = [960, 500, 330, 250].find((a) => a <= ancho && a < i.width);
  const autor = limpia(i.extmetadata?.Artist?.value).replace(/^(photo|foto|photograph)( by| de)?:? /i, '').slice(0, 60) || 'autoría sin indicar';
  /* La interfaz añade a la dirección datos de seguimiento que no hacen falta. */
  v.foto = { url: (cabe ? i.thumburl.replace(/\/\d+px-/, `/${cabe}px-`) : i.url).split('?')[0], pagina: i.descriptionurl, autor: /unknown|anonymous|desconocid/i.test(autor) ? 'autoría desconocida' : autor, licencia: /public domain|^pd|no restrictions/i.test(lic) ? 'dominio público' : lic, alto: i.height > i.width * 1.15 };
}
writeFileSync(new URL('./fichas/contraste.json', import.meta.url), `${JSON.stringify(salida, null, 1)}\n`);
writeFileSync(`${CACHE}/fallan.txt`, fallan.join('\n'));
console.log(`${lista.length} fichas, ${Object.values(salida).filter((v) => v.bien).length} contrastadas, ${fallan.length} no cuadran, ${Object.values(salida).filter((v) => v.foto).length} con foto libre, ${sinFoto} fotos descartadas`);
