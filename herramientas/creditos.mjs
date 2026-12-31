/** La página con la autoría, la licencia y el origen de cada foto de internet. En la tele salen el autor y la licencia; aquí, además, los enlaces. */
const limpio = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** «CC BY-SA 3.0 de» → https://creativecommons.org/licenses/by-sa/3.0/de/ */
export const enlaceLicencia = (l) => {
  if (l === 'CC0') return 'https://creativecommons.org/publicdomain/zero/1.0/';
  const m = /^CC (BY(?:-SA)?) ([\d.]+)(?: ([a-z]{2}))?$/i.exec(l);
  return m ? `https://creativecommons.org/licenses/${m[1].toLowerCase()}/${m[2]}/${m[3] ? `${m[3]}/` : ''}` : null;
};
/** De la dirección de la miniatura sale el nombre del archivo, y de él, su página en Commons. */
export const archivoDe = (url) => { const m = /\/wikipedia\/commons\/(?:thumb\/)?\w\/\w\w\/([^/?#]+)/.exec(url); return m ? decodeURIComponent(m[1]).replace(/_/g, ' ') : null; };
export const paginaCreditos = (preguntas) => {
  const fotos = new Map(preguntas.filter((p) => /^https:/.test(p.imagen ?? '')).map((p) => [archivoDe(p.imagen) ?? p.imagen, p]));
  const filas = [...fotos].sort(([a], [b]) => a.localeCompare(b, 'es')).map(([archivo, p]) => {
    const [autor, licencia] = [p.credito.slice(0, p.credito.lastIndexOf(' · ')), p.credito.slice(p.credito.lastIndexOf(' · ') + 3)];
    const enlace = enlaceLicencia(licencia);
    return `<li><a href="https://commons.wikimedia.org/wiki/File:${encodeURIComponent(archivo.replace(/ /g, '_'))}">${limpio(archivo.replace(/\.\w+$/, ''))}</a> · ${limpio(autor)} · ${enlace ? `<a href="${enlace}">${limpio(licencia)}</a>` : limpio(licencia)}</li>`;
  });
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Pulsa · Fotos y fuentes</title><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><link rel="icon" href="icono.svg">
<style>body{margin:0;background:#10282b;color:#fff3df;font:17px/1.5 system-ui,sans-serif}main{max-width:820px;margin:auto;padding:28px 20px 60px}a{color:#ffd98a}h1{font-size:30px}ul{padding-left:20px}li{margin:6px 0;overflow-wrap:anywhere}</style></head>
<body><main><h1>Fotos y fuentes</h1>
<p>Los nombres de los archivos descubren algunas respuestas: mejor mirarlo después de jugar.</p>
<p>Las fotos vienen de <a href="https://commons.wikimedia.org/">Wikimedia Commons</a>. El juego las enseña desde allí, sin guardarlas ni cambiarlas; en algunas preguntas empiezan borrosas. Los datos se han contrastado con <a href="https://www.wikidata.org/wiki/Wikidata:Licensing">Wikidata</a> (CC0).</p>
<h2>${filas.length} fotos</h2><ul>
${filas.join('\n')}
</ul></main></body></html>
`;
};
