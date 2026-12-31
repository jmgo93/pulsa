/**
 * Convierte las fichas contrastadas en `paquetes/enciclopedia.json`.
 *   node herramientas/genera_preguntas.mjs
 * Siempre sale lo mismo: el azar depende de cada pregunta. Lo que no cuadró con Wikidata no entra.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { lee, llano, tabla } from './fichas.mjs';

const C = JSON.parse(readFileSync(new URL('./fichas/contraste.json', import.meta.url), 'utf8'));
/** Fotos que se han mirado una a una y no sirven: llevan el nombre escrito, son un dibujo raro o no se distingue nada. */
const FEAS = new Set(tabla('fotos_malas').map((l) => l[0]));
const bien = (k) => C[k]?.bien === true;
const foto = (k) => (C[k]?.foto && !FEAS.has(k) ? C[k].foto : null);

/* Azar repetible. */
const semilla = (t) => { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
const dado = (t) => { let a = semilla(t); return () => { a = (a + 0x6d2b79f5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; };
/** Tres respuestas malas: las que más se parecen a la buena según `lejos`, con algo de azar para que no salgan siempre las mismas. */
const malas = (buena, monton, clave, lejos, texto = (x) => x) => {
  const r = dado(clave); const ya = new Set([llano(texto(buena))]); const salen = [];
  const orden = monton.map((x) => ({ x, d: lejos(x) + r() * 1.6 })).filter((x) => Number.isFinite(x.d)).sort((a, b) => a.d - b.d);
  for (const { x } of orden) { const t = llano(texto(x)); if (!ya.has(t)) { ya.add(t); salen.push(texto(x)); } if (salen.length === 3) return salen; }
  return null;
};
const P = []; const quejas = [];
const suma = (p) => {
  if (p.opciones && (p.opciones.length !== 4 || new Set(p.opciones.map((o) => o.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase())).size !== 4)) return quejas.push(`opciones: ${p.texto} ${p.opciones}`);
  if (p.texto.length > 200 || p.opciones?.some((o) => o.length > 60) || (p.explicacion ?? '').length > 300) return quejas.push(`largo: ${p.texto}`);
  P.push({ texto: p.texto, ...(p.opciones ? { opciones: p.opciones } : { numero: p.numero, unidad: p.unidad }), tema: p.tema, dificultad: Math.min(5, Math.max(1, p.nivel)), ...(p.edad ? { edadMinima: p.edad } : {}), ...(p.explicacion ? { explicacion: p.explicacion } : {}),
    ...(p.anio === undefined || p.anio === null ? {} : { anio: p.anio }), ...(p.sobre ? { sobre: p.sobre } : {}), ...(p.foto ? { imagen: p.foto.url, credito: `${p.foto.autor} · ${p.foto.licencia}`, ...(p.aclara ? { aclara: true } : {}) } : {}) });
};
/** Que la pista no diga la respuesta. */
const delata = (pista, buena) => { const p = ` ${llano(pista)} `; return llano(buena).split(' ').filter((w) => w.length > 3 && !['para', 'como', 'todo', 'entre', 'sobre', 'pelicula', 'siete', 'gran'].includes(w)).some((w) => p.includes(` ${w.slice(0, 5)}`)); };
const conPista = (x, ...a) => { if (delata(x.pista, x.titulo ?? x.nombre)) { quejas.push(`delata: ${x.titulo ?? x.nombre} ← ${x.pista}`); return false; } return true; };
const siglos = (a, b) => (a === null || a === undefined || b === null || b === undefined ? 1.5 : Math.abs(a - b) / 25);
const de = (t) => (/^el /i.test(t) ? `del ${t.slice(3)}` : `de ${t}`);
const deSitio = (t) => (/^(País Vasco|Reino Unido|Magreb|Líbano)$/.test(t) ? `del ${t}` : /^(Comunidad|Región)/.test(t) ? `de la ${t}` : /^Islas/.test(t) ? `de las ${t}` : de(t));
/** «Está en el Museo del Prado», pero «Está en Bruselas». */
const enQue = (t) => `${/^(Museo |Mauritshuis|Rijksmuseum|MoMA|Instituto)/.test(t) ? 'el ' : /^(Museos)/.test(t) ? 'los ' : /^(Galería|Neue Galerie|Tate|National Gallery|Alte|Colección|Kunsthalle|Basílica|Iglesia|Plaza|iglesia)/.test(t) ? 'la ' : ''}${t}`;
/** Misma saga o casi el mismo título: no pueden salir juntas. */
const saga = (a, b) => llano(a).slice(0, 7) === llano(b).slice(0, 7);

/* ——— Formas de preguntar que valen para todo lo que tiene año ——— */
const cada = (monton, n) => monton.filter((x) => semilla(`c${x.titulo ?? x.nombre}`) % n === 0);
/** «¿Cuál se estrenó antes?»: cuanto más juntas, más difícil. Nunca a menos de tres años, por si un estreno cruzó de año. */
const cualAntes = (tema, monton, texto, edad, como = (x) => `«${x.titulo}» es de ${x.anio}`, grupo = (a, b) => a.grupo === b.grupo) => {
  for (const x of monton) {
    const ya = new Set(); const r = dado(`antes${x.titulo ?? x.nombre}`);
    const orden = monton.filter((y) => y !== x && grupo(x, y) && y.anio - x.anio >= 3 && !(x.titulo && saga(x.titulo, y.titulo))).map((y) => ({ y, d: (y.anio - x.anio) / 9 + Math.abs(y.nivel - x.nivel) / 2 + r() })).sort((a, b) => a.d - b.d);
    const tres = []; for (const { y } of orden) { if (tres.length < 3 && !ya.has(y.anio)) { ya.add(y.anio); tres.push(y); } }
    if (tres.length < 3) continue;
    const hueco = Math.min(...tres.map((y) => y.anio)) - x.anio; const media = (x.nivel + tres.reduce((n, y) => n + y.nivel, 0)) / 4;
    const lista = [...tres].sort((a, b) => a.anio - b.anio).map(como);
    suma({ tema, anio: x.anio, sobre: x.titulo ?? x.nombre, edad, texto, opciones: [x, ...tres].map((y) => y.titulo ?? y.nombre), nivel: Math.round((hueco <= 4 ? 4 : hueco <= 9 ? 3.4 : 2.6) + (media - 2) / 2), explicacion: `${como(x)}. ${lista.slice(0, 2).join(' y ')}.` });
  }
};
/** «¿Cuál es de 1994?» */
const cualDe = (tema, monton, texto, edad, que) => {
  for (const x of monton) {
    const m = malas(x, monton, `anio${x.titulo}`, (y) => { const d = Math.abs(y.anio - x.anio); return d < 3 || saga(x.titulo, y.titulo) || y.grupo !== x.grupo ? Infinity : d / 7 + Math.abs(y.nivel - x.nivel) / 2; }, (y) => y.titulo);
    if (m) suma({ tema, anio: x.anio, sobre: x.titulo, edad, texto: texto(x.anio), opciones: [x.titulo, ...m], nivel: x.nivel + (x.nivel < 3 ? 2 : 1), explicacion: que(x) });
  }
};
const ROMANO = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI'];
const siglo = (a) => (a > 0 ? Math.ceil(a / 100) : -Math.ceil(-a / 100));
const nombreSiglo = (n) => (n > 0 ? `En el ${ROMANO[n]}` : `En el ${ROMANO[-n]} antes de Cristo`);
/** Cuatro siglos seguidos, con el bueno en cualquier sitio. */
const siglos4 = (a, clave) => { const n = siglo(a); const desde = Math.min((n === 21 ? 21 : 20) - 3, n - (semilla(clave) % 4)); const xs = []; for (let k = desde; xs.length < 4; k++) if (k !== 0) xs.push(k); return xs.includes(n) && xs.every((k) => Math.abs(k) < 22) ? [n, ...xs.filter((k) => k !== n)].map(nombreSiglo) : null; };

/* ——— Cine ——— */
const cine = lee.cine().filter((x) => bien(`cine/${x.titulo}`));
const FAMOSA = new Set(['Steven Spielberg', 'James Cameron', 'Robert Zemeckis', 'Francis Ford Coppola', 'Quentin Tarantino', 'Ridley Scott', 'Christopher Nolan', 'David Fincher', 'Tim Burton', 'Alfred Hitchcock', 'Billy Wilder', 'Stanley Kubrick', 'Charles Chaplin', 'Martin Scorsese', 'Woody Allen', 'Clint Eastwood', 'Pedro Almodóvar', 'Alejandro Amenábar', 'Juan Antonio Bayona', 'Luis García Berlanga', 'Luis Buñuel', 'Álex de la Iglesia', 'George Lucas', 'Peter Jackson', 'Sergio Leone', 'Guillermo del Toro', 'Hayao Miyazaki', 'Orson Welles', 'Santiago Segura', 'Mel Gibson', 'Alfonso Cuarón', 'Ang Lee', 'Akira Kurosawa', 'Roman Polanski', 'Fritz Lang', 'Greta Gerwig', 'Javier Fesser', 'Fernando Trueba', 'Icíar Bollaín', 'David Lean', 'Joel Coen', 'Wes Anderson', 'Damien Chazelle', 'Ron Howard', 'Paul Verhoeven', 'Danny Boyle', 'Luc Besson', 'Denis Villeneuve']);
const directores = [...new Map(cine.filter((x) => FAMOSA.has(x.autor)).map((x) => [x.autor, x])).values()];
for (const x of cine) {
  const c = { tema: 'Cine', anio: x.anio, sobre: x.titulo, edad: x.grupo === 'a' ? 7 : 12 };
  const ficha = `«${x.titulo}» es de ${x.anio} y la dirigió ${x.autor}.`;
  const parecidas = (y) => (saga(x.titulo, y.titulo) ? Infinity : (y.grupo === x.grupo ? 0 : 2) + siglos(x.anio, y.anio) + Math.abs(x.nivel - y.nivel) / 2);
  if (conPista(x)) { const m = malas(x, cine, `p${x.titulo}`, parecidas, (y) => y.titulo); if (m) suma({ ...c, texto: `¿Qué película es? ${x.pista}`, opciones: [x.titulo, ...m], nivel: x.nivel, explicacion: ficha }); }
  if (FAMOSA.has(x.autor) || x.nivel >= 3) { const m = malas(x, directores, `d${x.titulo}`, (y) => (y.grupo === 'e') === (x.grupo === 'e') ? siglos(x.anio, y.anio) + (y.grupo === x.grupo ? 0 : 0.7) : 4, (y) => y.autor); if (m && !m.includes(x.autor)) suma({ ...c, edad: 12, texto: `¿Quién dirigió «${x.titulo}»?`, opciones: [x.autor, ...m], nivel: x.nivel + (FAMOSA.has(x.autor) ? 1 : 2), explicacion: `La película es de ${x.anio}.` }); }
  if (x.nivel <= 2 || semilla(x.titulo) % 2) suma({ ...c, edad: 12, texto: `¿En qué año se estrenó la película «${x.titulo}»?`, numero: x.anio, unidad: 'año', nivel: x.nivel + 1, explicacion: `La dirigió ${x.autor}.` });
}
for (const d of directores) {
  const suyas = cine.filter((x) => x.autor === d.autor); if (suyas.length < 3) continue;
  const ajena = malas({ titulo: '' }, cine.filter((y) => y.autor !== d.autor && !saga(y.titulo, suyas[0].titulo)), `no${d.autor}`, (y) => (y.grupo === suyas[0].grupo ? 0 : 1.5) + siglos(y.anio, suyas[1].anio), (y) => y.titulo)[0];
  suma({ tema: 'Cine', edad: 12, sobre: d.autor, texto: `Una de estas películas no es ${de(d.autor)}. ¿Cuál?`, opciones: [ajena, ...suyas.slice(0, 3).map((y) => y.titulo)], nivel: Math.max(3, suyas[0].nivel + 1), explicacion: `La dirigió ${cine.find((y) => y.titulo === ajena).autor}.` });
  for (const x of suyas.filter((_, i) => i % 3 === 0)) { const m = malas(x, cine.filter((y) => y.autor !== d.autor), `s${x.titulo}`, (y) => (y.grupo === x.grupo ? 0 : 1.5) + siglos(x.anio, y.anio), (y) => y.titulo); if (m) suma({ tema: 'Cine', anio: x.anio, sobre: x.titulo, edad: 12, texto: `¿Cuál de estas películas es ${de(d.autor)}?`, opciones: [x.titulo, ...m], nivel: Math.min(4, x.nivel + 1), explicacion: `También dirigió «${suyas.find((y) => y !== x).titulo}».` }); }
}

cualAntes('Cine', cada(cine, 3), '¿Cuál de estas películas se estrenó antes?', 12);
cualDe('Cine', cine.filter((x) => semilla(`c${x.titulo}`) % 3 === 1), (a) => `¿Cuál de estas películas se estrenó en ${a}?`, 12, (x) => `La dirigió ${x.autor}.`);

/* ——— Series ——— */
const series = lee.series().filter((x) => bien(`series/${x.titulo}`));
for (const x of series) {
  const c = { tema: 'Series', anio: x.anio, sobre: x.titulo, edad: x.grupo === 'a' ? 7 : 12 };
  if (conPista(x)) { const m = malas(x, series, `p${x.titulo}`, (y) => (saga(x.titulo, y.titulo) ? Infinity : (y.grupo === x.grupo ? 0 : 2.5) + siglos(x.anio, y.anio) * 1.4), (y) => y.titulo); if (m) suma({ ...c, texto: `¿Qué serie es? ${x.pista}`, opciones: [x.titulo, ...m], nivel: x.nivel, explicacion: `«${x.titulo}» se estrenó en ${x.anio}${x.grupo === 'e' ? '' : ` y es ${de(x.pais)}`}.` }); }
  suma({ ...c, edad: 12, texto: `¿En qué año se estrenó la serie «${x.titulo}»?`, numero: x.anio, unidad: 'año', nivel: x.nivel + 1, explicacion: x.grupo === 'e' ? '' : `Es una serie ${de(x.pais)}.` });
  if (x.grupo === 'a' && x.pais !== 'Estados Unidos') suma({ ...c, edad: 9, texto: `¿De qué país es la serie de dibujos «${x.titulo}»?`, opciones: [x.pais, ...malas(x, ['Japón', 'España', 'Francia', 'Reino Unido', 'Estados Unidos', 'Canadá', 'Australia'].map((pais) => ({ pais })), `n${x.titulo}`, () => 0, (y) => y.pais)], nivel: 3, explicacion: `Se estrenó en ${x.anio}.` });
}

cualAntes('Series', cada(series, 2), '¿Cuál de estas series se estrenó antes?', 12);
cualDe('Series', series.filter((x) => semilla(`c${x.titulo}`) % 2), (a) => `¿Cuál de estas series se estrenó en ${a}?`, 12, (x) => (x.grupo === 'e' ? '' : `Es ${de(x.pais)}.`));

/* ——— Libros ——— */
const libros = lee.libros().filter((x) => bien(`libros/${x.titulo}`));
const autores = [...new Map(libros.map((x) => [x.autor, x])).values()];
const vecino = (x, y) => (y.grupo === x.grupo ? 0 : (x.grupo === 'e') !== (y.grupo === 'e') ? 3 : 1.2) + (x.anio && y.anio ? Math.abs(x.anio - y.anio) / 60 : 1);
for (const x of libros) {
  const c = { tema: 'Libros', anio: x.anio, sobre: x.titulo, edad: x.grupo === 'i' ? 8 : 12 };
  if (conPista(x)) { const m = malas(x, libros, `p${x.titulo}`, (y) => (saga(x.titulo, y.titulo) ? Infinity : vecino(x, y)), (y) => y.titulo); if (m) suma({ ...c, texto: `¿Qué libro es? ${x.pista}`, opciones: [x.titulo, ...m], nivel: x.nivel, explicacion: `«${x.titulo}» es ${de(x.autor)}${x.anio ? ` y se publicó en ${x.anio}` : ''}.` }); }
  if (!delata(x.titulo, x.autor)) { const m = malas(x, autores, `a${x.titulo}`, (y) => vecino(x, y), (y) => y.autor); if (m) suma({ ...c, edad: 12, texto: `¿Quién escribió «${x.titulo}»?`, opciones: [x.autor, ...m], nivel: x.nivel + 1, explicacion: x.anio ? `Se publicó en ${x.anio}.` : '' }); }
  const s4 = x.anio && x.anio < 1960 && x.anio % 100 > 2 && x.anio % 100 < 98 ? siglos4(x.anio, x.titulo) : null;
  if (s4) suma({ ...c, edad: 12, texto: `¿En qué siglo se publicó «${x.titulo}»?`, opciones: s4, nivel: x.nivel + 1, explicacion: `Se publicó en ${x.anio}. Es ${de(x.autor)}.` });
  if (x.anio && x.anio > 1500 && (x.nivel === 1 || semilla(x.titulo) % 2)) suma({ ...c, edad: 12, texto: `¿En qué año se publicó «${x.titulo}»?`, numero: x.anio, unidad: 'año', nivel: x.nivel + 2, explicacion: `Lo escribió ${x.autor}.` });
}
cualAntes('Libros', cada(libros.filter((x) => x.anio), 2), '¿Cuál de estos libros se publicó antes?', 12);
for (const [obra, nivel, frase] of tabla('arranques')) {
  const x = libros.find((y) => y.titulo === obra); if (!x) { quejas.push(`arranque sin libro: ${obra}`); continue; }
  suma({ tema: 'Libros', anio: x.anio, sobre: obra, edad: 12, texto: `¿Qué obra empieza así? «${frase}»`, opciones: [obra, ...malas(x, libros, `f${obra}`, (y) => vecino(x, y), (y) => y.titulo)], nivel: Number(nivel), explicacion: `La escribió ${x.autor}.` });
}

/* ——— Arte ——— */
const cuadros = lee.arte().filter((x) => bien(`arte/${x.titulo}`)); const pintores = [...new Map(cuadros.map((x) => [x.autor, x])).values()];
const pinta = (x) => pintores.findIndex((y) => y.autor === x.autor);
const museos = [...new Map(cuadros.filter((x) => x.donde).map((x) => [x.donde, x])).values()];
cuadros.forEach((x, i) => {
  const f = foto(`arte/${x.titulo}`); const c = { tema: 'Arte', sobre: x.titulo, edad: 9, foto: f }; const donde = x.donde ? ` Está en ${enQue(x.donde)}.` : ''; const obra = /Vitruvio|gran ola|Adán|Escuela de Atenas/i.test(x.titulo) ? 'esta obra' : 'este cuadro';
  const cerca = (y) => Math.abs(pinta(x) - pinta(y)) / 5 + Math.abs(x.nivel - y.nivel) / 2;
  if (f) {
    suma({ ...c, texto: obra === 'esta obra' ? '¿De quién es esta obra?' : '¿Quién pintó este cuadro?', opciones: [x.autor, ...malas(x, pintores, `a${x.titulo}`, cerca, (y) => y.autor)], nivel: x.nivel, explicacion: `Se titula «${x.titulo}».${donde}` });
    if (i % 2 === 0 || x.nivel === 1) suma({ ...c, texto: `¿Cómo se titula ${obra}?`, opciones: [x.titulo, ...malas(x, cuadros, `t${x.titulo}`, cerca, (y) => y.titulo)], nivel: Math.min(5, x.nivel + 1), explicacion: `${obra === 'esta obra' ? 'Es' : 'Lo pintó'} ${obra === 'esta obra' ? de(x.autor) : x.autor}.${donde}`, aclara: x.nivel <= 2 });
  } else suma({ ...c, foto: null, texto: `¿Quién pintó «${x.titulo}»?`, opciones: [x.autor, ...malas(x, pintores, `a${x.titulo}`, cerca, (y) => y.autor)], nivel: x.nivel + 1, explicacion: donde.trim() });
  if (x.donde && x.nivel <= 3 && !delata(x.donde, x.titulo)) suma({ ...c, texto: `¿Dónde está «${x.titulo}»?`, opciones: [x.donde, ...malas(x, museos, `m${x.titulo}`, () => 0, (y) => y.donde)], nivel: x.nivel + 1, explicacion: `Lo pintó ${x.autor}.` });
});
const esculturas = lee.esculturas().filter((x) => bien(`esculturas/${x.titulo}`));
for (const x of esculturas) {
  const f = foto(`esculturas/${x.titulo}`); if (!f) continue;
  suma({ tema: 'Arte', sobre: x.titulo, edad: 9, foto: f, texto: '¿Qué escultura es esta?', opciones: [x.titulo, ...malas(x, esculturas, `t${x.titulo}`, (y) => Math.abs(x.nivel - y.nivel) / 3, (y) => y.titulo)], nivel: x.nivel, explicacion: `${x.autor ? `Es ${de(x.autor)}. ` : ''}Está en ${enQue(x.donde)}.` });
}

/* ——— Gente ——— */
const TEMA = { C: 'Cine', M: 'Música', D: 'Deportes', H: 'Historia', I: 'Ciencia e inventos', L: 'Libros', A: 'Arte', F: 'Famosos' };
const gente = lee.gente().filter((x) => bien(`gente/${x.nombre}`)).map((x) => ({ ...x, nace: C[`gente/${x.nombre}`].nace ?? null, muere: C[`gente/${x.nombre}`].muere ?? null, paises: C[`gente/${x.nombre}`].paises ?? [] }));
for (const x of gente) {
  const f = foto(`gente/${x.nombre}`);
  const epoca = x.nace === null ? null : [x.nace + 20, Math.max(x.nace + 20, x.muere ?? 2026)];
  const c = { sobre: x.nombre, anio: epoca && epoca[0] > 0 ? `${epoca[0]}-${epoca[1]}` : null, edad: 9 };
  const igual = (y) => (y.sexo === x.sexo ? 0 : Infinity) + (y.oficio === x.oficio ? 0 : y.tema === x.tema ? 1 : 3) + (x.nace !== null && y.nace !== null ? Math.min(9, Math.abs(x.nace - y.nace) / 30) : 2) + (x.paises.some((k) => y.paises.includes(k)) ? 0 : 1.3);
  const vida = x.nace === null ? '' : x.nace < 0 ? '' : x.muere ? ` Vivió de ${x.nace} a ${x.muere}.` : ` Nació en ${x.nace}.`;
  const m1 = malas(x, gente, `f${x.nombre}`, igual, (y) => y.nombre); const m2 = malas(x, gente, `p${x.nombre}`, igual, (y) => y.nombre);
  if (f && m1) suma({ ...c, tema: x.tema === 'H' || x.tema === 'F' ? 'Famosos' : TEMA[x.tema], foto: f, texto: x.nace !== null && x.nace < 1800 ? '¿A quién representa esta imagen?' : '¿Quién sale en esta foto?', opciones: [x.nombre, ...m1], nivel: x.nivel + (x.nivel < 4 ? (semilla(x.nombre) % 2) : 0), explicacion: x.pista + vida, aclara: x.nivel === 1 && semilla(x.nombre) % 3 === 0 });
  if (m2 && conPista(x)) suma({ ...c, tema: TEMA[x.tema], texto: `¿Quién es? ${x.pista}`, opciones: [x.nombre, ...m2], nivel: x.nivel, explicacion: vida.trim() });
}

for (const x of gente.filter((y) => y.nace !== null && 'HIALM'.includes(y.tema) && y.nace < 1900 && Math.abs(y.nace) % 100 > 2 && Math.abs(y.nace) % 100 < 98)) {
  const s4 = siglos4(x.nace, x.nombre); const tema = TEMA[x.tema]; const anio = x.nace > -5000 ? `${x.nace + 20}-${Math.max(x.nace + 20, x.muere ?? x.nace + 60)}` : null;
  if (s4) suma({ tema, sobre: x.nombre, anio: x.nace + 20 > 0 ? anio : null, edad: 12, texto: `¿En qué siglo nació ${x.nombre}?`, opciones: s4, nivel: x.nivel + 2, explicacion: x.nace > 0 ? `Nació en ${x.nace}${x.muere ? ` y murió en ${x.muere}` : ''}.` : `Nació hacia el año ${-x.nace} antes de Cristo.` });
  if (x.tema === 'H' && x.nace > 1450) suma({ tema, sobre: x.nombre, anio, edad: 12, texto: `¿En qué año nació ${x.nombre}?`, numero: x.nace, unidad: 'año', nivel: x.nivel + 3, explicacion: x.muere ? `Murió en ${x.muere}.` : '' });
}
cualAntes('Historia', gente.filter((x) => x.nace !== null && x.tema === 'H').map((x) => ({ ...x, anio: x.nace })), '¿Quién nació antes?', 12, (x) => `${x.nombre} nació en ${x.anio > 0 ? x.anio : `el ${-x.anio} antes de Cristo`}`, () => true);

/* ——— Lugares ——— */
const lugares = lee.monumentos().filter((x) => bien(`monumentos/${x.nombre}`));
const paisesDe = [...new Set(lugares.map((x) => x.pais).filter(Boolean))]; const paises = lee.paises().filter((x) => bien(`paises/${x.nombre}`)); const cont = Object.fromEntries(paises.map((p) => [p.nombre, p.continente]));
for (const x of lugares) {
  const f = foto(`monumentos/${x.nombre}`); const c = { tema: 'Geografía', sobre: x.nombre, edad: 8 };
  if (f) suma({ ...c, foto: f, texto: '¿Qué lugar es este?', opciones: [x.nombre, ...malas(x, lugares, `l${x.nombre}`, (y) => Math.abs(x.nivel - y.nivel) / 2 + (cont[y.pais] === cont[x.pais] ? 0 : 0.8), (y) => y.nombre)], nivel: x.nivel, explicacion: `Está en ${x.ciudad}${x.pais && x.pais !== x.ciudad ? `, ${x.pais}` : ''}.`, aclara: x.nivel === 1 && semilla(x.nombre) % 3 === 0 });
  if (x.pais && !delata(x.nombre, x.pais) && x.nivel >= 2) suma({ ...c, foto: f, texto: `${x.nombre}. ¿En qué país está?`, opciones: [x.pais, ...malas(x, paisesDe.map((pais) => ({ pais })), `n${x.nombre}`, (y) => (cont[y.pais] === cont[x.pais] ? 0 : 2), (y) => y.pais)], nivel: x.nivel, explicacion: `Está en ${x.ciudad}.` });
}
const deEspana = lee.espana().filter((x) => bien(`espana/${x.nombre}`)); const provincias = [...new Set(deEspana.map((x) => x.lugar).filter(Boolean))];
for (const x of deEspana) {
  const f = foto(`espana/${x.nombre}`); const c = { tema: 'España', sobre: x.nombre, edad: 8 };
  if (f) suma({ ...c, foto: f, texto: '¿Qué lugar de España es este?', opciones: [x.nombre, ...malas(x, deEspana, `l${x.nombre}`, (y) => Math.abs(x.nivel - y.nivel) / 2, (y) => y.nombre)], nivel: x.nivel, explicacion: x.lugar ? `Está en ${x.lugar === 'La Coruña' ? 'la provincia de La Coruña' : x.lugar}.` : '', aclara: x.nivel === 1 && semilla(x.nombre) % 3 === 0 });
  if (x.lugar && !delata(x.nombre, x.lugar)) suma({ ...c, foto: f && x.nivel >= 2 ? f : null, texto: `¿En qué provincia está ${/^(Alhambra|Giralda|Sagrada Familia|Torre|Casa|Plaza|Playa|Catedral|Basílica|Fuente|Puerta|Lonja|Cueva)/.test(x.nombre) ? 'la ' : /^(Parque|Palacio|Puente|Teatro|Acueducto|Museo|Peñón|Castillo|Monasterio|Alcázar|Templo|Dolmen|Picu|Capricho|Teide|Roque|Caminito|Cabo)/.test(x.nombre) ? 'el ' : /^(Murallas|Torres|Casas|Bardenas)/.test(x.nombre) ? 'las ' : ''}${x.nombre}?`.replace('en qué provincia está las', 'en qué provincia están las').replace('¿En qué provincia está las', '¿En qué provincia están las'), opciones: [x.lugar, ...malas(x, provincias.map((lugar) => ({ lugar })), `n${x.nombre}`, () => 0, (y) => y.lugar)], nivel: Math.min(5, x.nivel + 1) });
}
/* ——— Países ——— */
for (const x of paises) {
  const mismo = (y) => (y.continente === x.continente ? 0 : 2) + Math.abs(x.nivel - y.nivel) / 2;
  const c = { sobre: x.nombre, edad: 8 };
  if (x.capital && !delata(x.nombre, x.capital)) {
    const con = paises.filter((y) => y.capital);
    if (semilla(x.nombre) % 2 || x.nivel >= 4) suma({ ...c, tema: 'Geografía', texto: `¿Cuál es la capital ${de(x.nombre)}?`, opciones: [x.capital, ...malas(x, con, `c${x.nombre}`, mismo, (y) => y.capital)], nivel: x.nivel });
    else suma({ ...c, tema: 'Geografía', texto: `¿De qué país es capital ${x.capital}?`, opciones: [x.nombre, ...malas(x, con, `q${x.nombre}`, mismo, (y) => y.nombre)], nivel: x.nivel });
  }
  if (x.moneda && x.nivel <= 4) { const m = malas(x, paises.filter((y) => y.moneda), `m${x.nombre}`, mismo, (y) => y.moneda); if (m && !delata(m.join(' ') + x.moneda, x.nombre)) suma({ ...c, edad: 11, tema: 'Geografía', texto: `¿Qué moneda se usa en ${x.nombre}?`, opciones: [x.moneda, ...m], nivel: Math.min(5, x.nivel + 1) }); }
  const f = foto(`paises/${x.nombre}`);
  if (f && x.bandera) suma({ ...c, edad: x.bandera === 1 ? 6 : 8, tema: 'Banderas', foto: f, texto: '¿De qué país es esta bandera?', opciones: [x.nombre, ...malas(x, paises, `b${x.nombre}`, mismo, (y) => y.nombre)], nivel: x.bandera, explicacion: x.capital ? `Su capital es ${x.capital}.` : '' });
}

/* ——— Comida, animales, plantas, instrumentos y objetos ——— */
const platos = lee.platos().filter((x) => bien(`platos/${x.nombre}`)); const EXTRANJERO = new Set([...paises.map((p) => p.nombre), 'Corea', 'Oriente Próximo', 'Magreb', 'Escocia', 'Venezuela y Colombia', 'Hawái']);
const origenes = [...new Set(platos.map((x) => x.origen).filter(Boolean))];
for (const x of platos) {
  const f = foto(`platos/${x.nombre}`); const c = { tema: 'Comida', sobre: x.nombre, edad: 8 }; const fuera = x.origen ? EXTRANJERO.has(x.origen) : null;
  if (f) suma({ ...c, foto: f, texto: '¿Cómo se llama esta comida?', opciones: [x.nombre, ...malas(x, platos, `l${x.nombre}`, (y) => Math.abs(x.nivel - y.nivel) / 2 + (y.origen === x.origen ? 0 : 0.4), (y) => y.nombre)], nivel: x.nivel, explicacion: x.origen ? `Es típico ${deSitio(x.origen)}.` : '' });
  if (x.origen && !delata(x.nombre, x.origen) && !/argentinas/.test(x.nombre)) suma({ ...c, texto: `¿De dónde es típico este plato: ${x.nombre.toLowerCase()}?`, opciones: [x.origen, ...malas(x, origenes.filter((o) => EXTRANJERO.has(o) === fuera).map((origen) => ({ origen })), `o${x.nombre}`, () => 0, (y) => y.origen)], nivel: x.nivel });
}
const animales = lee.animales().filter((x) => bien(`animales/${x.nombre}`));
for (const x of animales) { const f = foto(`animales/${x.nombre}`); if (f) suma({ tema: 'Naturaleza', sobre: x.nombre, edad: x.edad, foto: f, texto: '¿Qué animal es este?', opciones: [x.nombre, ...malas(x, animales, `l${x.nombre}`, (y) => (y.grupo === x.grupo ? 0 : 3) + Math.abs(x.nivel - y.nivel) / 2, (y) => y.nombre)], nivel: x.nivel, aclara: x.nivel === 1 }); }
const objetos = lee.objetos().filter((x) => bien(`objetos/${x.nombre}`)); const QUE = { instrumento: ['Música', '¿Qué instrumento es este?'], fruta: ['Comida', '¿Qué fruta es esta?'], planta: ['Naturaleza', '¿Qué planta o seta es esta?'], objeto: ['Cajón de sastre', '¿Qué objeto es este?'] };
for (const x of objetos) { const f = foto(`objetos/${x.nombre}`); if (f) suma({ tema: QUE[x.clase][0], sobre: x.nombre, edad: x.edad, foto: f, texto: QUE[x.clase][1], opciones: [x.nombre, ...malas(x, objetos.filter((y) => y.clase === x.clase), `l${x.nombre}`, (y) => Math.abs(x.nivel - y.nivel) / 2, (y) => y.nombre)], nivel: x.nivel }); }

/* ——— Videojuegos, música, marcas y personajes ——— */
const juegos = lee.videojuegos().filter((x) => bien(`videojuegos/${x.titulo}`));
for (const x of juegos) {
  const c = { tema: 'Videojuegos', anio: x.anio, sobre: x.titulo, edad: 9 };
  if (conPista(x)) suma({ ...c, texto: `¿Qué videojuego es? ${x.pista}`, opciones: [x.titulo, ...malas(x, juegos, `p${x.titulo}`, (y) => (saga(x.titulo, y.titulo) ? Infinity : siglos(x.anio, y.anio) * 2 + Math.abs(x.nivel - y.nivel) / 2), (y) => y.titulo)], nivel: x.nivel, explicacion: `Salió en ${x.anio}.` });
  suma({ ...c, edad: 12, texto: `¿En qué año salió el videojuego «${x.titulo}»?`, numero: x.anio, unidad: 'año', nivel: x.nivel + 1 });
  const m = malas(x, [...new Map(juegos.map((y) => [y.autor, y])).values()], `e${x.titulo}`, (y) => siglos(x.anio, y.anio), (y) => y.autor);
  if (m && !delata(x.titulo, x.autor)) suma({ ...c, edad: 12, texto: `¿Quién creó el videojuego «${x.titulo}»?`, opciones: [x.autor, ...m], nivel: x.nivel + 2, explicacion: `Salió en ${x.anio}.` });
}
cualAntes('Videojuegos', cada(juegos, 2), '¿Cuál de estos videojuegos salió antes?', 10);
const musica = lee.musica().filter((x) => bien(`musica/${x.titulo}`)); const artistas = [...new Map(musica.map((x) => [x.autor, x])).values()];
for (const x of musica) {
  const c = { tema: 'Música', anio: x.anio, sobre: x.titulo, edad: 10 };
  const m = malas(x, artistas, `a${x.titulo}`, (y) => (y.grupo === x.grupo ? 0 : 2.5) + siglos(x.anio, y.anio) * 1.5, (y) => y.autor);
  if (m) suma({ ...c, texto: x.disco ? `¿De quién es el disco «${x.titulo}»?` : `¿Quién canta «${x.titulo}»?`, opciones: [x.autor, ...m], nivel: x.nivel, explicacion: `Es de ${x.anio}.` });
  if (x.nivel <= 2) suma({ ...c, edad: 12, texto: `¿En qué año salió ${x.disco ? 'el disco' : 'la canción'} «${x.titulo}», ${de(x.autor)}?`, numero: x.anio, unidad: 'año', nivel: x.nivel + 2 });
}
cualAntes('Música', cada(musica.filter((x) => !x.disco), 2), '¿Cuál de estas canciones salió antes?', 12);
const marcas = lee.marcas().filter((x) => bien(`marcas/${x.nombre}`)); const patrias = [...new Set(marcas.map((x) => x.pais))];
for (const x of marcas) suma({ tema: 'Marcas y motor', sobre: x.nombre, edad: 10, texto: `¿De qué país es la marca ${x.nombre}?`, opciones: [x.pais, ...malas(x, patrias.map((pais) => ({ pais })), `n${x.nombre}`, (y) => (cont[y.pais] === cont[x.pais] ? 0 : 0.9), (y) => y.pais)], nivel: x.nivel });
const DE = { L: ['Libros', '¿En qué obra sale', libros], C: ['Cine', '¿En qué película sale', cine], S: ['Series', '¿En qué serie sale', series], V: ['Videojuegos', '¿En qué videojuego sale', juegos] };
const personajes = tabla('personajes');
for (const [nombre, obra, sexo, nivel, t] of personajes) {
  const [tema, texto, monton] = DE[t]; const x = monton.find((y) => y.titulo === obra); if (!x) { quejas.push(`personaje sin obra: ${nombre} (${obra})`); continue; }
  if (delata(nombre, obra)) { quejas.push(`personaje que delata: ${nombre}`); continue; }
  suma({ tema, anio: x.anio, sobre: obra, edad: 9, texto: `${texto} ${/^[A-ZÁÉÍÓÚÑ]/.test(nombre) && sexo ? '' : ''}${nombre}?`, opciones: [obra, ...malas(x, monton, `z${nombre}`, (y) => (saga(obra, y.titulo) ? Infinity : (y.grupo === x.grupo ? 0 : 1.5) + siglos(x.anio, y.anio)), (y) => y.titulo)], nivel: Number(nivel) });
}
const elementos = tabla('elementos').map(([nombre, simbolo, nivel]) => ({ nombre, simbolo, nivel: Number(nivel) }));
for (const x of elementos) suma({ tema: 'Ciencia e inventos', sobre: x.nombre, edad: 11, ...(semilla(x.nombre) % 2 ? { texto: `¿Cuál es el símbolo químico ${de(x.nombre.toLowerCase()).replace(/^de (?!l )/, x.nombre === 'Plata' ? 'de la ' : 'del ')}?`, opciones: [x.simbolo, ...malas(x, elementos, `s${x.nombre}`, (y) => (y.simbolo[0] === x.simbolo[0] ? 0 : 1), (y) => y.simbolo)] } : { texto: `¿Qué elemento químico tiene el símbolo ${x.simbolo}?`, opciones: [x.nombre, ...malas(x, elementos, `e${x.nombre}`, (y) => (y.simbolo[0] === x.simbolo[0] ? 0 : 1), (y) => y.nombre)] }), nivel: x.nivel });

/* ——— Escritas a mano ——— */
const MANO = { arte: 'Arte', cajon: 'Cajón de sastre', ciencia: 'Ciencia e inventos', cine: 'Cine', comida: 'Comida', cuerpo: 'Cuerpo humano', deportes: 'Deportes', espacio: 'Espacio', espana: 'España', geografia: 'Geografía', historia: 'Historia', lengua: 'Lengua y refranes', mitologia: 'Mitología', musica: 'Música', naturaleza: 'Naturaleza', series: 'Series', videojuegos: 'Videojuegos' };
for (const [archivo, tema] of Object.entries(MANO)) for (const [texto, a, b, c, d, nivel, anio, explicacion] of tabla(`preguntas/${archivo}`)) suma({ tema, texto, opciones: [a, b, c, d], nivel: Number(nivel), anio: anio ? Number(anio) : null, explicacion, edad: Number(nivel) === 1 ? 8 : 10 });
for (const [tema, texto, a, b, c, d, nivel, anio, explicacion] of tabla('preguntas/dificiles')) suma({ tema, texto, opciones: [a, b, c, d], nivel: Number(nivel), anio: anio ? Number(anio) : null, explicacion, edad: 12 });
for (const [tema, texto, numero, unidad, nivel, anio, explicacion] of tabla('cifras')) suma({ tema, texto, numero: Number(numero), unidad, nivel: Number(nivel), anio: anio ? Number(anio) : null, explicacion, edad: 9 });

/* Lo que ya estaba en los otros paquetes no se repite. */
const palabras = (t) => new Set(llano(t).split(' ').filter((w) => w.length > 3));
const otras = ['base', 'banderas', 'cifras'].flatMap((p) => JSON.parse(readFileSync(new URL(`../paquetes/${p}.json`, import.meta.url), 'utf8')));
/** Hablan de títulos distintos o de años distintos: se parecen, pero no son la misma. */
const otraCosa = (p, q) => {
  const titulo = /«([^»]+)»/.exec(p.texto)?.[1]; const otro = /«([^»]+)»/.exec(q.texto)?.[1];
  if (titulo && !llano(q.texto).includes(llano(titulo)) && (!otro || !llano(p.texto).includes(llano(otro))) && p.numero === undefined) return true;
  const n = (t) => (t.match(/\d{4}/g) ?? []).join(); return n(p.texto) !== '' && n(q.texto) !== '' && n(p.texto) !== n(q.texto);
};
const igual = (p, q) => { if (!!p.imagen !== !!q.imagen || otraCosa(p, q)) return false; if (p.imagen) return p.imagen === q.imagen && p.texto === q.texto; const b1 = llano(String(p.opciones?.[0] ?? p.numero)), b2 = llano(String(q.opciones?.[0] ?? q.numero)); if (b1 !== b2 && !(b1.length > 3 && b2.length > 3 && (b1.includes(b2) || b2.includes(b1)))) return false; const a = palabras(p.texto), b = palabras(q.texto); const n = [...a].filter((w) => b.has(w)).length; return n / Math.max(1, Math.min(a.size, b.size)) >= 0.6; };
const claves = new Set(); const buenas = [];
for (const p of P) {
  const k = llano(`${p.texto}|${p.opciones?.[0] ?? p.numero}|${p.imagen ?? ''}`); if (claves.has(k)) { quejas.push(`repetida: ${p.texto}`); continue; }
  const o = otras.find((q) => igual(p, q)); if (o) { quejas.push(`ya estaba: ${p.texto} = ${o.texto}`); continue; }
  claves.add(k); buenas.push(p);
}
/* Dentro del paquete: misma pregunta con otras palabras. */
const mano = buenas.filter((p) => !p.sobre); const fuera = new Set();
for (const p of mano) { const o = buenas.find((q) => q !== p && !fuera.has(q) && !fuera.has(p) && q.tema === p.tema && igual(p, q)); if (o) { fuera.add(p); quejas.push(`casi igual: ${p.texto} = ${o.texto}`); } }
const final = buenas.filter((p) => !fuera.has(p));
writeFileSync(new URL('../paquetes/enciclopedia.json', import.meta.url), `[\n${final.map((p) => JSON.stringify(p)).join(',\n')}\n]\n`);
if (process.argv.includes('--quejas')) console.log(quejas.join('\n'));
const cuenta = (f) => Object.entries(final.reduce((m, p) => { const k = f(p); m[k] = (m[k] ?? 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ');
console.log(`${final.length} preguntas (${final.filter((p) => p.imagen).length} con foto, ${final.filter((p) => !p.opciones).length} de número, ${final.filter((p) => p.anio !== undefined).length} con año)\nTemas: ${cuenta((p) => p.tema)}\nDificultad: ${cuenta((p) => p.dificultad)}`);
