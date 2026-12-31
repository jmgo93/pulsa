/** Lee las fichas escritas a mano: una línea por cosa y barras entre los campos. */
import { readFileSync } from 'node:fs';
export const llano = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/[^a-z0-9ñ]+/g, ' ').trim();
export const tabla = (nombre) => readFileSync(new URL(`./fichas/${nombre}.txt`, import.meta.url), 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('#')).map((l) => l.split('|').map((c) => c.trim()));
const n = (t) => (t ? Number(t) : null);
export const lee = {
  cine: () => tabla('cine').map(([titulo, anio, autor, grupo, nivel, pista]) => ({ titulo, anio: n(anio), autor, grupo, nivel: n(nivel), pista })),
  series: () => tabla('series').map(([titulo, anio, pais, grupo, nivel, pista]) => ({ titulo, anio: n(anio), pais, grupo, nivel: n(nivel), pista })),
  libros: () => tabla('libros').map(([titulo, autor, anio, grupo, nivel, pista]) => ({ titulo, autor, anio: n(anio), grupo, nivel: n(nivel), pista })),
  arte: () => tabla('arte').map(([titulo, autor, donde, nivel, art]) => ({ titulo, autor, donde: donde === '-' ? null : donde, nivel: n(nivel), art })),
  esculturas: () => tabla('esculturas').map(([titulo, autor, donde, nivel, art]) => ({ titulo, autor: autor === '-' ? null : autor, donde, nivel: n(nivel), art })),
  gente: () => tabla('gente').map(([nombre, tema, oficio, sexo, nivel, pista, art]) => ({ nombre, tema, oficio, sexo, nivel: n(nivel), pista, art })),
  monumentos: () => tabla('monumentos').map(([nombre, ciudad, pais, nivel, art]) => ({ nombre, ciudad, pais: pais === '-' ? null : pais, nivel: n(nivel), art })),
  espana: () => tabla('espana').map(([nombre, lugar, nivel, art]) => ({ nombre, lugar: lugar === '-' ? null : lugar, nivel: n(nivel), art })),
  platos: () => tabla('platos').map(([nombre, origen, foto, nivel, art]) => ({ nombre, origen: origen === '-' ? null : origen, foto: foto === 's', nivel: n(nivel), art })),
  animales: () => tabla('animales').map(([nombre, grupo, nivel, edad, art]) => ({ nombre, grupo, nivel: n(nivel), edad: n(edad), art })),
  objetos: () => tabla('otros_fotos').map(([nombre, clase, nivel, edad, art]) => ({ nombre, clase, nivel: n(nivel), edad: n(edad), art })),
  videojuegos: () => tabla('videojuegos').map(([titulo, anio, autor, nivel, pista]) => ({ titulo, anio: n(anio), autor, nivel: n(nivel), pista })),
  musica: () => tabla('musica').map(([titulo, tipo, autor, anio, grupo, nivel, art]) => ({ titulo, disco: tipo === 'd', autor, anio: n(anio), grupo, nivel: n(nivel), art })),
  paises: () => tabla('paises').map(([nombre, capital, continente, nivel, moneda, bandera, art]) => ({ nombre, capital: capital === '-' ? null : capital, continente, nivel: n(nivel), moneda: moneda === '-' ? null : moneda, bandera: bandera === '-' ? null : n(bandera), art })),
  marcas: () => tabla('marcas').map(([nombre, pais, sector, nivel, art]) => ({ nombre, pais, sector, nivel: n(nivel), art })),
};
const con = (art, titulo, ...formas) => (art ? [art] : [titulo, ...formas.map((f) => `${titulo} (${f})`)]);
/** Qué se busca de cada ficha y qué tiene que cuadrar. */
export const fichas = () => { const otros = new Map(tabla('articulos').map(([clave, t]) => [clave, t.split(';')])); return todas().map((x) => (otros.has(x.clave) ? { ...x, otros: otros.get(x.clave) } : x)); };
const todas = () => [
  ...lee.cine().map((x) => ({ clave: `cine/${x.titulo}`, articulos: con('', x.titulo, 'película', `película de ${x.anio}`, 'película estadounidense', 'película española'), anio: x.anio, fechas: ['P577', 'P571'], casa: [[x.autor, 'P57']] })),
  ...lee.series().map((x) => ({ clave: `series/${x.titulo}`, articulos: con('', x.titulo, 'serie de televisión', 'serie', `serie de televisión de ${x.anio}`, 'anime', 'serie animada', 'miniserie'), anio: x.anio, fechas: ['P580', 'P577', 'P571', 'P1191'], casa: [[x.pais, 'P495']] })),
  ...lee.libros().map((x) => ({ clave: `libros/${x.titulo}`, articulos: con('', x.titulo, 'novela', 'libro', 'obra de teatro', `novela de ${x.anio}`, 'cuento', x.autor), anio: x.anio, fechas: ['P577', 'P571', 'P1191'], holgura: 2, casa: [[x.autor, 'P50', 'P170']] })),
  ...lee.arte().map((x) => ({ clave: `arte/${x.titulo}`, articulos: con(x.art, x.titulo), casa: [[x.autor, 'P170']], foto: true })),
  ...lee.esculturas().map((x) => ({ clave: `esculturas/${x.titulo}`, articulos: con(x.art, x.titulo), casa: x.autor ? [[x.autor, 'P170']] : [], foto: true })),
  ...lee.gente().map((x) => ({ clave: `gente/${x.nombre}`, articulos: con(x.art, x.nombre), es: ['Q5'], foto: true })),
  ...lee.monumentos().map((x) => ({ clave: `monumentos/${x.nombre}`, articulos: con(x.art, x.nombre), casa: x.pais ? [[x.pais, 'P17']] : [], foto: true })),
  ...lee.espana().map((x) => ({ clave: `espana/${x.nombre}`, articulos: con(x.art, x.nombre), foto: true })),
  ...lee.platos().map((x) => ({ clave: `platos/${x.nombre}`, articulos: con(x.art, x.nombre, 'gastronomía', 'comida'), foto: x.foto })),
  ...lee.animales().map((x) => ({ clave: `animales/${x.nombre}`, articulos: con(x.art, x.nombre), foto: true })),
  ...lee.objetos().map((x) => ({ clave: `objetos/${x.nombre}`, articulos: con(x.art, x.nombre), foto: true })),
  ...lee.videojuegos().map((x) => ({ clave: `videojuegos/${x.titulo}`, articulos: con('', x.titulo, 'videojuego', `videojuego de ${x.anio}`), anio: x.anio, fechas: ['P577', 'P571'], casa: [[x.autor, 'P178', 'P123', 'P170', 'P287', 'P162']] })),
  ...lee.musica().map((x) => ({ clave: `musica/${x.titulo}`, articulos: con(x.art, x.titulo, 'canción', `canción de ${x.autor}`, 'álbum'), anio: x.anio, fechas: ['P577', 'P571', 'P10135'], casa: [[x.autor, 'P175']] })),
  ...lee.paises().map((x) => ({ clave: `paises/${x.nombre}`, articulos: con(x.art, x.nombre), casa: x.capital ? [[x.capital, 'P36']] : [], foto: x.bandera !== null, laFoto: 'P41' })),
  ...lee.marcas().map((x) => ({ clave: `marcas/${x.nombre}`, articulos: con(x.art, x.nombre, 'empresa', 'marca'), casa: [[x.pais, 'P17', 'P495', 'P159']] })),
];
