import type { Vista, VistaJugador } from '../dominio/vistas.ts';
import { conecta } from '../web/conexion.ts';
import type { Mensaje, Tubo } from '../web/conexion.ts';
import { vigia } from '../web/despierto.ts';
import { COLORES, LETRAS, corazones, figura, forma, h, pon } from '../web/dom.ts';
import { PREMIOS, seguro } from '../modos/escalera.ts';
import { T } from '../web/textos.ts';
import { creaOtraMusica, nivelDe } from './musica.ts';
import type { Cancion, FalloMusica } from './musica.ts';
import { qr } from './qr.ts';
import { creaSonido } from './sonido.ts';
import type { Musica, TraeVoz } from './sonido.ts';

export type OpcionesPantalla = {
  readonly tubo: () => Tubo;
  readonly enlace: (url: string, codigo: string) => string;
  readonly rotulo: (url: string) => string;
  /** Problema de red que hay que enseñar, si lo hay. */
  readonly aviso: () => string | null;
  readonly voz: TraeVoz;
  /** Dirección con la que pedir la imagen de la pregunta. */
  readonly imagen: (id: string) => string | Promise<string>;
  /** Las canciones propias que hay a mano. */
  readonly canciones: () => Promise<readonly Cancion[]>;
  /** Las canciones también pueden sonar en el móvil que lleva el mando. */
  readonly cancionesEnMovil: boolean;
  /** Botón para guardar canciones en este mismo aparato, si se puede. */
  readonly guardaCanciones?: (hecho: () => void) => HTMLElement;
  /** Página del editor, si este equipo puede abrirla. */
  readonly editor: string | null;
  readonly quienPuede: string;
  /** Solo si la partida la lleva otro aparato. */
  readonly ajena?: {
    /** Qué enseñar mientras no hay partida. */
    readonly espera: () => HTMLElement;
    readonly recibe: (m: Mensaje) => void;
    readonly perdida: string;
    readonly perdidaSub: string;
  };
};
export type Pantalla = { readonly manda: (tipo: string, datos?: unknown) => void; /** Vuelve a pintar la espera. */ readonly redibuja: () => void; };

export const arrancaPantalla = (o: OpcionesPantalla): Pantalla => {
const cuerpo = document.getElementById('plato') as HTMLElement;
const capa = document.getElementById('capa') as HTMLElement;
const guirnalda = document.getElementById('guirnalda') as HTMLElement;
const fondo = document.getElementById('fondo') as HTMLVideoElement;
const sonido = creaSonido(o.voz);
const hueco = document.createElement('div');
hueco.id = 'tubo';
document.body.appendChild(hueco);
const despierta = vigia(fondo);
const X = T.pantalla;

let v: Vista | null = null;
let unida = false;
let encendido = false;
let escena = '';
let clave = '';
let listaPara = '';
let ultimoSegundo = -1;

/** YouTube pide un reproductor a la vista de 200 × 200 píxeles por lo menos, sin nada encima: el juego se aparta y le deja sitio. */
const anchoTubo = (): number => (hueco.className === 'visible' ? Math.max(200, Math.round(window.innerWidth / 8)) : 0);
const escala = (): void => {
  const tubo = anchoTubo();
  const libre = window.innerWidth - (tubo ? tubo + 20 : 0);
  document.documentElement.style.fontSize = `${Math.min(libre / 192, window.innerHeight / 108)}px`;
  hueco.style.width = `${tubo}px`;
  ['todo', 'capa'].forEach((id) => { const e = document.getElementById(id); if (e) e.style.width = tubo ? `${libre}px` : ''; });
};
window.addEventListener('resize', escala);
escala();

/* Guirnalda: es a la vez decorado y cuenta atrás. Se apaga bombilla a bombilla. */
const BOMBILLAS = 24;
const bombillas = Array.from({ length: BOMBILLAS }, (_x, i) => {
  const x = (i + 0.5) / BOMBILLAS;
  const y = 1.2 + 4.6 * Math.abs(Math.sin(x * Math.PI * 4));
  const b = h('i.bombilla', { style: `left:${x * 100}%;top:${y}rem` });
  guirnalda.appendChild(b);
  return b;
});
const luces = (cuantas: number, apuro: boolean): void => {
  bombillas.forEach((b, i) => { const c = `bombilla${i < cuantas ? ' viva' : ''}`; if (b.className !== c) b.className = c; });
  guirnalda.className = apuro ? 'apuro' : '';
};

const conexion = conecta({
  tubo: o.tubo,
  saluda: () => ({ papel: 'pantalla' }),
  recibe: (m: Mensaje) => {
    if (m.tipo === 'vista') { const antes = v; v = m.vista; pinta(antes, m.vista); }
    else if (m.tipo === 'gesto') saluda(m.quien);
    else if (m.tipo === 'canciones') miraCanciones();
    o.ajena?.recibe(m);
  },
  estado: (u) => {
    unida = u;
    if (u) { listaPara = ''; avisaSonido(); miraCanciones(); }
    else { sonido.calla(); sonido.musica(null); clave = ''; }
    pintaCapa();
  },
});
let canciones = 0;
let falloMusica: FalloMusica | null = null;
const avisaMusica = (): void => conexion.manda('musica', { canciones, fallo: falloMusica });
const otra = creaOtraMusica({ hueco, callaSinCanciones: o.cancionesEnMovil, falla: (f) => { if (f === falloMusica) return; falloMusica = f; avisaMusica(); escala(); if (v) sonido.musica(musicaDe(v)); } });
const miraCanciones = (): void => { o.canciones().then((cs) => { canciones = cs.length; otra.canciones(cs); avisaMusica(); }, () => avisaMusica()); };
const avisaSonido = (): void => conexion.manda('sonido', { si: encendido && sonido.suena() });

let agrandada = false;
const agranda = (): void => {
  if (agrandada || window.parent !== window) return;
  agrandada = true;
  const d = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
  try {
    if (d.requestFullscreen) { const p = d.requestFullscreen() as Promise<void> | undefined; if (p) p.catch(() => undefined); }
    else if (d.webkitRequestFullscreen) d.webkitRequestFullscreen();
  } catch { /* la tele no lo permite: se juega igual */ }
};
const alumbra = (): void => {
  if (encendido) return;
  encendido = true;
  escena = '';
  clave = '';
  if (v) pinta(null, v); else redibuja();
  setTimeout(() => { sonido.efecto('acierto'); avisaSonido(); pintaCapa(); }, 350);
};
const enciende = (): void => { sonido.enciende(); agranda(); alumbra(); };
const redibuja = (): void => { if (!v) { escena = ''; pon(cuerpo, o.ajena ? o.ajena.espera() : pApagado()); const b = cuerpo.querySelector('button'); if (b) b.focus(); } };
document.addEventListener('click', enciende);
document.addEventListener('keydown', (e) => { if (e.key !== 'F5' && e.key !== 'F12') enciende(); });

/** Alguien ha tocado su personaje en el móvil: salta en la tele, esté donde esté. */
const saluda = (id: string): void => {
  const fs = Array.prototype.filter.call(cuerpo.querySelectorAll('[data-id]'), (e: HTMLElement) => e.getAttribute('data-id') === id) as HTMLElement[];
  const f = fs[0]?.querySelector('.figura');
  if (!f) return;
  f.classList.remove('salta');
  void (f as HTMLElement).offsetWidth;
  f.classList.add('salta');
  if (encendido) sonido.saludo((v?.jugadores ?? []).map((j) => j.id).indexOf(id));
};

const quien = (x: Vista, id: string | null): VistaJugador | undefined => x.jugadores.filter((j) => j.id === id)[0];
const ficha = (j: VistaJugador, clase = ''): HTMLElement => h(`div.ficha${clase}${j.conectado ? '' : '.ausente'}`, { 'data-id': j.id }, figura(j.figura, j.color), h('b', {}, j.nombre));
const juegan = (x: Vista): readonly VistaJugador[] => x.jugadores.filter((j) => !j.presenta);

const pApagado = (): HTMLElement => h('section.apagado', {}, h('h1.marca', {}, T.marca), h('button.boton', { type: 'button', autofocus: true }, X.encender), h('p', {}, X.encenderAyuda), o.editor ? h('a.enlace', { href: o.editor, click: (e) => e.stopPropagation(), keydown: (e) => e.stopPropagation() }, X.editor) : null, o.guardaCanciones?.(miraCanciones) ?? null, h('p.guardia', { id: 'guardia' }));

const pEquipos = (x: Vista): HTMLElement =>
  h(`div.bandos${x.ajustes.equipos > 3 ? '.seis' : ''}`, {}, ...Array.from({ length: x.ajustes.equipos }, (_y, e) => {
    const gente = juegan(x).filter((j) => j.equipo === e);
    return h('div.bando', { style: `border-color:${COLORES[e] ?? ''}` }, h('b.nombre', { style: `color:${COLORES[e] ?? ''}` }, T.equipos[e] ?? ''), h(`div.fichas${gente.length > 6 ? '.muchas' : '.varias'}`, {}, ...gente.map((j) => ficha(j))));
  }));

const pSala = (x: Vista): HTMLElement => {
  const url = x.direcciones[x.direccion] ?? x.direcciones[0];
  const manda = x.jugadores.filter((j) => j.anfitrion)[0];
  const n = x.jugadores.length;
  return h('section.sala', {},
    h('div.invita', {},
      h('h2', {}, X.escanea),
      ...(url
        ? [qr(o.enlace(url, x.codigo)), h('p.chico', {}, X.oEscribe), h('p.url', {}, o.rotulo(url)), h('p.codigo', {}, h('span', {}, X.codigo), h('b', {}, x.codigo))]
        : [h('p.sinred', {}, X.sinRed)]),
    ),
    h('div.gente', {},
      h('h1.marca', {}, T.marca),
      n === 0 ? h('p.vacio', {}, X.vacio) : x.ajustes.equipos ? pEquipos(x) : h(`div.fichas${n > 24 ? '.muchas' : n > 10 ? '.varias' : ''}`, {}, ...x.jugadores.map((j) => ficha(j))),
      h('p.pie', {}, manda ? X.empieza(manda.nombre) : o.quienPuede),
      h('p.guardia', { id: 'guardia' }),
      x.direcciones.length > 1 ? h('button.discreto', { type: 'button', click: () => conexion.manda('direccion') }, X.cambiar) : null,
    ),
  );
};

const pPresenta = (x: Vista): HTMLElement => h(`section.presenta${x.modo?.vuelve ? '.vuelve' : ''}`, {}, x.paso.juegos > 1 && !x.oro ? h('p.chico', {}, X.juego(x.paso.juego, x.paso.juegos)) : null, h('h1', {}, x.modo?.nombre ?? ''), h('p', {}, x.modo?.explicacion ?? ''), x.oro ? h('div.fichas', {}, ...x.jugadores.filter((j) => (x.oro ?? []).indexOf(j.id) >= 0).map((j) => ficha(j))) : null);
const rotuloPregunta = (x: Vista): string => (x.juego?.tipo === 'bomba' ? X.bomba(x.juego.bomba, x.juego.bombas) : x.oro ? (x.modo?.nombre ?? '') : X.pregunta(x.paso.pregunta, x.paso.preguntas));
const pPrepara = (x: Vista): HTMLElement =>
  x.juego?.tipo === 'apuesta'
    ? h('section.prepara.apuestan', {}, h('p.cinta', {}, h('span', {}, rotuloPregunta(x)), h('b.reloj', { id: 'reloj' }), h('span', {}, x.modo?.nombre ?? '')), h('h1', {}, x.pregunta?.tema ?? ''), h('h2', {}, X.apostad), h('p.chico', {}, X.apostadSub), h('div.presentes', { id: 'presentes' }, ...conFichas(x).map((j) => ficha(j))))
    : h('section.prepara', {}, h('p', {}, rotuloPregunta(x)), h('h1', {}, x.pregunta?.tema ?? ''), x.modo?.id === 'pulsador' ? h('p.chico', {}, X.atento) : null);

/* ---- Imagen de la pregunta ---- */
let foto: { readonly id: string; readonly img: HTMLImageElement; paso: number } | null = null;
/** Con mala conexión, mejor otra pregunta que hacer esperar a todos. */
const ESPERA_FOTO_MS = 6500;
const traeFoto = (id: string, lista: (hay: boolean) => void): void => {
  if (foto?.id === id) return lista(foto.img.naturalWidth > 0);
  const img = new Image();
  foto = { id, img, paso: -1 };
  let hecho = false;
  const fin = (hay: boolean) => (): void => { if (!hecho) { hecho = true; lista(hay); } };
  img.onload = fin(true);
  img.onerror = fin(false);
  setTimeout(fin(false), ESPERA_FOTO_MS);
  /* A la web de la foto no le hace falta saber desde dónde se pide. */
  (img as { referrerPolicy?: string }).referrerPolicy = 'no-referrer';
  const url = o.imagen(id);
  if (typeof url === 'string') img.src = url;
  else url.then((u) => { img.src = u; }, fin(false));
};
const PASOS = 14;
/** Dibuja la imagen en un lienzo. `claro`, de 0 a 1: con menos, los cuadros son más grandes. */
const pintaFoto = (claro: number): void => {
  const lienzo = document.getElementById('foto') as HTMLCanvasElement | null;
  if (!lienzo || !foto || !foto.img.naturalWidth) return;
  const paso = claro >= 1 ? PASOS : Math.floor(claro * PASOS);
  if (foto.paso === paso && lienzo.getAttribute('data-paso') === String(paso)) return;
  foto.paso = paso;
  lienzo.setAttribute('data-paso', String(paso));
  const { img } = foto;
  const k = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight));
  /* Los dibujos vectoriales pueden ser diminutos: se agrandan para que no salgan borrosos. */
  const w = Math.max(1, Math.round(img.naturalWidth * (img.naturalWidth < 400 ? 900 / img.naturalWidth : k)));
  const alto = Math.max(1, Math.round((w * img.naturalHeight) / img.naturalWidth));
  if (lienzo.width !== w || lienzo.height !== alto) { lienzo.width = w; lienzo.height = alto; }
  const c = lienzo.getContext('2d');
  if (!c) return;
  if (paso >= PASOS) { c.imageSmoothingEnabled = true; c.clearRect(0, 0, w, alto); c.drawImage(img, 0, 0, w, alto); return; }
  const n = Math.max(1, Math.round(6 * Math.pow(1.36, paso)));
  const chico = document.createElement('canvas');
  chico.width = Math.min(w, n);
  chico.height = Math.max(1, Math.round((chico.width * alto) / w));
  chico.getContext('2d')?.drawImage(img, 0, 0, chico.width, chico.height);
  c.imageSmoothingEnabled = false;
  c.clearRect(0, 0, w, alto);
  c.drawImage(chico, 0, 0, w, alto);
};
const claridad = (x: Vista, t: number): number =>
  !x.pregunta?.aclara || x.solucion ? 1 : x.fase === 'leer' ? 0 : x.fase === 'abrir' ? Math.min(0.99, Math.max(0, (t - x.abierto) / (x.segundos * 1000))) : (foto?.paso ?? 0) / PASOS;

/* ---- Pregunta ---- */
const conFichas = (x: Vista): readonly VistaJugador[] => juegan(x).filter((j) => !x.oro || x.oro.indexOf(j.id) >= 0);
const pPregunta = (x: Vista): HTMLElement => {
  const p = x.pregunta;
  const n = p?.texto.length ?? 0;
  const largo = n > 85 ? '.larga' : n > 52 && p?.imagen ? '.larga' : '';
  const opciones = p?.opciones ? h('ol.opciones', {}, ...p.opciones.map((texto, i) => h(`li.opcion.o${i}`, { 'data-i': i }, forma(i), h('b', {}, LETRAS[i] ?? ''), h(`span.texto${texto.length > 26 ? '.apretado' : ''}`, {}, texto), h('span.cuenta', {})))) : null;
  return h(`section.pregunta.${x.modo?.id ?? 'todos'}${p?.opciones ? '.con' : ''}${p?.imagen ? '.confoto' : ''}`, {},
    h('p.cinta', {}, h('span', {}, rotuloPregunta(x)), h('b.reloj', { id: 'reloj' }), h('span', {}, p?.tema ?? '')),
    h(`h1.enunciado${largo}`, {}, p?.texto ?? ''),
    h('div.turno', { id: 'turno' }),
    h('div.zona', {}, p?.imagen ? h('div.marco', {}, h('canvas', { id: 'foto', role: 'img', 'aria-label': 'Imagen de la pregunta' }), h('small', { id: 'credito' })) : null, x.modo?.id === 'cifras' ? h('div.cifra', { id: 'cifra' }) : x.modo?.id === 'trola' ? h('div.trolas', { id: 'trolas' }) : opciones),
    h('p.explica', { id: 'explica' }),
    x.modo?.id === 'escalera' ? h('aside.escalones', { id: 'escalones' }) : h('div.presentes', { id: 'presentes' }, ...conFichas(x).map((j) => ficha(j))),
  );
};

/** Escalones de arriba abajo, con cada personaje en el suyo. */
const pintaEscalones = (x: Vista): void => {
  const lugar = document.getElementById('escalones');
  const g = x.juego;
  if (!lugar || g?.tipo !== 'escalera') return;
  const k = JSON.stringify([g.peldanos, x.fase === 'abrir' || x.fase === 'leer' ? g.respondieron : 0, x.jugadores.map((j) => j.conectado)]);
  if (lugar.getAttribute('data-k') === k) return;
  lugar.setAttribute('data-k', k);
  const en = (n: number, grada: boolean): HTMLElement[] => g.peldanos.filter((p) => p.nivel === n && (p.estado === 'planta' || p.estado === 'cae') === grada).map((p) => {
    const j = quien(x, p.quien);
    return j ? h(`span.en${g.respondieron.indexOf(j.id) >= 0 && !x.solucion ? '.hecho' : ''}${grada ? '.fuera' : ''}${j.conectado ? '' : '.ausente'}`, { 'data-id': j.id }, figura(j.figura, j.color)) : h('span');
  });
  const fila = (n: number): HTMLElement => {
    const gente = [...en(n, false), ...en(n, true)];
    return h(`div.escalon${n > 0 && seguro(n) === n ? '.seguro' : ''}`, {}, h('b', {}, n === 0 ? '' : T.puntos(PREMIOS[n - 1] ?? 0)), h(`div.ahi${gente.length > 5 ? '.apretados' : ''}`, {}, ...gente));
  };
  lugar.className = `escalones${g.niveles > 10 ? ' altos' : ''}`;
  pon(lugar, ...Array.from({ length: g.niveles + 1 }, (_y, i) => fila(g.niveles - i)));
};

const pintaCifra = (x: Vista): void => {
  const lugar = document.getElementById('cifra');
  const g = x.juego;
  if (!lugar || g?.tipo !== 'cifras') return;
  const k = g.lista ? 'lista' : 'espera';
  if (lugar.getAttribute('data-k') === k) return;
  lugar.setAttribute('data-k', k);
  const unidad = x.pregunta?.unidad ?? '';
  if (!g.lista || x.solucion?.numero == null) return pon(lugar, h('p.pide', {}, X.escribid));
  pon(lugar, h('strong', {}, T.cifra(x.solucion.numero, unidad)),
    h('ol.cercanas', {}, ...g.lista.slice(0, 6).map((l, i) => {
      const j = quien(x, l.quien);
      return h(`li${l.puesto > 0 ? '.gana' : ''}`, { style: `animation-delay:${500 + i * 160}ms` }, j ? figura(j.figura, j.color) : null, h('span', {}, j?.nombre ?? ''), h('b', {}, T.cifra(l.valor, unidad === 'año' ? 'año' : '')));
    })));
};

/* ---- La trola ---- */
const nombres = (x: Vista, ids: readonly string[]): string => { const ns = ids.map((id) => quien(x, id)?.nombre ?? '').filter((n) => n); return ns.length > 3 ? `${ns.slice(0, 2).join(', ')} y ${ns.length - 2} más` : ns.length > 1 ? `${ns.slice(0, -1).join(', ')} y ${ns[ns.length - 1] ?? ''}` : (ns[0] ?? ''); };
const pintaTrolas = (x: Vista): void => {
  const lugar = document.getElementById('trolas');
  const g = x.juego;
  if (!lugar || g?.tipo !== 'trola') return;
  const k = g.quien ? 'quien' : g.textos ? 'vota' : 'escribe';
  if (lugar.getAttribute('data-k') === k) return;
  lugar.setAttribute('data-k', k);
  const { textos } = g;
  if (!textos) return pon(lugar, h('h2', {}, X.inventad), h('p.pide', {}, X.inventadSub));
  lugar.className = `trolas${textos.length > 6 ? ' muchas' : ''}`;
  pon(lugar, h('h2', {}, X.buscad), h('ul', {}, ...textos.map((t, i) => {
    const q = g.quien?.[i];
    const pie = q ? h('small', {}, q.verdad ? X.verdad : q.autores.length ? X.deQuien(nombres(x, q.autores)) : X.delJuego) : null;
    return h(`li${q ? (q.verdad ? '.cierta' : '.falsa') : ''}`, {}, h('b', {}, String(i + 1)), h('div', {}, h('span', {}, t), pie),
      q ? h('div.pican', {}, ...q.votos.slice(0, 6).map((id) => { const j = quien(x, id); return j ? figura(j.figura, j.color) : null; }), q.votos.length > 6 ? h('i', {}, `+${q.votos.length - 6}`) : null) : null);
  })));
};

/* ---- Clasificación y podio ---- */
type Fila = { readonly id: string; readonly nombre: string; readonly color: number; readonly figura: number | null; readonly puntos: number; readonly puesto: number; readonly sube: number; readonly gana: number };
/** Lo que compite: personas o, jugando por equipos, equipos. */
const filas = (x: Vista): readonly Fila[] => {
  const todas: Fila[] = x.equipos.length
    ? x.equipos.map((e) => ({ id: e.id, nombre: T.equipos[e.equipo] ?? '', color: e.equipo, figura: null, puntos: e.puntos, puesto: e.puesto, sube: e.sube, gana: e.gana }))
    : juegan(x).map((j) => ({ id: j.id, nombre: j.nombre, color: j.color, figura: j.figura, puntos: j.puntos, puesto: j.puesto, sube: j.sube, gana: j.gana }));
  return todas.sort((a, b) => b.puntos - a.puntos || a.nombre.localeCompare(b.nombre));
};
const dibujoDe = (f: Fila, x: Vista): HTMLElement => (f.figura === null ? h('span.pina', {}, ...juegan(x).filter((j) => j.equipo === f.color).slice(0, 4).map((j) => h('span', { 'data-id': j.id }, figura(j.figura, j.color)))) : h('span.solo', { 'data-id': f.id }, figura(f.figura, f.color)));

const pPuntos = (x: Vista): HTMLElement => {
  const orden = filas(x);
  const max = Math.max(1, orden[0]?.puntos ?? 1);
  return h(`section.clasifica${orden.length <= 5 ? '.pocos' : ''}`, {},
    h('h2', {}, X.clasificacion),
    h('ol', {}, ...orden.slice(0, 8).map((j, i) => {
      const barra = h('i.barra', { style: `background:${COLORES[j.color] ?? ''};transform:scaleX(${(Math.max(0, j.puntos) / max).toFixed(3)})` });
      return h('li', { style: `animation-delay:${i * 70}ms` }, h('b.puesto', {}, String(j.puesto)), dibujoDe(j, x), h('div.linea', {}, h('span', {}, j.nombre), barra),
        h('span.cambio', {}, j.gana > 0 ? `+${T.puntos(j.gana)}` : j.gana < 0 ? T.puntos(j.gana) : ''), h(`span.sube${j.sube > 0 ? '.si' : j.sube < 0 ? '.no' : ''}`, {}, j.sube > 0 ? `▲${j.sube}` : j.sube < 0 ? `▼${-j.sube}` : ''), h('b.total', {}, T.puntos(j.puntos)));
    })),
    orden.length > 8 ? h('p.chico', {}, `y ${orden.length - 8} más`) : null,
  );
};

const confeti = (): HTMLElement => h('div.confeti', { 'aria-hidden': 'true' }, ...Array.from({ length: 48 }, (_x, i) => h('i', { style: `left:${(i * 37) % 100}%;background:${COLORES[i % COLORES.length] ?? ''};animation-delay:${2200 + ((i * 173) % 2600)}ms;animation-duration:${3200 + ((i * 311) % 2400)}ms` })));
const pPodio = (x: Vista): HTMLElement => {
  const orden = filas(x);
  const cajon = (i: number): HTMLElement | null => { const j = orden[i]; return j ? h(`div.cajon.c${i + 1}`, {}, dibujoDe(j, x), h('b', {}, j.nombre), h('div.bloque', {}, h('strong', {}, String(j.puesto)), h('span', {}, T.puntos(j.puntos)))) : null; };
  return h('section.podio', {},
    h('div.cajones', {}, cajon(1), cajon(0), cajon(2)),
    h('div.premios', {}, ...x.premios.map((p) => h('p', {}, h('span', {}, p.titulo), h('b', {}, quien(x, p.quien)?.nombre ?? ''), h('span', {}, p.dato))), h('p.chico', {}, X.otraVez)),
    confeti(),
  );
};

const enPregunta = (x: Vista): boolean => ['leer', 'abrir', 'cerrar', 'revelar'].indexOf(x.fase) >= 0;

const claveEscena = (x: Vista): string => {
  /* Si la lleva un móvil, el código para entrar sale sin esperar a que alguien coja el mando de la tele. */
  return !encendido && !o.ajena && x.fase === 'sala' ? 'apagado' : claveViva(x);
};
const claveViva = (x: Vista): string => {
  if (x.fase === 'sala') return `sala|${x.jugadores.map((j) => `${j.id}${j.conectado}${j.anfitrion}${j.equipo}${j.presenta}`).join()}|${x.ajustes.equipos}|${x.direcciones.join()}|${x.direccion}|${x.codigo}`;
  if (x.fase === 'preparar' && x.juego?.tipo === 'apuesta') return `apuesta|${x.numero}|${juegan(x).map((j) => j.id).join()}`;
  if (enPregunta(x)) return `pregunta|${x.numero}|${x.pregunta?.opciones ? 1 : 0}|${juegan(x).map((j) => j.id).join()}`;
  if (x.fase === 'puntos') return `puntos|${x.numero}|${filas(x).map((j) => j.puntos).join()}`;
  if (x.fase === 'podio') return `podio|${filas(x).map((j) => j.puntos).join()}`;
  /* En ráfaga no hay cortinilla: la pregunta anterior se queda hasta que llega la siguiente. */
  if (x.fase === 'preparar' && x.modo?.rafaga && escena.indexOf('pregunta|') === 0) return escena;
  return `${x.fase}|${x.numero}`;
};

const dibuja = (x: Vista, k: string): HTMLElement =>
  k === 'apagado' ? pApagado() : x.fase === 'sala' ? pSala(x) : x.fase === 'presentacion' ? pPresenta(x) : x.fase === 'preparar' ? pPrepara(x) : x.fase === 'puntos' ? pPuntos(x) : x.fase === 'podio' ? pPodio(x) : pPregunta(x);

const HECHO = ['todos', 'cifras', 'vidas', 'trola'];
const signo = (n: number): string => (n > 0 ? `+${T.puntos(n)}` : T.puntos(n));
/** La fila de abajo: quién ha contestado, quién acierta y lo propio de cada juego. */
const retocaPresentes = (x: Vista): void => {
  const j = x.juego;
  const sol = x.solucion;
  Array.prototype.forEach.call(cuerpo.querySelectorAll('#presentes .ficha'), (e: HTMLElement) => {
    const id = e.getAttribute('data-id') ?? '';
    const p = quien(x, id);
    const lista = j?.tipo === 'apuesta' && j.fase === 'apuesta' ? j.apostaron : j && j.tipo !== 'pulsador' && (HECHO.indexOf(j.tipo) >= 0 || j.tipo === 'apuesta') ? j.respondieron : [];
    const vidas = j?.tipo === 'vidas' ? (j.vidas.filter((w) => w.quien === id)[0]?.vidas ?? 0) : null;
    const fuera = (j?.tipo === 'pulsador' && j.fuera.indexOf(id) >= 0) || vidas === 0;
    const pierde = j?.tipo === 'vidas' && j.pierden.indexOf(id) >= 0;
    e.className = `ficha${p?.conectado ? '' : ' ausente'}${lista.indexOf(id) >= 0 && !sol ? ' hecho' : ''}${fuera ? ' fuera' : ''}${pierde ? ' pierde' : ''}${sol && (p?.gana ?? 0) > 0 ? ' acierta' : ''}${j?.tipo === 'bomba' && j.lleva === id ? ' lleva' : ''}`;
    const cambio = j?.tipo === 'apuesta' ? j.lista?.filter((w) => w.quien === id)[0]?.cambio : undefined;
    const extra = vidas !== null ? `v${vidas}` : cambio !== undefined ? signo(cambio) : '';
    if (e.getAttribute('data-e') === extra) return;
    e.setAttribute('data-e', extra);
    const viejo = e.querySelector('small');
    if (viejo) e.removeChild(viejo);
    if (extra) e.appendChild(h(`small${cambio !== undefined && cambio < 0 ? '.menos' : ''}`, {}, vidas !== null ? corazones(vidas, 3) : extra));
  });
};
const dibujoBomba = (): HTMLElement => { const e = h('span.bombita'); e.innerHTML = '<svg viewBox="0 0 100 100"><path d="M62 30C64 16 74 10 88 14" fill="none" stroke="#ffd98a" stroke-width="6" stroke-linecap="round"/><path d="M88 14l9-6M89 15l10 3M87 13l0-11" stroke="#ff7a55" stroke-width="5" stroke-linecap="round"/><circle cx="45" cy="60" r="34" fill="#071819" stroke="#fff3dc" stroke-width="4"/><path d="M26 54a20 20 0 0 1 14-15" fill="none" stroke="#fff3dc" stroke-width="5" stroke-linecap="round"/></svg>'; return e; };
/** Quién tiene la bomba, a quién se la pasaría y el estallido. */
const pintaBomba = (x: Vista): void => {
  const turno = document.getElementById('turno');
  const g = x.juego;
  if (!turno || g?.tipo !== 'bomba') return;
  const k = `${g.lleva}${g.despues}${g.estalla}${g.suelta}${x.solucion ? 1 : 0}`;
  if (turno.getAttribute('data-k') === k) return;
  turno.setAttribute('data-k', k);
  const l = quien(x, g.lleva);
  const d = quien(x, g.despues);
  const nombre = l?.nombre ?? '';
  turno.className = `turno${g.estalla ? ' boom' : g.suelta ? ' suelta' : ''}`;
  pon(turno, dibujoBomba(), l ? figura(l.figura, l.color) : null,
    h('div', {}, h('b', {}, g.estalla ? X.boom : !x.solucion ? X.tiene(nombre) : d && d.id !== l?.id ? X.pasada(d.nombre) : X.sigueCon(nombre)), h('p.cola', {}, g.estalla ? X.boomA(nombre) : !x.solucion && d && d.id !== l?.id ? X.pasaA(d.nombre) : '')));
};

/** Cambios dentro de la misma pregunta, sin volver a dibujarla. */
const retoca = (x: Vista): void => {
  if (x.fase === 'preparar') retocaPresentes(x);
  if (!enPregunta(x)) return;
  pintaFoto(claridad(x, conexion.horaJuego(x)));
  pintaEscalones(x);
  pintaCifra(x);
  pintaTrolas(x);
  const j = x.juego;
  const sol = x.solucion;
  const turno = document.getElementById('turno');
  const mudo = x.fase === 'cerrar' || x.fase === 'revelar';
  Array.prototype.forEach.call(cuerpo.querySelectorAll('.opcion'), (e: HTMLElement) => {
    const i = Number(e.getAttribute('data-i'));
    const mal = j?.tipo === 'pulsador' && j.descartadas.indexOf(i) >= 0;
    e.className = `opcion o${i}${sol ? (sol.correcta === i ? ' buena' : ' apagada') : ''}${mal ? ' descartada' : ''}`;
    const elegida = j?.tipo === 'bomba' && j.mia === i && sol !== null && sol.correcta !== i;
    if (elegida) e.className += ' errada';
    const n = (j?.tipo === 'todos' || j?.tipo === 'escalera' || j?.tipo === 'vidas' || j?.tipo === 'apuesta') && j.reparto ? (j.reparto[i] ?? 0) : null;
    const c = e.querySelector('.cuenta');
    if (c) c.textContent = n === null || n === 0 ? '' : String(n);
  });
  const credito = document.getElementById('credito');
  if (credito) credito.textContent = sol && x.pregunta?.credito ? X.foto(x.pregunta.credito) : '';
  const explica = document.getElementById('explica');
  const enPie = j?.tipo === 'vidas' && j.fin ? j.vidas.filter((w) => w.vidas > 0) : [];
  if (explica) explica.textContent = !sol ? '' : enPie.length === 1 && j?.tipo === 'vidas' && j.vidas.length > 1 ? `${X.enPie(quien(x, enPie[0]?.quien ?? null)?.nombre ?? '')} ${sol.explicacion}` : sol.explicacion;
  retocaPresentes(x);
  pintaBomba(x);
  if (!turno || j?.tipo !== 'pulsador') return;
  const t = quien(x, j.turno);
  const g = quien(x, j.ganador);
  const cola = j.diferencias.filter((d) => d.quien !== j.turno && d.quien !== j.ganador).slice(0, 3).map((d) => h('span', {}, `${quien(x, d.quien)?.nombre ?? ''} +${d.ms} ms`));
  const k = `${j.turno}${j.ganador}${j.rebote}${j.fuera.length}${mudo}`;
  if (turno.getAttribute('data-k') === k) return;
  turno.setAttribute('data-k', k);
  if (g) pon(turno, figura(g.figura, g.color), h('b', {}, X.acierta(g.nombre)));
  else if (t) pon(turno, figura(t.figura, t.color), h('div', {}, h('b', {}, X.contesta(t.nombre)), h('p.cola', {}, ...(j.sorteo ? [h('span', {}, X.sorteo)] : cola))));
  else pon(turno, h('b', {}, mudo ? X.nadie : j.rebote ? X.rebote : X.pulsad));
};

const musicaDe = (x: Vista): Musica => {
  if (x.pausa || !encendido || !unida || otra.manda()) return null;
  if (x.juego?.tipo === 'bomba') return x.juego.estalla ? null : 'bomba';
  if (x.modo?.rafaga && x.fase !== 'puntos' && x.fase !== 'podio' && x.fase !== 'sala' && x.fase !== 'presentacion') return 'lluvia';
  if (x.fase === 'sala' || x.fase === 'presentacion') return 'sala';
  if (x.fase === 'podio') return 'podio';
  if (x.fase === 'cerrar' || x.fase === 'revelar') return null;
  if (x.fase === 'puntos' || x.fase === 'preparar') return 'sala';
  if (x.juego?.tipo === 'trola') return 'sala';
  if (x.modo?.id === 'pulsador') return x.juego?.tipo === 'pulsador' && x.juego.turno ? null : 'pulsador';
  return x.modo?.id === 'escalera' || x.modo?.id === 'vidas' ? 'escalera' : 'pensar';
};

const efectos = (a: Vista | null, b: Vista): void => {
  if (!a || !encendido || a.pausa || b.pausa) return;
  if (b.fase === 'sala' && b.jugadores.length > a.jugadores.length) sonido.efecto('entra');
  if (a.fase !== b.fase) {
    if (b.fase === 'cerrar' && !b.modo?.rafaga) sonido.efecto(b.ajustes.estilo === 'suspense' ? 'redoble' : 'tiempo');
    if (b.fase === 'revelar' && b.juego?.tipo === 'bomba') sonido.efecto(b.juego.estalla ? 'estalla' : b.juego.suelta ? 'sube' : 'fallo');
    else if (b.fase === 'revelar') sonido.efecto(b.jugadores.some((j) => j.gana > 0) ? 'acierto' : 'fallo');
    if (b.fase === 'puntos') sonido.efecto('sube');
  }
  if (a.juego?.tipo === 'trola' && b.juego?.tipo === 'trola' && a.juego.fase !== b.juego.fase && b.juego.fase === 'vota') sonido.efecto('redoble');
  if (a.juego?.tipo === 'pulsador' && b.juego?.tipo === 'pulsador') {
    if (b.juego.turno && b.juego.turno !== a.juego.turno) sonido.efecto('pulso');
    if (b.juego.descartadas.length > a.juego.descartadas.length && b.fase === 'abrir') sonido.efecto('fallo');
  }
};

const pinta = (antes: Vista | null, x: Vista): void => {
  const k = claveEscena(x);
  if (k !== escena) {
    const mismaPregunta = escena.split('|').slice(0, 2).join() === k.split('|').slice(0, 2).join() && enPregunta(x);
    escena = k;
    const s = dibuja(x, k);
    if (mismaPregunta) s.className += ' quieta';
    pon(cuerpo, s);
    const b = cuerpo.querySelector('button.boton');
    if (b) (b as HTMLElement).focus();
  }
  retoca(x);
  sonido.volumen(x.ajustes.volumen);
  if (encendido) efectos(antes, x);
  if (encendido) { otra.pon(x.ajustes.musica, x.ajustes.volumen.musica, nivelDe(x)); escala(); }
  sonido.musica(musicaDe(x));
  const l = x.lectura;
  const nueva = `${l?.clave ?? ''}|${x.pausa ? 'p' : x.pausado}`;
  if (nueva !== clave) {
    clave = nueva;
    if (l && !x.pausa && encendido) sonido.lee(l, () => (v ? conexion.horaJuego(v) : 0));
    else sonido.calla();
  }
  /* Si la foto no llega, la pregunta se cambia por otra con el mismo número: hay que volver a prepararse. */
  const prepara = `${x.numero}|${x.pregunta?.imagen ?? ''}|${x.precarga.join()}`;
  if (x.fase === 'preparar' && listaPara !== prepara) {
    listaPara = prepara;
    const n = x.numero;
    const img = x.pregunta?.imagen;
    let faltan = img ? 2 : 1;
    let sinFoto = false;
    const una = (): void => { faltan -= 1; if (faltan === 0 && listaPara === prepara) conexion.manda('lista', { numero: n, ...(sinFoto ? { sinFoto } : {}) }); };
    sonido.precarga(x.precarga, una);
    if (img) traeFoto(img, (hay) => { sinFoto = !hay; una(); });
  }
  /* La tele se ha recargado a mitad de pregunta: la imagen se vuelve a pedir. */
  const suelta = enPregunta(x) ? x.pregunta?.imagen : null;
  if (suelta && foto?.id !== suelta) traeFoto(suelta, () => { if (v) retoca(v); });
  pintaCapa();
};

const pintaCapa = (): void => {
  if (!unida && v) return void (capa.className = 'visible', pon(capa, h('h1', {}, o.ajena?.perdida ?? X.reconecta), h('p', {}, o.ajena?.perdidaSub ?? X.reconectaSub)));
  if (v?.pausa && v.fase !== 'sala') return void (capa.className = 'visible', pon(capa, h('h1', {}, X.pausa[v.pausa.motivo]), h('p', {}, X.pausaSub[v.pausa.motivo])));
  if (v && (v.fase !== 'sala' || o.ajena) && !encendido) return void (capa.className = v.fase === 'sala' ? 'aviso alado' : 'aviso', pon(capa, h('p', {}, o.ajena ? X.sonidoAjena : X.sonido)));
  capa.className = '';
  pon(capa);
};

setInterval(() => {
  if (!v) return luces(BOMBILLAS, false);
  const t = conexion.horaJuego(v);
  const l = v.lectura;
  /* Resalta por frase: es la precisión que dan las grabaciones. */
  if (l && enPregunta(v)) {
    const p = l.piezas.filter((q) => t >= q.en && t < q.en + q.ms)[0];
    Array.prototype.forEach.call(cuerpo.querySelectorAll('.opcion'), (e: HTMLElement) => e.classList[p?.papel === 'opcion' && p.indice === Number(e.getAttribute('data-i')) ? 'add' : 'remove']('suena'));
  } else Array.prototype.forEach.call(cuerpo.querySelectorAll('.suena'), (e: HTMLElement) => e.classList.remove('suena'));
  const reloj = document.getElementById('reloj');
  /* La bomba hace tictac, siempre al mismo paso: que no se note cuánto le queda. */
  if (v.juego?.tipo === 'bomba') {
    const s = Math.floor(t / 600);
    const viva = (v.fase === 'leer' || v.fase === 'abrir') && !v.pausa;
    if (viva && s !== ultimoSegundo && encendido) sonido.efecto('tic');
    ultimoSegundo = s;
    return luces(viva ? (s % 2 ? BOMBILLAS : 0) : v.juego.estalla ? 0 : BOMBILLAS, viva);
  }
  const apuestan = v.fase === 'preparar' && v.juego?.tipo === 'apuesta';
  if (v.fase !== 'abrir' && !apuestan) { ultimoSegundo = -1; if (reloj) reloj.textContent = ''; return luces(v.fase === 'cerrar' ? 0 : BOMBILLAS, false); }
  if (v.pregunta?.aclara) pintaFoto(claridad(v, t));
  const j = v.juego;
  const enTurno = j?.tipo === 'pulsador' && j.turnoHasta !== null;
  const fin = enTurno && j?.tipo === 'pulsador' ? (j.turnoHasta ?? 0) : apuestan ? (v.hasta ?? 0) : j?.tipo === 'trola' ? j.hasta : v.cierre;
  const todo = enTurno ? 7000 : apuestan ? Math.max(1, (v.hasta ?? 0) - v.desde) : j?.tipo === 'trola' ? j.dura * 1000 : v.segundos * 1000;
  const queda = Math.max(0, fin - t);
  const s = Math.ceil(queda / 1000);
  luces(Math.ceil((queda / todo) * BOMBILLAS), s <= 5);
  if (reloj) { reloj.textContent = String(s); reloj.className = `reloj${s <= 5 ? ' apuro' : ''}`; }
  if (s !== ultimoSegundo) { ultimoSegundo = s; if (s <= 5 && s > 0 && !v.pausa && !v.modo?.rafaga && encendido) sonido.efecto('tic'); }
}, 100);

/* Desplaza todo unos píxeles cada minuto: cuida los paneles OLED y evita que la tele crea que la imagen está fija. */
let vuelta = 0;
setInterval(() => {
  vuelta += 1;
  const e = document.getElementById('todo');
  if (e) e.style.transform = `translate(${[0, 4, 4, 0, -4, -4][vuelta % 6]}px,${[0, 0, 3, 3, 0, -3][vuelta % 6]}px)`;
}, 60_000);

/* Si la tele suspende el sonido, se avisa y se intenta recuperar. */
setInterval(() => { if (encendido && !sonido.suena()) sonido.enciende(); }, 4000);
(window as Window & { pulsaEstado?: () => unknown }).pulsaEstado = () => ({ encendido, suena: sonido.suena(), voz: sonido.dicho(), cancion: otra.segundo(), falloMusica, ...despierta.estado() });

/* A la vista, para comprobar en cada tele si la protección aguanta. */
const guardia = (): void => {
  const e = document.getElementById('guardia');
  const g = despierta.estado();
  const min = g.desde ? Math.floor((Date.now() - g.desde) / 60_000) : 0;
  if (e) e.textContent = X.guardia(g.video, g.cerrojo, min);
  const red = document.getElementById('red') as HTMLElement;
  const a = o.aviso();
  red.textContent = a ?? '';
  red.className = a ? 'visible' : '';
};
setInterval(guardia, 1000);

redibuja();
despierta.arranca();
guardia();
/* Si se llega pulsando un enlace, muchos navegadores ya dejan sonar: entonces no hace falta otro toque. */
if (o.ajena) { sonido.enciende(); setTimeout(() => { if (sonido.suena()) alumbra(); }, 700); }
return { manda: (tipo, datos) => conexion.manda(tipo, datos), redibuja };
};
