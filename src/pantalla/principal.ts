import qrcode from 'qrcode-generator';
import type { Vista, VistaJugador } from '../dominio/vistas.ts';
import { conecta } from '../web/conexion.ts';
import type { Mensaje, Tubo } from '../web/conexion.ts';
import { vigia } from '../web/despierto.ts';
import { LETRAS, figura, forma, h, pon } from '../web/dom.ts';
import { T } from '../web/textos.ts';
import { creaSonido } from './sonido.ts';
import type { Musica, TraeVoz } from './sonido.ts';

export type OpcionesPantalla = {
  readonly tubo: () => Tubo;
  readonly enlace: (url: string, codigo: string) => string;
  readonly rotulo: (url: string) => string;
  /** Problema de red que hay que enseñar, si lo hay. */
  readonly aviso: () => string | null;
  readonly voz: TraeVoz;
  readonly quienPuede: string;
};

export const arrancaPantalla = (o: OpcionesPantalla): void => {
const cuerpo = document.getElementById('plato') as HTMLElement;
const capa = document.getElementById('capa') as HTMLElement;
const guirnalda = document.getElementById('guirnalda') as HTMLElement;
const fondo = document.getElementById('fondo') as HTMLVideoElement;
const sonido = creaSonido(o.voz);
const despierta = vigia(fondo);
const X = T.pantalla;

let v: Vista | null = null;
let unida = false;
let encendido = false;
let escena = '';
let clave = '';
let listaPara = -1;
let ultimoSegundo = -1;

const escala = (): void => { document.documentElement.style.fontSize = `${Math.min(window.innerWidth / 192, window.innerHeight / 108)}px`; };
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
  recibe: (m: Mensaje) => { if (m.tipo === 'vista') { const antes = v; v = m.vista; pinta(antes, m.vista); } },
  estado: (u) => {
    unida = u;
    if (u) { listaPara = -1; avisaSonido(); }
    else { sonido.calla(); sonido.musica(null); clave = ''; }
    pintaCapa();
  },
});
const avisaSonido = (): void => conexion.manda('sonido', { si: encendido && sonido.suena() });

const enciende = (): void => {
  sonido.enciende();
  if (!encendido) {
    encendido = true;
    const d = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    try {
      if (d.requestFullscreen) { const p = d.requestFullscreen() as Promise<void> | undefined; if (p) p.catch(() => undefined); }
      else if (d.webkitRequestFullscreen) d.webkitRequestFullscreen();
    } catch { /* la tele no lo permite: se juega igual */ }
    escena = '';
    clave = '';
    if (v) pinta(null, v);
    setTimeout(() => { sonido.efecto('acierto'); avisaSonido(); pintaCapa(); }, 350);
  }
};
document.addEventListener('click', enciende);
document.addEventListener('keydown', (e) => { if (e.key !== 'F5' && e.key !== 'F12') enciende(); });

const quien = (x: Vista, id: string | null): VistaJugador | undefined => x.jugadores.filter((j) => j.id === id)[0];
const ficha = (j: VistaJugador, clase = ''): HTMLElement => h(`div.ficha${clase}${j.conectado ? '' : '.ausente'}`, { 'data-id': j.id }, figura(j.figura, j.color), h('b', {}, j.nombre));
const juegan = (x: Vista): readonly VistaJugador[] => x.jugadores.filter((j) => !j.presenta);

const qr = (texto: string): HTMLElement => {
  const q = qrcode(0, 'M');
  q.addData(texto);
  q.make();
  const n = q.getModuleCount();
  let d = '';
  for (let f = 0; f < n; f++) for (let c = 0; c < n; c++) if (q.isDark(f, c)) d += `M${c + 4} ${f + 4}h1v1h-1z`;
  const e = h('div.qr', { role: 'img', 'aria-label': texto });
  e.innerHTML = `<svg viewBox="0 0 ${n + 8} ${n + 8}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n + 8}v${n + 8}H0z"/><path fill="#10282b" d="${d}"/></svg>`;
  return e;
};

const pApagado = (): HTMLElement => h('section.apagado', {}, h('h1.marca', {}, T.marca), h('button.boton', { type: 'button', autofocus: true }, X.encender), h('p', {}, X.encenderAyuda), h('p.guardia', { id: 'guardia' }));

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
      n === 0 ? h('p.vacio', {}, X.vacio) : h(`div.fichas${n > 24 ? '.muchas' : n > 10 ? '.varias' : ''}`, {}, ...x.jugadores.map((j) => ficha(j))),
      h('p.pie', {}, manda ? X.empieza(manda.nombre) : o.quienPuede),
      h('p.guardia', { id: 'guardia' }),
      x.direcciones.length > 1 ? h('button.discreto', { type: 'button', click: () => conexion.manda('direccion') }, X.cambiar) : null,
    ),
  );
};

const pPresenta = (x: Vista): HTMLElement => h('section.presenta', {}, h('h1', {}, x.modo?.nombre ?? ''), h('p', {}, x.modo?.explicacion ?? ''));
const pPrepara = (x: Vista): HTMLElement => h('section.prepara', {}, h('p', {}, X.pregunta(x.numero, x.total)), h('h1', {}, x.pregunta?.tema ?? ''), x.modo?.id === 'pulsador' ? h('p.chico', {}, X.atento) : null);

const pPregunta = (x: Vista): HTMLElement => {
  const p = x.pregunta;
  const largo = (p?.texto.length ?? 0) > 85 ? '.larga' : '';
  return h(`section.pregunta.${x.modo?.id ?? 'todos'}${p?.opciones ? '.con' : ''}`, {},
    h('p.cinta', {}, h('span', {}, X.pregunta(x.numero, x.total)), h('span', {}, p?.tema ?? '')),
    h(`h1.enunciado${largo}`, {}, p?.texto ?? ''),
    h('div.turno', { id: 'turno' }),
    p?.opciones ? h('ol.opciones', {}, ...p.opciones.map((o, i) => h(`li.opcion.o${i}`, { 'data-i': i }, forma(i), h('b', {}, LETRAS[i] ?? ''), h('span.texto', {}, o), h('span.cuenta', {})))) : null,
    h('p.explica', { id: 'explica' }),
    h('div.presentes', { id: 'presentes' }, ...juegan(x).map((j) => ficha(j))),
  );
};

const pPuntos = (x: Vista, final: boolean): HTMLElement => {
  const orden = [...juegan(x)].sort((a, b) => b.puntos - a.puntos || a.nombre.localeCompare(b.nombre));
  const max = Math.max(1, orden[0]?.puntos ?? 1);
  return h('section.clasifica', {},
    h('h2', {}, final ? X.final : X.clasificacion),
    h('ol', {}, ...orden.slice(0, 8).map((j, i) => {
      const barra = h('i.barra', { style: `transform:scaleX(${(Math.max(0, j.puntos) / max).toFixed(3)})` });
      return h('li', { style: `animation-delay:${i * 70}ms` }, h('b.puesto', {}, String(j.puesto)), figura(j.figura, j.color), h('div.linea', {}, h('span', {}, j.nombre), barra),
        h('span.cambio', {}, j.gana > 0 ? `+${T.puntos(j.gana)}` : j.gana < 0 ? `−${T.puntos(-j.gana)}` : ''), h(`span.sube${j.sube > 0 ? '.si' : j.sube < 0 ? '.no' : ''}`, {}, j.sube > 0 ? `▲${j.sube}` : j.sube < 0 ? `▼${-j.sube}` : ''), h('b.total', {}, T.puntos(j.puntos)));
    })),
    orden.length > 8 ? h('p.chico', {}, `y ${orden.length - 8} más`) : null,
  );
};

const pPodio = (x: Vista): HTMLElement => {
  const orden = [...juegan(x)].sort((a, b) => b.puntos - a.puntos);
  const cajon = (i: number): HTMLElement | null => { const j = orden[i]; return j ? h(`div.cajon.c${i + 1}`, {}, figura(j.figura, j.color), h('b', {}, j.nombre), h('div.bloque', {}, h('strong', {}, String(j.puesto)), h('span', {}, T.puntos(j.puntos)))) : null; };
  return h('section.podio', {},
    h('div.cajones', {}, cajon(1), cajon(0), cajon(2)),
    h('div.premios', {}, ...x.premios.map((p) => h('p', {}, h('span', {}, p.titulo), h('b', {}, quien(x, p.quien)?.nombre ?? ''), h('span', {}, p.dato))), h('p.chico', {}, X.otraVez)),
  );
};

const enPregunta = (x: Vista): boolean => ['leer', 'abrir', 'cerrar', 'revelar'].indexOf(x.fase) >= 0;

const claveEscena = (x: Vista): string => {
  if (!encendido) return x.fase === 'sala' ? 'apagado' : claveViva(x);
  return claveViva(x);
};
const claveViva = (x: Vista): string => {
  if (x.fase === 'sala') return `sala|${x.jugadores.map((j) => `${j.id}${j.conectado}${j.anfitrion}`).join()}|${x.direcciones.join()}|${x.direccion}|${x.codigo}`;
  if (enPregunta(x)) return `pregunta|${x.numero}|${x.pregunta?.opciones ? 1 : 0}|${juegan(x).map((j) => j.id).join()}`;
  if (x.fase === 'puntos') return `puntos|${x.numero}|${juegan(x).map((j) => j.puntos).join()}`;
  if (x.fase === 'podio') return `podio|${juegan(x).map((j) => j.puntos).join()}`;
  return `${x.fase}|${x.numero}`;
};

const dibuja = (x: Vista, k: string): HTMLElement =>
  k === 'apagado' ? pApagado() : x.fase === 'sala' ? pSala(x) : x.fase === 'presentacion' ? pPresenta(x) : x.fase === 'preparar' ? pPrepara(x) : x.fase === 'puntos' ? pPuntos(x, false) : x.fase === 'podio' ? pPodio(x) : pPregunta(x);

/** Cambios dentro de la misma pregunta, sin volver a dibujarla. */
const retoca = (x: Vista): void => {
  if (!enPregunta(x)) return;
  const j = x.juego;
  const sol = x.solucion;
  const turno = document.getElementById('turno');
  const mudo = x.fase === 'cerrar' || x.fase === 'revelar';
  Array.prototype.forEach.call(cuerpo.querySelectorAll('.opcion'), (e: HTMLElement) => {
    const i = Number(e.getAttribute('data-i'));
    const mal = j?.tipo === 'pulsador' && j.descartadas.indexOf(i) >= 0;
    e.className = `opcion o${i}${sol ? (sol.correcta === i ? ' buena' : ' apagada') : ''}${mal ? ' descartada' : ''}`;
    const n = j?.tipo === 'todos' && j.reparto ? (j.reparto[i] ?? 0) : null;
    const c = e.querySelector('.cuenta');
    if (c) c.textContent = n === null || n === 0 ? '' : String(n);
  });
  const explica = document.getElementById('explica');
  if (explica) explica.textContent = sol ? sol.explicacion : '';
  Array.prototype.forEach.call(cuerpo.querySelectorAll('#presentes .ficha'), (e: HTMLElement) => {
    const id = e.getAttribute('data-id') ?? '';
    const p = quien(x, id);
    const hecho = j?.tipo === 'todos' && j.respondieron.indexOf(id) >= 0;
    const fuera = j?.tipo === 'pulsador' && j.fuera.indexOf(id) >= 0;
    e.className = `ficha${p?.conectado ? '' : ' ausente'}${hecho && !sol ? ' hecho' : ''}${fuera ? ' fuera' : ''}${sol && (p?.gana ?? 0) > 0 ? ' acierta' : ''}`;
  });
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
  if (x.pausa || !encendido || !unida) return null;
  if (x.fase === 'sala' || x.fase === 'presentacion') return 'sala';
  if (x.fase === 'podio') return 'podio';
  if (x.fase === 'cerrar' || x.fase === 'revelar') return null;
  if (x.fase === 'puntos' || x.fase === 'preparar') return 'sala';
  return x.modo?.id === 'pulsador' ? (x.juego?.tipo === 'pulsador' && x.juego.turno ? null : 'pulsador') : 'pensar';
};

const efectos = (a: Vista | null, b: Vista): void => {
  if (!a || !encendido || a.pausa || b.pausa) return;
  if (b.fase === 'sala' && b.jugadores.length > a.jugadores.length) sonido.efecto('entra');
  if (a.fase !== b.fase) {
    if (b.fase === 'cerrar') sonido.efecto(b.ajustes.estilo === 'suspense' ? 'redoble' : 'tiempo');
    if (b.fase === 'revelar') sonido.efecto(b.jugadores.some((j) => j.gana > 0) ? 'acierto' : 'fallo');
    if (b.fase === 'puntos') sonido.efecto('sube');
  }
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
  sonido.musica(musicaDe(x));
  const l = x.lectura;
  const nueva = `${l?.clave ?? ''}|${x.pausa ? 'p' : x.pausado}`;
  if (nueva !== clave) {
    clave = nueva;
    if (l && !x.pausa && encendido) sonido.lee(l, () => (v ? conexion.horaJuego(v) : 0));
    else sonido.calla();
  }
  if (x.fase === 'preparar' && listaPara !== x.numero) {
    listaPara = x.numero;
    const n = x.numero;
    sonido.precarga(x.precarga, () => conexion.manda('lista', { numero: n }));
  }
  pintaCapa();
};

const pintaCapa = (): void => {
  if (!unida && v) return void (capa.className = 'visible', pon(capa, h('h1', {}, X.reconecta), h('p', {}, X.reconectaSub)));
  if (v?.pausa && v.fase !== 'sala') return void (capa.className = 'visible', pon(capa, h('h1', {}, X.pausa[v.pausa.motivo]), h('p', {}, X.pausaSub[v.pausa.motivo])));
  if (v && v.fase !== 'sala' && !encendido) return void (capa.className = 'aviso', pon(capa, h('p', {}, X.sonido)));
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
  if (v.fase !== 'abrir') { ultimoSegundo = -1; return luces(v.fase === 'cerrar' ? 0 : BOMBILLAS, false); }
  const j = v.juego;
  const enTurno = j?.tipo === 'pulsador' && j.turnoHasta !== null;
  const fin = enTurno && j?.tipo === 'pulsador' ? (j.turnoHasta ?? 0) : v.cierre;
  const todo = enTurno ? 7000 : v.ajustes.segundos * 1000;
  const queda = Math.max(0, fin - t);
  const s = Math.ceil(queda / 1000);
  luces(Math.ceil((queda / todo) * BOMBILLAS), s <= 5);
  if (s !== ultimoSegundo) { ultimoSegundo = s; if (s <= 5 && s > 0 && !v.pausa && encendido) sonido.efecto('tic'); }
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
(window as Window & { pulsaEstado?: () => unknown }).pulsaEstado = () => ({ encendido, suena: sonido.suena(), ...despierta.estado() });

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

pon(cuerpo, pApagado());
despierta.arranca();
guardia();
};
