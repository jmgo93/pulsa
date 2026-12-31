import { interpreta } from '../dominio/ordenes.ts';
import type { Dicho } from '../dominio/ordenes.ts';
import type { Ajustes, Comodin, EstiloLectura, Fotos, Fuente, ModoId, Nivel, Pregunta, VeladaId } from '../dominio/tipos.ts';
import { MAX_POR_JUEGO, enLimpio, esLejana, mezclaAjustes } from '../dominio/validar.ts';
import type { Vista, VistaJugador } from '../dominio/vistas.ts';
import { MODOS } from '../modos/indice.ts';
import { PREMIOS } from '../modos/escalera.ts';
import { creaCargador } from './cargador.ts';
import { conecta } from './conexion.ts';
import type { Mensaje, Tubo } from './conexion.ts';
import { vigia } from './despierto.ts';
import { COLORES, FIGURAS, LETRAS, corazones, figura, forma, h, pon } from './dom.ts';
import { EPOCAS, dentroDe, nombreEpoca, tocaEpoca, tocaTema } from './filtros.ts';
import type { Instalador, creaInstalador } from './instala.ts';
import { creaPanelMusica } from './musica.ts';
import type { Canciones } from './musica.ts';
import { T } from './textos.ts';

export type OpcionesMovil = {
  readonly tubo: () => Tubo;
  readonly codigo: string;
  readonly inicio: string | null;
  /** Solo en la web: en casa, sin https, el navegador no deja instalar nada. */
  readonly instalador: typeof creaInstalador | null;
  /** Preguntas guardadas en este móvil y página donde crearlas. En casa, el editor solo se abre en el ordenador. */
  readonly propias: { readonly lee: () => readonly Pregunta[]; readonly crear: string } | null;
  /** Dónde se guardan las canciones propias. */
  readonly canciones: Canciones;
  /** Avisa al entrar en la sala y al salir de ella. */
  readonly alEntrar: (dentro: boolean) => void;
  /** Solo si la partida la lleva este mismo móvil: cómo poner la tele, para la sala y para el panel «Más». */
  readonly lleva?: { readonly tarjeta: (x: Vista) => HTMLElement; readonly boton: (cierra: () => void) => HTMLElement };
};
export type Movil = { /** Vuelve a pintar aunque no haya cambiado nada. */ readonly repinta: () => void; readonly vista: () => Vista | null };
export const arrancaMovil = (o: OpcionesMovil): Movil => {
const M = T.movil;
const E = T.escalera;
const app = document.getElementById('app') as HTMLElement;
const hoja = document.getElementById('hoja') as HTMLElement;
const despierta = vigia(document.getElementById('vela') as HTMLVideoElement);

const CLAVE = 'pulsa.testigo';
const memoria = {
  lee: (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } },
  pon: (k: string, x: string | null): void => { try { if (x === null) localStorage.removeItem(k); else localStorage.setItem(k, x); } catch { /* modo privado: solo se pierde el recuerdo */ } },
};

let testigo = memoria.lee(CLAVE);
let v: Vista | null = null;
/** Tal como la mandó la tele, y los ajustes tocados hace un instante, que puede no traer aún. */
let recibida: Vista | null = null;
let retoques: readonly { readonly en: number; readonly cambio: unknown }[] = [];
const RETOQUE_MS = 1500;
let clave = '';
let hojaAbierta = false;
/** Lo tocado en esta pregunta, para responder al dedo sin esperar a la red. */
let tocado: { pregunta: number; opcion: number } | null = null;
let pulsoEn = 0;
/** La escalera pide confirmar: aquí vive lo que aún no es definitivo. */
let duda: { pregunta: number; que: number | 'planta' } | null = null;
let cifra: { pregunta: number; texto: string; enviada: boolean } = { pregunta: 0, texto: '', enviada: false };
const abiertos: Record<string, boolean> = {};
/** La trola a medio escribir. Vive fuera del dibujo: si se volviera a crear, el teclado se cerraría y se perdería el texto. */
const trola = { pregunta: 0, enviada: false, plazo: 0 };

const al = Math.floor(Math.random() * 64);
const numeroDe = (k: string, si: number): number => { const n = Number(memoria.lee(k) ?? si); return n >= 0 && n < 8 ? Math.floor(n) : si; };
const eleccion = { nombre: memoria.lee('pulsa.nombre') ?? '', color: numeroDe('pulsa.color', al % 8), figura: numeroDe('pulsa.figura', Math.floor(al / 8)), codigo: o.codigo };

const conexion = conecta({
  tubo: o.tubo,
  saluda: () => ({ papel: 'movil', testigo }),
  recibe: (m: Mensaje) => {
    if (m.tipo === 'vista') { if (!recibida) o.alEntrar(true); recibida = m.vista; retoca(); }
    else if (m.tipo === 'cargadas') alCargar?.(m.tanda, m.nuevas);
    else if (m.tipo === 'bienvenida') { testigo = m.testigo; memoria.pon(CLAVE, testigo); }
    else if (m.tipo === 'entra') { v = recibida = null; clave = ''; testigo = null; memoria.pon(CLAVE, null); pintaEntrada(); }
    else if (m.tipo === 'error') {
      const e = document.getElementById('error');
      if (e) e.textContent = m.texto;
      /* El QR puede ser de otra partida: entonces hay que poder escribir el código bueno. */
      const c = document.getElementById('codigo');
      if (c && /código/.test(m.texto)) { c.hidden = false; c.focus(); }
    }
    else if (m.tipo === 'fuera') { testigo = null; memoria.pon(CLAVE, null); v = recibida = null; clave = ''; o.alEntrar(false); cierraHoja(); mensaje(M.expulsado); }
  },
  estado: (unida, codigo) => {
    document.body.className = unida ? '' : 'suelta';
    if (codigo === 4001) mensaje(M.otraPestana);
    if (!v && codigo === 4404) pon(app, h('section.centro', {}, h('h1', {}, M.sinTele), h('p', {}, M.sinTeleAyuda), h('button.principal', { type: 'button', click: () => { location.href = o.inicio ?? '/'; } }, M.otroCodigo)));
    if (!v && codigo === 4405) pon(app, centro(M.sinRed, M.sinRedAyuda));
  },
});
const vibra = (x: number | number[]): void => { if ('vibrate' in navigator) navigator.vibrate(x); };
const mensaje = (texto: string): void => pon(app, h('section.centro', {}, h('h1', {}, texto), h('button.principal', { type: 'button', click: () => location.reload() }, M.volver)));

const pintaEntrada = (): void => {
  const muestra = h('div.muestra', {}, figura(eleccion.figura, eleccion.color));
  const nombre = h('input', { type: 'text', maxlength: 14, placeholder: M.nombre, 'aria-label': M.nombre, autocomplete: 'off', value: eleccion.nombre, enterkeyhint: 'go' }) as HTMLInputElement;
  const codigo = h('input.codigo', { id: 'codigo', type: 'text', maxlength: 6, placeholder: M.codigo, 'aria-label': M.codigo, autocomplete: 'off', autocapitalize: 'characters', value: eleccion.codigo, hidden: eleccion.codigo !== '' }) as HTMLInputElement;
  const elige = (): void => {
    pon(muestra, figura(eleccion.figura, eleccion.color));
    pon(cuerpos, ...Array.from({ length: FIGURAS }, (_x, i) => h(`button.cuerpo${i === eleccion.figura ? '.si' : ''}`, { type: 'button', 'aria-label': `Personaje ${i + 1}`, 'aria-pressed': String(i === eleccion.figura), click: () => { eleccion.figura = i; elige(); } }, figura(i, eleccion.color))));
    pon(colores, ...COLORES.map((c, i) => h(`button.color${i === eleccion.color ? '.si' : ''}`, { type: 'button', style: `background:${c}`, 'aria-label': `Color ${i + 1}`, 'aria-pressed': String(i === eleccion.color), click: () => { eleccion.color = i; elige(); } })));
  };
  const cuerpos = h('div.rejilla');
  const colores = h('div.rejilla');
  elige();
  pon(app, h('form.entrada', { submit: (e) => {
    e.preventDefault();
    despierta.arranca();
    eleccion.nombre = nombre.value;
    memoria.pon('pulsa.nombre', nombre.value);
    memoria.pon('pulsa.color', String(eleccion.color));
    memoria.pon('pulsa.figura', String(eleccion.figura));
    conexion.manda('entrar', { nombre: nombre.value, codigo: codigo.value, color: eleccion.color, figura: eleccion.figura });
  } }, h('div.cabeza', {}, muestra, h('h1', {}, M.titulo)), nombre, codigo, h('p.rotulo', {}, M.elige), cuerpos, colores, h('p.error', { id: 'error', role: 'alert' }), h('button.principal', { type: 'submit' }, M.entrar)));
};

const yo = (x: Vista): VistaJugador | undefined => x.jugadores.filter((j) => j.id === x.yo)[0];
const otro = (x: Vista, id: string | null): string => x.jugadores.filter((j) => j.id === id)[0]?.nombre ?? '';
const boton = (texto: string, clase: string, f: () => void): HTMLElement => h(`button${clase}`, { type: 'button', click: f }, texto);
/** Responde al apoyar el dedo, sin esperar a levantarlo. Con teclado o lector de pantalla llega como `click` sin puntero. */
const toca = (f: () => void): Record<string, (e: Event) => void> => ({ pointerdown: () => { atendido = true; f(); }, click: (e) => { if ((e as MouseEvent).detail === 0) f(); } });
const orden = (tipo: string, datos?: unknown) => (): void => conexion.manda(tipo, datos);
/** Los toques seguidos se suman sobre lo que ya se ve: esperando a la red, el segundo pisaría al primero. */
const retoca = (): void => {
  if (!recibida) return;
  retoques = retoques.filter((r) => performance.now() - r.en < RETOQUE_MS);
  v = { ...recibida, ajustes: retoques.reduce((a, r) => mezclaAjustes(a, r.cambio), recibida.ajustes) };
  pinta();
};
const ajusta = (cambio: Partial<{ [K in keyof Ajustes]: Partial<Ajustes[K]> }>): void => {
  conexion.manda('ajustes', cambio);
  retoques = [...retoques, { en: performance.now(), cambio }];
  apretado = 0;
  retoca();
  setTimeout(retoca, RETOQUE_MS + 50);
};
const actua = (x: Vista, datos: object): void => { conexion.manda('accion', { ...datos, numero: x.numero }, performance.now()); vibra(25); };

const chips = <K extends string>(pares: Readonly<Partial<Record<K, string>>>, si: (k: K) => boolean, f: (k: K) => void): HTMLElement =>
  h('div.fichitas', {}, ...(Object.keys(pares) as K[]).map((k) => h(`button.fichita${si(k) ? '.si' : ''}`, { type: 'button', 'aria-pressed': String(si(k)), click: () => f(k) }, pares[k] ?? '')));
const grupo = (titulo: string, ...dentro: readonly (HTMLElement | null)[]): HTMLElement => h('fieldset', {}, h('legend', {}, titulo), ...dentro);
const selector = <K extends string>(titulo: string, pares: Readonly<Partial<Record<K, string>>>, actual: K, f: (k: K) => void): HTMLElement => grupo(titulo, chips(pares, (k) => k === actual, f));
const interruptor = (texto: string, si: boolean, f: (x: boolean) => void): HTMLElement => h('label.interruptor', {}, h('span', {}, texto), h('input', { type: 'checkbox', checked: si, change: (e) => f((e.target as HTMLInputElement).checked) }));
/** Se queda abierto aunque la pantalla se vuelva a pintar porque ha entrado alguien. */
const plegable = (titulo: string, resumen: string, ...dentro: readonly (HTMLElement | null)[]): HTMLElement =>
  h('details', { open: abiertos[titulo] === true, toggle: (e) => { abiertos[titulo] = (e.target as HTMLDetailsElement).open; } }, h('summary', {}, h('b', {}, titulo), h('span', {}, resumen)), ...dentro);

/**
 * Con el dedo apoyado no se repinta: otro jugador contesta, el botón se cambia por uno igual y el toque se perdería.
 * Los que responden al apoyar el dedo ya han hecho lo suyo: con ellos no se espera.
 */
const APRETADO_MS = 700;
let apretado = 0;
let atendido = false;
let pendiente = false;
const escribiendo = (): boolean => { const e = document.activeElement; return e instanceof HTMLInputElement && (e.type === 'url' || e.type === 'number'); };
document.addEventListener('focusout', () => setTimeout(() => suelta(), 30));
const repinta = (): void => { clave = ''; pinta(); };
const suelta = (): void => { apretado = 0; if (pendiente) { pendiente = false; pinta(); } };
document.addEventListener('pointerdown', () => {
  const en = performance.now();
  apretado = atendido ? 0 : en;
  atendido = false;
  if (apretado) setTimeout(() => { if (apretado === en) suelta(); }, APRETADO_MS);
}, { passive: true });
['pointerup', 'pointercancel'].forEach((t) => document.addEventListener(t, () => setTimeout(suelta, 30), { passive: true }));

const instalador: Instalador | null = o.instalador?.({ codigo: o.codigo, sal: () => conexion.manda('salir'), cambia: () => { clave = ''; pinta(); } }) ?? null;
const musica = creaPanelMusica({ canciones: o.canciones, testigo: () => testigo ?? '', manda: (tipo) => conexion.manda(tipo), ajusta, chips });
const manda = (x: Vista): boolean => { const j = yo(x); return Boolean(j && (j.anfitrion || j.presenta)); };
const pinta = (): void => {
  const x = v;
  if (!x) return;
  const j = yo(x);
  if (!j) return;
  if (tocado && (tocado.pregunta !== x.numero || (x.fase !== 'leer' && x.fase !== 'abrir' && x.fase !== 'cerrar'))) tocado = null;
  if (duda && (duda.pregunta !== x.numero || x.fase !== 'abrir')) duda = null;
  /* Lo que llega con la partida en pausa no cuenta. Al seguir manda lo que diga la tele: si no lo tiene, se puede volver a contestar. */
  if (x.pausa) { tocado = null; cifra = { ...cifra, enviada: false }; }
  if (cifra.pregunta !== x.numero || x.fase === 'preparar') cifra = { pregunta: x.numero, texto: '', enviada: false };
  if (trola.pregunta !== x.numero || x.fase === 'preparar') { trola.pregunta = x.numero; trola.enviada = false; cajaTrola.value = ''; clearTimeout(trola.plazo); }
  if (x.pausa) trola.enviada = false;
  const g = x.juego;
  const escribe = g?.tipo === 'trola' && g.fase === 'escribe' && x.fase === 'abrir' && !x.pausa && !j.presenta && g.mio?.texto == null;
  /* Rechazada: hay que dejarle escribir otra. */
  if (escribe && g.mio?.rechazo) trola.enviada = false;
  /* Mientras se escribe no se repinta porque otra persona acabe: el teclado se cerraría. */
  const k = escribe ? JSON.stringify(['trola', x.numero, g.mio?.rechazo, trola.enviada, x.pregunta?.texto, x.aviso]) : JSON.stringify([x.fase, x.numero, x.pausa?.motivo, x.juego, x.ajustes, x.solucion, x.jugadores, x.haySonido, x.hayPantalla, x.canciones, x.falloMusica, x.aviso, x.banco, x.pregunta?.opciones, tocado, duda, cifra.enviada, x.hasta, Date.now() < pulsoEn]);
  if (k === clave) return;
  /* Mientras se escribe un enlace o un año tampoco: se cerraría el teclado. */
  if (apretado > 0 || escribiendo()) { pendiente = true; return; }
  clave = k;
  document.documentElement.style.setProperty('--mio', COLORES[j.color] ?? COLORES[0]);
  const alto = app.querySelector('.mando,.guion')?.scrollTop ?? 0;
  pon(app, h('header', {}, figura(j.figura, j.color), h('b', {}, j.nombre), x.fase === 'sala' || j.presenta ? null : h('span.puntos', {}, T.puntos(j.puntos))), x.pausa && x.fase !== 'sala' ? pPausa(x) : j.presenta ? pPresentador(x) : pJuego(x, j), manda(x) ? barra(x, j) : null);
  const desliza = app.querySelector('.mando,.guion');
  if (desliza) desliza.scrollTop = alto;
  if (hojaAbierta) pintaHoja(x);
  musica.suena(x, manda(x));
};

const centro = (titulo: string, sub = '', clase = ''): HTMLElement => h(`section.centro${clase}`, {}, h('h1', {}, titulo), sub ? h('p', {}, sub) : null);
const pPausa = (x: Vista): HTMLElement => centro(M.pausa, x.pausa ? M.pausaMotivo[x.pausa.motivo] : '');

const nombreEquipo = (n: number): string => T.equipos[n] ?? '';
const eligeEquipo = (x: Vista, j: VistaJugador): HTMLElement | null =>
  x.ajustes.equipos === 0 || j.presenta ? null : grupo(M.tuEquipo, h('div.fichitas', {}, ...Array.from({ length: x.ajustes.equipos }, (_y, n) => h(`button.fichita.equipo${n === j.equipo ? '.si' : ''}`, { type: 'button', style: `--c:${COLORES[n] ?? ''}`, 'aria-pressed': String(n === j.equipo), click: orden('equipo', { equipo: n }) }, nombreEquipo(n)))));
const personaje = (j: VistaJugador): HTMLElement => h('button.muestra', { type: 'button', 'aria-label': M.saluda, ...toca(() => { conexion.manda('gesto'); vibra(20); const f = app.querySelector('.muestra .figura'); if (f) { f.classList.remove('salta'); void (f as HTMLElement).offsetWidth; f.classList.add('salta'); } }) }, figura(j.figura, j.color));

const contador = (x: Vista, m: ModoId): HTMLElement => {
  const n = x.ajustes.propia[m];
  /* Parte de lo último, no de lo pintado: dos toques muy seguidos cuentan los dos. */
  const cambia = (d: number) => (): void => ajusta({ propia: { [m]: Math.min(MAX_POR_JUEGO, Math.max(0, (v ?? x).ajustes.propia[m] + d)) } });
  return h('div.contador', {}, h('span', {}, T.juego[m]), h('button.suma', { type: 'button', 'aria-label': `Quitar una de ${T.juego[m]}`, disabled: n === 0, click: cambia(-1) }, '−'), h('b', {}, String(n)), h('button.suma', { type: 'button', 'aria-label': `Añadir una de ${T.juego[m]}`, disabled: n === MAX_POR_JUEGO, click: cambia(1) }, '+'));
};

/** Una ficha con cuántas hay detrás. Vacía se sigue pudiendo tocar: a lo mejor se quita luego otro filtro. */
const ficha = (texto: string, n: number | null, si: boolean, f: () => void): HTMLElement =>
  h(`button.fichita${si ? '.si' : ''}${n === 0 ? '.vacia' : ''}`, { type: 'button', 'aria-pressed': String(si), click: f }, texto, n === null ? null : h('small', {}, String(n)));
const entreAnios = (e: Ajustes['epoca']): HTMLElement => {
  const campo = (valor: number | null, nombre: string): HTMLInputElement => h('input.anio', { type: 'number', inputmode: 'numeric', min: -5000, max: 2100, placeholder: nombre, 'aria-label': nombre, value: valor === null ? '' : String(valor), change: () => {
    const [d, t] = [desde.value, hasta.value];
    if (d === '' && t === '') return ajusta({ epoca: null });
    /* A medio escribir no se toca nada: se espera al otro año. */
    if (d === '' || t === '') return;
    const n = [Number(d), Number(t)].map((y) => Math.max(-5000, Math.min(2100, Math.round(y))));
    ajusta({ epoca: [Math.min(...n), Math.max(...n)] });
  } }) as HTMLInputElement;
  const desde = campo(e && e[0] > -5000 ? e[0] : null, 'Desde');
  const hasta = campo(e && e[1] < 2100 ? e[1] : null, 'Hasta');
  return h('div.entre', {}, h('span', {}, T.sala.entre), desde, h('span', {}, T.sala.y), hasta);
};

const pSala = (x: Vista, j: VistaJugador): HTMLElement => {
  if (!j.anfitrion) return h('section.centro.larga', {}, personaje(j), h('h1', {}, M.dentro), h('p', {}, M.saluda), eligeEquipo(x, j), o.lleva?.tarjeta(x) ?? null, instalador?.tarjeta() ?? null);
  const S = T.sala;
  const a = x.ajustes;
  const falta = !x.hayPantalla ? (o.lleva ? '' : M.faltaTele) : !x.haySonido ? M.faltaSonido : (x.aviso ?? '');
  const ausentes = x.jugadores.some((p) => !p.conectado);
  const actual = (): Ajustes => (v ?? x).ajustes;
  /* Un tema que ya no existe (de unas preguntas que se han quitado) no puede dejar la partida vacía. */
  const elegidos = a.temas.filter((t) => !x.banco || x.banco.temas.some((y) => y.tema === t));
  const filtrado = elegidos.length > 0 || a.epoca !== null || a.nivel !== 'mezcla' || a.fotos !== 'si' || a.peques || a.fuente !== 'todas';
  const hay = x.banco ? x.banco.aptas + x.banco.numeros : 0;
  return h('section.mando', {},
    h('div.cabeza.chica', {}, personaje(j), h('h1', {}, M.mandas)),
    o.lleva?.tarjeta(x) ?? null,
    falta ? h('p.falta', { role: 'status' }, falta) : null,
    grupo(S.partida, chips<VeladaId>(T.velada, (k) => k === a.velada, (velada) => ajusta({ velada })), a.velada === 'propia' ? h('div.medida', {}, ...MODOS.map((m) => contador(x, m))) : null,
      MODOS.some((m) => m === a.velada) ? null : interruptor(S.mezcla, a.mezcla, (mezcla) => ajusta({ mezcla }))),
    grupo(S.unJuego, chips<VeladaId>(T.juego, (k) => k === a.velada, (velada) => ajusta({ velada }))),
    grupo(S.equipos, chips<string>({ 0: S.libre, 2: '2', 3: '3', 4: '4', 5: '5', 6: '6' }, (k) => k === String(a.equipos), (n) => ajusta({ equipos: Number(n) })), a.equipos ? boton(S.mezclar, '.lado', orden('mezclar')) : null),
    eligeEquipo(x, j),
    selector<EstiloLectura>(S.voz, T.estilo, a.estilo, (estilo) => ajusta({ estilo })),
    plegable(S.preguntas, [elegidos.length === 1 ? (elegidos[0] ?? '') : elegidos.length ? `${elegidos.length} temas` : '', a.epoca ? nombreEpoca(a.epoca) : '', a.nivel === 'mezcla' ? '' : T.nivel[a.nivel], a.fotos === 'si' ? '' : T.fotos[a.fotos]].filter((t) => t).join(' · ') || S.todo,
      x.banco ? grupo(S.temas, h('div.fichitas', {}, ficha(S.todosTemas, null, elegidos.length === 0, () => ajusta({ temas: [] })), ...x.banco.temas.map(({ tema, n }) => ficha(tema, n, elegidos.indexOf(tema) >= 0, () => ajusta({ temas: tocaTema(actual().temas, tema) }))))) : null,
      grupo(S.epoca, h('div.fichitas', {}, ficha(S.todosAnios, null, a.epoca === null, () => ajusta({ epoca: null })), ...EPOCAS.map((e) => ficha(e.rotulo, null, dentroDe(e.tramo, a.epoca), () => ajusta({ epoca: tocaEpoca(actual().epoca, e.tramo) })))),
        entreAnios(a.epoca), a.epoca ? h('p.nota', {}, S.epocaAyuda) : null),
      selector<Nivel>(S.nivel, T.nivel, a.nivel, (nivel) => ajusta({ nivel })),
      selector<Fotos>(S.fotos, T.fotos, a.fotos, (fotos) => ajusta({ fotos })),
      a.fotos === 'no' ? null : h('p.nota', {}, S.fotosAyuda),
      x.banco && x.banco.propias > 0 ? selector<Fuente>(S.fuente, T.fuente, a.fuente, (fuente) => ajusta({ fuente })) : null,
      interruptor(S.peques, a.peques, (peques) => ajusta({ peques })),
      x.banco ? h(`p.nota${hay < 30 ? '.falta' : ''}`, { role: 'status' }, hay === 0 ? S.sinNinguna : `${S.hay(x.banco.aptas, x.banco.numeros)}${hay < 30 ? ` ${S.pocas}` : ''}`) : null,
      filtrado ? boton(S.quitaFiltros, '.lado', () => ajusta({ temas: [], epoca: null, nivel: 'mezcla', fotos: 'si', peques: false, fuente: 'todas' })) : null,
      h('div.fila', {}, boton(S.cargar, '.lado', abreCarga), x.banco && x.banco.cargadas > 0 ? boton(S.quitar(x.banco.cargadas), '.lado', orden('descargar')) : null)),
    plegable(T.musica.titulo, T.musica.corta[a.musica.fuente], musica.nodo(x, repinta)),
    plegable(S.reglas, `${a.segundos} s`,
      selector<string>(S.tiempo, { 10: '10 s', 15: '15 s', 20: '20 s', 30: '30 s', 45: '45 s' }, String(a.segundos), (s) => ajusta({ segundos: Number(s) })),
      interruptor(S.rapidez, a.velocidad, (velocidad) => ajusta({ velocidad })),
      interruptor(S.restar, a.restar, (restar) => ajusta({ restar })),
      interruptor(S.alcanza, a.alcanza, (alcanza) => ajusta({ alcanza }))),
    interruptor(S.presento, j.presenta, (si) => conexion.manda('presentar', { si })),
    ausentes ? boton(S.limpiar, '.lado', orden('limpiar')) : null,
    instalador?.tarjeta() ?? null,
  );
};

const responde = (i: number): void => {
  if (!v || tocado) return;
  tocado = { pregunta: v.numero, opcion: i };
  actua(v, { opcion: i });
  pinta();
};
type Mando = { readonly textos: readonly string[] | null; readonly elegida: number | null; readonly fuera?: readonly number[]; readonly activas: boolean; readonly provisional?: boolean; readonly votos?: readonly number[] | null; readonly alTocar?: (i: number) => void };
const mandoOpciones = (m: Mando): HTMLElement => {
  const total = (m.votos ?? []).reduce((a, b) => a + b, 0);
  const fija = m.elegida !== null && !m.provisional;
  const vale = (i: number): boolean => m.activas && !fija && (m.fuera ?? []).indexOf(i) < 0;
  return h(`div.mandoOpciones${m.activas ? '' : '.quietas'}${m.elegida === null ? '' : '.elegida'}`, {}, ...LETRAS.map((l, i) =>
    h(`button.op.o${i}${m.elegida === i ? '.mia' : ''}`, { type: 'button', disabled: !vale(i), 'aria-label': `${l}. ${m.textos?.[i] ?? ''}`, ...toca(() => { if (vale(i)) (m.alTocar ?? responde)(i); }) },
      forma(i), h('b', {}, l), h('span', {}, m.textos?.[i] ?? ''), m.votos ? h('i.votos', {}, total ? `${Math.round(((m.votos[i] ?? 0) / total) * 100)} %` : '–') : null)));
};

const pulsa = (): void => {
  if (!v || Date.now() < pulsoEn) return;
  pulsoEn = Date.now() + 250;
  conexion.manda('accion', { pulso: true, numero: v.numero }, performance.now());
  vibra(40);
  const b = document.getElementById('pulsador');
  if (b) b.className += ' hundido';
  setTimeout(pinta, 260);
};
const botonPulsador = (texto: string, clase: string): HTMLElement => h(`button.pulsador${clase}`, { id: 'pulsador', type: 'button', ...toca(pulsa) }, h('span', {}, texto));

/** Puesto y distancia al de delante: del equipo, si se juega por equipos. */
const lugar = (x: Vista, j: VistaJugador): HTMLElement => {
  const filas = x.equipos.length ? x.equipos.map((e) => ({ id: e.id, nombre: nombreEquipo(e.equipo), puntos: e.puntos, puesto: e.puesto })) : x.jugadores.filter((p) => !p.presenta);
  const mia = filas.filter((f) => f.id === (x.equipos.length ? `#${j.equipo}` : j.id))[0];
  if (!mia) return h('p.lugar');
  const delante = [...filas].sort((a, b) => b.puntos - a.puntos).filter((f) => f.puesto < mia.puesto).slice(-1)[0];
  const empatado = filas.filter((f) => f.id !== mia.id && f.puesto === mia.puesto)[0];
  return h('p.lugar', {}, h('b', {}, `${x.equipos.length ? `${mia.nombre}: ` : ''}${M.puesto(mia.puesto, filas.length)}`), ' ', delante ? M.delante(delante.puntos - mia.puntos, delante.nombre) : empatado ? M.empate(empatado.nombre) : M.primero);
};

const premio = (nivel: number): string => T.puntos(PREMIOS[nivel - 1] ?? 0);
type Resumen = { readonly titulo: string; readonly tono: 'bien' | 'mal' | ''; readonly sub?: string };
const resumen = (x: Vista, j: VistaJugador): Resumen => {
  const g = x.juego;
  if (g?.tipo === 'escalera' && g.mio && g.mio.antes.estado === 'sube') {
    const m = g.mio;
    if (m.hecho === 'planta') return { titulo: E.plantado, tono: 'bien', sub: E.vas(m.nivel, premio(m.nivel)) };
    if (m.hecho === 'salto') return { titulo: E.saltado, tono: '', sub: E.igual };
    if (m.nivel > m.antes.nivel) return { titulo: m.estado === 'cima' ? E.cima : E.sube, tono: 'bien', sub: E.vas(m.nivel, premio(m.nivel)) };
    return m.estado === 'cae' ? { titulo: E.caes, tono: 'mal', sub: E.caesA(m.nivel) } : { titulo: M.nada, tono: '', sub: E.igual };
  }
  if (g?.tipo === 'cifras') {
    const mia = (g.lista ?? []).filter((l) => l.quien === j.id)[0];
    return !mia ? { titulo: M.nada, tono: '' } : mia.exacta ? { titulo: M.clavada, tono: 'bien' } : mia.puesto > 0 ? { titulo: M.cerca, tono: 'bien' } : { titulo: M.lejos, tono: 'mal' };
  }
  if (g?.tipo === 'vidas') {
    const v3 = g.vidas.filter((w) => w.quien === j.id)[0]?.vidas ?? 0;
    const W = T.vidas;
    const pierde = g.pierden.indexOf(j.id) >= 0;
    const sub = pierde ? (v3 === 0 ? W.caes : W.quedan(v3)) : v3 === 0 ? W.grada : g.fin ? W.premio(v3) : W.quedan(v3);
    return { titulo: pierde ? (g.mia === null ? M.nada : W.pierdes) : g.mia === null ? M.nada : j.gana > 0 && g.fin && v3 > 0 ? W.enPie : j.gana > 0 ? M.acierto : M.fallo, tono: pierde ? 'mal' : j.gana > 0 ? 'bien' : '', sub };
  }
  if (g?.tipo === 'apuesta') {
    const mia = g.lista?.filter((l) => l.quien === j.id)[0];
    const bien = g.mia !== null && g.mia === x.solucion?.correcta;
    return { titulo: bien ? T.apuesta.ganas : g.mia === null ? M.nada : T.apuesta.pierdes, tono: bien ? 'bien' : 'mal', sub: mia ? T.apuesta.tienes(mia.saldo) : '' };
  }
  if (g?.tipo === 'bomba') {
    if (g.estalla) return g.lleva === j.id ? { titulo: T.bomba.boom, tono: 'mal' } : { titulo: T.bomba.libre, tono: 'bien' };
    if (g.lleva === j.id) return g.suelta ? { titulo: T.bomba.fuera, tono: 'bien' } : { titulo: T.bomba.sigues, tono: 'mal' };
    return { titulo: g.despues === j.id ? T.bomba.tuya : '…', tono: '' };
  }
  if (g?.tipo === 'trola') {
    const mio = g.mio;
    const voto = mio?.voto ?? null;
    const q = voto === null ? undefined : g.quien?.[voto];
    const pican = mio && mio.propia >= 0 ? (g.quien?.[mio.propia]?.votos ?? []) : [];
    const ns = pican.map((id) => otro(x, id));
    const engano = ns.length === 1 ? T.trola.pican(ns[0] ?? '') : ns.length > 1 ? T.trola.picanVarios(`${ns.slice(0, -1).join(', ')} y ${ns[ns.length - 1] ?? ''}`) : '';
    if (!q) return { titulo: M.nada, tono: engano ? 'bien' : '', sub: engano };
    if (q.verdad) return { titulo: T.trola.acierto, tono: 'bien', sub: engano };
    return { titulo: T.trola.fallo, tono: engano ? '' : 'mal', sub: `${q.autores.length ? T.trola.dela(q.autores.map((id) => otro(x, id)).join(' y ')) : T.trola.juego}. ${engano}`.trim() };
  }
  const participo = g?.tipo === 'todos' ? g.mia !== null : g?.tipo === 'escalera' ? g.mio?.opcion != null : g?.tipo === 'pulsador' && (g.ganador === j.id || g.fuera.indexOf(j.id) >= 0);
  if (j.gana > 0) return { titulo: M.acierto, tono: 'bien' };
  return participo ? { titulo: M.fallo, tono: 'mal' } : { titulo: g?.tipo === 'pulsador' ? M.libre : M.nada, tono: '' };
};
const pResultado = (x: Vista, j: VistaJugador): HTMLElement => {
  const r = resumen(x, j);
  const s = x.solucion;
  return h(`section.centro.resultado${r.tono ? `.${r.tono}` : ''}`, {},
    h('h1', {}, r.titulo),
    j.gana !== 0 ? h('strong', {}, `${j.gana > 0 ? '+' : ''}${T.puntos(j.gana)}`) : null,
    r.sub ? h('p', {}, r.sub) : null,
    x.juego?.tipo === 'vidas' ? h('p.vidas', {}, corazones(x.juego.vidas.filter((w) => w.quien === j.id)[0]?.vidas ?? 0, 3)) : null,
    x.juego?.tipo === 'trola' ? (r.tono === 'bien' && x.juego.mio?.voto != null && x.juego.quien?.[x.juego.mio.voto]?.verdad ? null : h('p.era', {}, M.era(x.juego.textos?.[(x.juego.quien ?? []).map((q) => q.verdad).indexOf(true)] ?? ''))) : x.juego?.tipo === 'bomba' && x.juego.lleva !== j.id ? null : s && s.numero !== null ? h('p.era', {}, M.era(T.cifra(s.numero, x.pregunta?.unidad ?? ''))) : s && r.tono !== 'bien' ? h('p.era', {}, forma(s.correcta), h('span', {}, x.pregunta?.opciones?.[s.correcta] ?? '')) : null,
    r.tono === 'bien' && j.racha > 1 && x.modo?.id === 'todos' ? h('p', {}, `${j.racha} seguidas`) : null,
    x.modo?.rafaga && x.fase === 'revelar' ? null : lugar(x, j));
};

const pEscalera = (x: Vista): HTMLElement => {
  const g = x.juego;
  if (g?.tipo !== 'escalera' || !g.mio) return centro('…');
  const m = g.mio;
  const sube = m.estado === 'sube';
  const abierta = x.fase === 'abrir' && m.hecho === null;
  const elegida = m.opcion ?? tocado?.opcion ?? (typeof duda?.que === 'number' ? duda.que : null);
  const guia = m.hecho === 'planta' ? E.plantado : m.hecho === 'salto' ? E.saltado : m.hecho !== null || tocado ? M.enviado : x.fase === 'leer' ? M.escucha : x.fase === 'cerrar' ? M.tarde : (x.pregunta?.texto ?? '');
  /* Desde la grada no hay nada que perder: se contesta a la primera. */
  const propone = (i: number): void => { if (!sube) return responde(i); duda = { pregunta: x.numero, que: i }; vibra(15); pinta(); };
  const pie = !sube
    ? h('p.guia', {}, E.grada)
    : !abierta || tocado
      ? h('p.guia', {}, m.hecho !== null || tocado ? E.espera : E.cae(m.seguro))
      : duda?.que === 'planta'
        ? h('div.confirma', {}, h('p', {}, E.plantarseSeguro(premio(m.nivel))), boton(E.no, '.lado', () => { duda = null; pinta(); }), boton(E.si, '.principal', () => { duda = null; actua(x, { planta: true }); pinta(); }))
        : duda
          ? h('div.confirma', {}, h('p', {}, E.segura), boton(E.definitiva, '.principal', () => { const q = duda?.que; if (typeof q === 'number') { duda = null; responde(q); } }))
          : h('div.comodines', {}, ...(Object.keys(E.comodin) as Comodin[]).map((c) => h('button.lado', { type: 'button', title: E.comodinAyuda[c], 'aria-label': `${E.comodin[c]}. ${E.comodinAyuda[c]}`, disabled: m.gastados.indexOf(c) >= 0, click: () => { actua(x, { comodin: c }); } }, E.comodin[c])), h('button.lado.planto', { type: 'button', disabled: m.nivel === 0, click: () => { duda = { pregunta: x.numero, que: 'planta' }; pinta(); } }, E.plantarse));
  return h('section.contesta', {},
    h('p.escalon', {}, h('b', {}, sube ? E.vas(m.nivel, premio(m.nivel)) : m.estado === 'cima' ? E.cima : m.estado === 'planta' ? `${E.plantado} · ${premio(m.nivel)}` : E.caesA(m.nivel)), sube && abierta ? h('span', {}, E.cae(m.seguro)) : null),
    h('p.guia', {}, guia),
    mandoOpciones({ textos: x.pregunta?.opciones ?? null, elegida, fuera: m.quitadas, activas: abierta && !tocado, provisional: m.opcion === null && !tocado, votos: m.publico, alTocar: propone }),
    pie);
};

const pCifras = (x: Vista): HTMLElement => {
  const g = x.juego;
  const unidad = x.pregunta?.unidad ?? '';
  const mia = g?.tipo === 'cifras' ? g.mia : null;
  if (mia !== null || cifra.enviada) return centro(M.enviado, T.cifra(mia ?? Number(cifra.texto), unidad), '.secreta');
  if (x.fase !== 'abrir') return centro(x.fase === 'cerrar' ? M.tarde : M.escucha);
  const visor = h('output.visor', { 'aria-live': 'polite' });
  const enviar = h('button.principal', { type: 'button', click: () => { if (cifra.texto === '') return; cifra = { ...cifra, enviada: true }; actua(x, { valor: Number(cifra.texto) }); pinta(); } }, M.enviar) as HTMLButtonElement;
  const muestra = (): void => { visor.textContent = cifra.texto === '' ? M.tuCifra : T.cifra(Number(cifra.texto), unidad); visor.className = `visor${cifra.texto === '' ? ' vacio' : ''}`; enviar.disabled = cifra.texto === ''; };
  const tecla = (rotulo: string, f: () => void, nombre = rotulo): HTMLElement => h('button.tecla', { type: 'button', 'aria-label': nombre, ...toca(() => { f(); vibra(10); muestra(); }) }, rotulo);
  const escribe = (d: string) => (): void => { const t = cifra.texto === '0' ? d : cifra.texto + d; if (t.length <= 12) cifra = { ...cifra, texto: t }; };
  muestra();
  return h('section.contesta', {}, h('p.guia', {}, x.pregunta?.texto ?? ''), visor,
    h('div.teclado', {}, ...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => tecla(d, escribe(d))), tecla('000', () => { if (cifra.texto !== '' && cifra.texto !== '0' && cifra.texto.length <= 9) cifra = { ...cifra, texto: `${cifra.texto}000` }; }, 'Tres ceros'), tecla('0', escribe('0')), tecla('⌫', () => { cifra = { ...cifra, texto: cifra.texto.slice(0, -1) }; }, M.borrar)),
    h('div.envia', {}, enviar));
};

const pPulsador = (x: Vista, j: VistaJugador): HTMLElement => {
  const g = x.juego;
  if (g?.tipo !== 'pulsador') return centro('…');
  if (g.turno === j.id) return h('section.contesta', {}, h('h1', {}, M.tuTurno), mandoOpciones({ textos: x.pregunta?.opciones ?? null, elegida: tocado?.opcion ?? null, fuera: g.descartadas, activas: true }));
  if (g.fuera.indexOf(j.id) >= 0) return centro(x.equipos.length ? M.fueraEquipo : M.fuera, '', '.mal');
  const mia = g.diferencias.filter((d) => d.quien === j.id)[0];
  if (g.turno) return centro(M.otro(otro(x, g.turno), g.miPulso === 'perdido' && mia ? mia.ms : null));
  if (x.fase === 'cerrar') return centro('…');
  const veto = g.esperaHasta !== null && conexion.horaJuego(x) < g.esperaHasta;
  if (veto) setTimeout(() => { clave = ''; pinta(); }, Math.max(60, (g.esperaHasta ?? 0) - conexion.horaJuego(x) + 20));
  if (g.miPulso === 'enviado') return h('section.centro', {}, botonPulsador('…', '.hundido'), h('p', {}, M.esperando));
  return h('section.centro', {}, botonPulsador(x.fase === 'preparar' ? M.ojo : M.pulsa, x.fase === 'preparar' ? '.pronto' : veto ? '.vetado' : ''), h('p', {}, veto ? M.pronto : g.rebote ? '¡Rebote!' : ' '));
};

/* ---- La apuesta: se decide viendo solo el tema ---- */
const pApuesta = (x: Vista): HTMLElement => {
  const g = x.juego;
  const A = T.apuesta;
  if (g?.tipo !== 'apuesta' || !g.mio) return centro('…');
  const { mio } = g;
  /* La cifra va aparte para poder taparla cuando este móvil se está viendo en la tele. */
  if (mio.fichas !== null) return h('section.centro', {}, h('h1', {}, A.hecha), h('p.jugada.secreta', {}, h('b', {}, T.puntos(mio.fichas))), h('p', {}, A.espera));
  return h('section.contesta.apuesta', {}, h('p.guia', {}, A.tema), h('h1', {}, x.pregunta?.tema ?? ''), h('p.guia', {}, h('b', {}, A.cuanto)),
    h('div.fichones', {}, ...[100, 300, 600, 1000].map((f) => h('button.fichon', { type: 'button', disabled: mio.puede.indexOf(f) < 0, ...toca(() => { if (mio.puede.indexOf(f) >= 0) actua(x, { apuesta: f }); }) }, T.puntos(f)))),
    h('p.guia', {}, mio.saldo > 0 ? A.tienes(mio.saldo) : A.fiado));
};

/* ---- La bomba ---- */
const pBomba = (x: Vista, j: VistaJugador): HTMLElement => {
  const g = x.juego;
  const B = T.bomba;
  if (g?.tipo !== 'bomba') return centro('…');
  if (g.lleva !== j.id) return centro(B.otro(otro(x, g.lleva)), g.despues === j.id ? B.despues : B.tranqui);
  const mia = g.mia ?? tocado?.opcion ?? null;
  const abierta = x.fase === 'leer' || x.fase === 'abrir';
  return h('section.contesta.mecha', {}, h('h1', {}, B.tuya), h('p.guia', {}, x.pregunta?.texto || B.acierta), mandoOpciones({ textos: x.pregunta?.opciones ?? null, elegida: mia, activas: abierta }));
};

/* ---- La trola ---- */
const cajaTrola = h('input', { type: 'text', maxlength: 30, placeholder: T.trola.caja, 'aria-label': T.trola.caja, autocomplete: 'off', autocorrect: 'off', enterkeyhint: 'send' }) as HTMLInputElement;
const cuela = (): void => {
  if (!v || trola.enviada || cajaTrola.value.trim() === '') return;
  trola.enviada = true;
  actua(v, { trola: cajaTrola.value });
  cajaTrola.value = '';
  /* Si la rechaza, llega una vista que lo dice; si no llega nada, se puede volver a intentar. */
  setTimeout(() => { if (trola.enviada && v?.juego?.tipo === 'trola' && v.juego.mio?.texto == null) { trola.enviada = false; pinta(); } }, 1500);
};
const formaTrola = h('form.cuela', { submit: (e) => { e.preventDefault(); cuela(); } }, cajaTrola, h('button.principal', { type: 'submit' }, T.trola.manda));
/** Lo que se está escribiendo se cuela solo en el último segundo. */
const COLCHON_MS = 1200;
const apura = (): void => {
  clearTimeout(trola.plazo);
  const x = v;
  const g = x?.juego;
  if (!x || x.pausa || g?.tipo !== 'trola' || g.fase !== 'escribe') return;
  const queda = g.hasta - conexion.horaJuego(x) - COLCHON_MS;
  if (queda > 50) trola.plazo = window.setTimeout(apura, queda); else cuela();
};
const pTrola = (x: Vista): HTMLElement => {
  const g = x.juego;
  const R = T.trola;
  if (g?.tipo !== 'trola' || !g.mio) return centro('…');
  if (x.fase === 'leer') return centro(M.escucha);
  if (g.fase === 'escribe') {
    if (x.fase !== 'abrir') return centro(M.tarde);
    if (g.mio.texto !== null) return h('section.centro.secreta', {}, h('h1', {}, R.colada), h('p', {}, `«${g.mio.texto}»`), h('p', {}, R.espera));
    apura();
    setTimeout(() => cajaTrola.focus({ preventScroll: true }), 0);
    return h('section.contesta.escribe', {}, h('h1', {}, R.inventa), h('p.guia', {}, x.pregunta?.texto ?? ''), g.mio.rechazo ? h('p.falta', { role: 'alert' }, g.mio.rechazo === 'verdad' ? R.verdad : R.fea) : null, formaTrola);
  }
  const voto = g.mio.voto ?? (tocado ? tocado.opcion : null);
  const { propia } = g.mio;
  const vota = (i: number): void => { if (!v || tocado || i === propia) return; tocado = { pregunta: v.numero, opcion: i }; actua(v, { voto: i }); pinta(); };
  return h('section.contesta', {}, h('p.guia', {}, voto !== null ? R.votada : x.fase === 'abrir' ? `${x.pregunta?.texto ?? ''} ${R.busca}` : M.tarde),
    h(`div.votar${voto === null ? '' : '.elegida'}`, {}, ...(g.textos ?? []).map((t, i) => h(`button.voto${voto === i ? '.mia' : ''}${i === propia ? '.propia' : ''}`, { type: 'button', disabled: voto !== null || i === propia || x.fase !== 'abrir', click: () => vota(i) }, h('b', {}, String(i + 1)), h('span', {}, t), i === propia ? h('i', {}, R.tuya) : null))));
};

const pPodio = (x: Vista, j: VistaJugador): HTMLElement => {
  const e = x.equipos.filter((y) => y.equipo === j.equipo)[0];
  const puesto = e?.puesto ?? j.puesto;
  return h('section.centro.resultado.larga', {}, personaje(j), h('h1', {}, puesto === 1 ? (e ? M.ganais : M.ganas) : M.fin), h('strong', {}, `${puesto}.º`),
    h('p', {}, e ? `${nombreEquipo(e.equipo)}: ${T.puntos(e.puntos)} puntos. Tú, ${T.puntos(j.puntos)}` : `${T.puntos(j.puntos)} puntos entre ${x.jugadores.filter((p) => !p.presenta).length} jugadores`),
    ...x.premios.filter((p) => p.quien === j.id).map((p) => h('p.premio', {}, `${p.titulo}: ${p.dato}`)), instalador?.tarjeta() ?? null);
};

const pJuego = (x: Vista, j: VistaJugador): HTMLElement => {
  const g = x.juego;
  if (x.fase === 'sala') return pSala(x, j);
  if (x.fase === 'podio') return pPodio(x, j);
  if (x.oro && x.oro.indexOf(j.id) < 0) return centro(M.oro, M.oroMira(x.oro.map((id) => otro(x, id)).join(' y ')));
  if (x.fase === 'presentacion') return centro(x.modo?.nombre ?? '', x.modo?.explicacion ?? '');
  if (x.fase === 'revelar' || x.fase === 'puntos') return pResultado(x, j);
  if (g?.tipo === 'pulsador') return pPulsador(x, j);
  if (g?.tipo === 'apuesta' && x.fase === 'preparar') return pApuesta(x);
  if (x.fase === 'preparar') return x.modo?.rafaga && x.paso.pregunta > 1 ? centro('…') : centro(T.pantalla.pregunta(x.paso.pregunta, x.paso.preguntas), x.pregunta?.tema ?? '');
  if (g?.tipo === 'escalera') return pEscalera(x);
  if (g?.tipo === 'cifras') return pCifras(x);
  if (g?.tipo === 'bomba') return pBomba(x, j);
  if (g?.tipo === 'trola') return pTrola(x);
  const mia = g?.tipo === 'todos' || g?.tipo === 'vidas' || g?.tipo === 'apuesta' ? (g.mia ?? tocado?.opcion ?? null) : null;
  const abierta = x.fase === 'abrir' || (x.modo?.rafaga === true && x.fase === 'leer');
  const quedan = g?.tipo === 'vidas' ? (g.vidas.filter((w) => w.quien === j.id)[0]?.vidas ?? 0) : null;
  const franja = quedan !== null ? h('p.escalon', {}, h('b', {}, quedan ? T.vidas.quedan(quedan) : T.vidas.grada), quedan ? corazones(quedan, 3) : null) : g?.tipo === 'apuesta' && g.mio?.fichas ? h('p.escalon.secreta', {}, h('b', {}, T.apuesta.llevas(g.mio.fichas))) : null;
  return h('section.contesta', {}, franja, h('p.guia', {}, mia !== null ? M.enviado : abierta ? (x.pregunta?.texto ?? '') : x.fase === 'leer' ? M.escucha : M.tarde), mandoOpciones({ textos: x.pregunta?.opciones ?? null, elegida: mia, activas: abierta }));
};

const pPresentador = (x: Vista): HTMLElement => {
  if (x.fase === 'sala') { const j = yo(x); return j ? pSala(x, { ...j, anfitrion: true }) : centro(''); }
  const g = x.juego;
  const p = x.pregunta;
  const s = x.solucion;
  const juegan = x.jugadores.filter((j) => !j.presenta).sort((a, b) => b.puntos - a.puntos);
  const respondieron = g && g.tipo !== 'pulsador' && g.tipo !== 'bomba' ? g.respondieron.length : null;
  const fila = (id: string, nombre: string, puntos: number, dibujo: HTMLElement, conBotones: boolean): HTMLElement =>
    h('li', {}, dibujo, h('span', {}, nombre), conBotones ? boton('−100', '.suma', orden('sumar', { quien: id, puntos: -100 })) : null, h('b', {}, T.puntos(puntos)), conBotones ? boton('+100', '.suma', orden('sumar', { quien: id, puntos: 100 })) : null);
  return h('section.guion', {},
    h('p.guia', {}, `${T.pantalla.pregunta(x.paso.pregunta, x.paso.preguntas)} · ${x.modo?.nombre ?? ''}`),
    p ? h('h1', {}, p.texto || p.tema) : null,
    p && s ? h('p.solucion', {}, s.numero !== null ? T.cifra(s.numero, p.unidad ?? '') : forma(s.correcta), s.numero !== null ? null : `${LETRAS[s.correcta] ?? ''}. ${p.opciones?.[s.correcta] ?? ''}`) : null,
    s?.explicacion ? h('p.nota', {}, s.explicacion) : null,
    respondieron !== null && x.fase === 'abrir' ? h('p', {}, `Han contestado ${respondieron} de ${juegan.length}`) : null,
    g?.tipo === 'pulsador' && g.turno ? h('p', {}, T.pantalla.contesta(otro(x, g.turno))) : null,
    g?.tipo === 'bomba' ? h('p', {}, T.pantalla.tiene(otro(x, g.lleva))) : null,
    g?.tipo === 'trola' && g.textos ? h('p.nota', {}, g.textos.map((t, i) => `${i + 1}. ${t}`).join(' · ')) : null,
    x.equipos.length ? h('ul.marcador', {}, ...[...x.equipos].sort((a, b) => b.puntos - a.puntos).map((e) => fila(e.id, nombreEquipo(e.equipo), e.puntos, h('i.bola', { style: `background:${COLORES[e.equipo] ?? ''}` }), true))) : null,
    h('ul.marcador', {}, ...juegan.map((j) => fila(j.id, j.nombre, j.puntos, figura(j.figura, j.color), x.equipos.length === 0))));
};

const barra = (x: Vista, j: VistaJugador): HTMLElement => {
  const mas = boton('Más', '.lado', () => { hojaAbierta = true; pintaHoja(x); });
  if (x.fase === 'sala') return h('footer', {}, mas, boton(M.empezar, '.principal', () => { despierta.arranca(); conexion.manda('empezar'); }));
  if (x.fase === 'podio') return h('footer', {}, boton(M.aSala, '.lado', orden('sala')), boton(M.otra, '.principal', orden('empezar')));
  if (x.pausa) return h('footer', {}, mas, x.pausa.motivo === 'manual' ? boton('Seguir', '.principal', orden('seguir')) : null);
  const fino = !j.presenta && (x.fase === 'leer' || x.fase === 'abrir' || x.fase === 'cerrar' || x.fase === 'preparar' || x.modo?.rafaga === true);
  return h(`footer${fino ? '.fino' : ''}`, {}, mas, boton('Pausa', '.lado', orden('pausa')), fino ? null : boton('Siguiente', '.principal', orden('siguiente')));
};

/* Una sola caja de texto para toda la partida: si se volviera a crear, se perdería lo escrito. */
const eco = h('p.eco', { role: 'status' });
const dichoA = (x: Vista): Dicho | null => {
  const equipos = x.equipos.map((e) => { const n = nombreEquipo(e.equipo); return { id: e.id, rotulo: n, nombres: [n, n.replace(/e?s$/, ''), n.replace(/s$/, '')] }; });
  return interpreta(caja.value, [...equipos, ...(x.equipos.length ? [] : x.jugadores.filter((j) => !j.presenta).map((j) => ({ id: j.id, rotulo: j.nombre, nombres: [j.nombre] })))]);
};
const obedece = (e: Event): void => {
  e.preventDefault();
  const x = v;
  if (!x || caja.value.trim() === '') return;
  const d = dichoA(x);
  if (!d) { eco.textContent = M.noEntiendo; return; }
  if (d.tipo === 'sumar' && !yo(x)?.presenta) { eco.textContent = M.soloPresenta; return; }
  if (d.confirma && !window.confirm(`¿${d.hace}?`)) return;
  conexion.manda(d.tipo, d.datos);
  eco.textContent = `Hecho: ${d.hace.charAt(0).toLowerCase()}${d.hace.slice(1)}.`;
  caja.value = '';
};
const caja = h('input', { type: 'text', maxlength: 80, placeholder: M.ordenesEjemplo, 'aria-label': M.ordenes, autocomplete: 'off', enterkeyhint: 'send' }) as HTMLInputElement;
const dictado = h('form.dictado', { submit: obedece }, h('label', {}, M.ordenes), h('div.renglon', {}, caja, h('button.lado', { type: 'submit' }, 'Hazlo')), eco);

/* ---------- Llevar preguntas del móvil a la tele ---------- */
let alCargar: ((tanda: number, nuevas: number) => void) | null = null;
const TANDA_BYTES = 2800;
const ESPERA_CARGA_MS = 15_000;
/** Los mensajes de la sala son cortos: van por tandas, y la tele confirma cada una. Repetir el envío no duplica nada. */
const lleva = (ps: readonly Pregunta[]): Promise<number> => new Promise((si, no) => {
  const tandas: object[][] = [];
  let bytes = Infinity;
  ps.map(enLimpio).forEach((p) => {
    const b = new Blob([JSON.stringify(p)]).size + 1;
    if (bytes + b > TANDA_BYTES) { tandas.push([]); bytes = 0; }
    tandas[tandas.length - 1]?.push(p);
    bytes += b;
  });
  const faltan = new Set(tandas.map((_t, i) => i));
  let nuevas = 0;
  let plazo: ReturnType<typeof setTimeout>;
  const espera = (): void => { clearTimeout(plazo); plazo = setTimeout(() => { alCargar = null; no(new Error('sin respuesta')); }, ESPERA_CARGA_MS); };
  alCargar = (tanda, n) => {
    if (!faltan.delete(tanda)) return;
    nuevas += n;
    if (faltan.size > 0) return espera();
    clearTimeout(plazo);
    alCargar = null;
    si(nuevas);
  };
  espera();
  tandas.forEach((lista, tanda) => setTimeout(() => conexion.manda('cargar', { tanda, lista }), tanda * 120));
});
const abreCarga = (): void => {
  const S = T.sala;
  conexion.manda('reserva');
  const acepta = async (ps: readonly Pregunta[], di: (t: string) => void): Promise<readonly HTMLElement[] | string> => {
    const van = ps.filter((p) => !p.imagen || esLejana(p.imagen));
    const fotos = ps.length - van.length;
    if (van.length === 0) return S.conFoto(fotos);
    di(S.mandando);
    let nuevas: number;
    try { nuevas = await lleva(van); } catch { return S.noLlega; }
    const elige = (fuente: Fuente) => (): void => { cierraHoja(); ajusta(fuente === 'propias' ? { fuente, temas: [], epoca: null, nivel: 'mezcla', fotos: 'si', peques: false } : { fuente }); };
    return [h('p', {}, h('b', {}, S.llegan(nuevas, van.length - nuevas)), fotos ? ` ${S.conFoto(fotos)}` : ''), h('div.fila', {}, boton(S.soloEstas, '.lado.si', elige('propias')), boton(S.mezcladas, '.lado', elige('todas'))), h('p', {}, S.justo)];
  };
  const cargador = creaCargador({ origen: 'sala', ya: () => [], rotulo: S.cargarN, acepta });
  const mias = o.propias?.lee() ?? [];
  const resultado = h('div.mias', { role: 'status' });
  const usa = mias.length ? boton(S.mandar(mias.length), '.lado.si', () => { void acepta(mias, (t) => { resultado.textContent = t; }).then((r) => { if (typeof r === 'string') resultado.textContent = r; else pon(resultado, h('div.cargadas', {}, ...r)); }); }) : null;
  hojaAbierta = false;
  hoja.className = 'abierta';
  pon(hoja, h('div.panel', {}, h('div.tira', {}, h('h2', {}, S.cargar), boton('Cerrar', '.lado', cierraHoja)),
    o.propias ? h('div.fila', {}, usa, h('a.lado', { href: o.propias.crear, target: o.lleva ? '_blank' : false }, S.crear)) : null, resultado, cargador.nodo));
  hoja.scrollTop = 0;
};

const cierraHoja = (): void => { hojaAbierta = false; hoja.className = ''; eco.textContent = ''; pon(hoja); };
const pintaHoja = (x: Vista): void => {
  const j = yo(x);
  if (!j || !manda(x)) return cierraHoja();
  /* Mientras se escribe una orden no se repinta: el teclado del móvil se cerraría. */
  if ((document.activeElement === caja && caja.value !== '') || escribiendo()) return;
  const jugando = x.fase !== 'sala' && x.fase !== 'podio';
  const y = hoja.scrollTop;
  const haz = (tipo: string, pregunta?: string) => (): void => { if (!pregunta || window.confirm(pregunta)) { conexion.manda(tipo); cierraHoja(); } };
  const deslizador = (texto: string, k: 'voz' | 'musica' | 'efectos'): HTMLElement => h('label.volumen', {}, h('span', {}, texto), h('input', { type: 'range', min: 0, max: 1, step: 0.1, value: x.ajustes.volumen[k], change: (e) => ajusta({ volumen: { [k]: Number((e.target as HTMLInputElement).value) } }) }));
  hoja.className = 'abierta';
  pon(hoja, h('div.panel', {},
    h('div.tira', {}, h('h2', {}, 'Mando'), boton('Cerrar', '.lado', cierraHoja)),
    x.aviso ? h('p.falta', {}, x.aviso) : null,
    jugando ? dictado : null,
    jugando ? h('div.acciones', {}, boton('Repetir pregunta', '.lado', haz('repetir')), boton('Siguiente', '.lado', haz('siguiente')), boton('Anular pregunta', '.lado', haz('anular', '¿Anular esta pregunta? Los puntos que haya dado se devuelven.')), boton('Terminar partida', '.lado', haz('terminar', '¿Terminar la partida y pasar al podio?'))) : null,
    selector<EstiloLectura>('Cómo lee la voz (desde la próxima lectura)', T.estilo, x.ajustes.estilo, (estilo) => ajusta({ estilo })),
    h('fieldset', {}, h('legend', {}, 'Volumen en la tele'), deslizador('Voz', 'voz'), jugando || x.fase === 'podio' ? null : deslizador('Música', 'musica'), deslizador('Efectos', 'efectos')),
    jugando || x.fase === 'podio' ? grupo(T.musica.titulo, musica.nodo(x, repinta)) : null,
    interruptor('Leer la explicación', x.ajustes.leeExplicacion, (leeExplicacion) => ajusta({ leeExplicacion })),
    interruptor('Pasar de pregunta automáticamente', x.ajustes.automatico, (automatico) => ajusta({ automatico })),
    x.jugadores.length > 1 ? h('fieldset', {}, h('legend', {}, 'Jugadores'), ...x.jugadores.filter((p) => p.id !== j.id).map((p) => h('div.persona', {}, figura(p.figura, p.color), h('span', {}, `${p.nombre}${p.conectado ? '' : ' (sin conexión)'}`), boton('Dar mando', '.lado', orden('ceder', { quien: p.id })), boton('Sacar', '.lado', () => { if (window.confirm(`¿Sacar a ${p.nombre}?`)) conexion.manda('expulsar', { quien: p.id }); })))) : null,
    o.lleva?.boton(cierraHoja) ?? null,
    instalador && !instalador.instalada() ? boton('Instalar la app', '.lado', () => { cierraHoja(); instalador.abre(); }) : null,
    boton('Salir de la sala', '.lado', () => { if (window.confirm('¿Salir? Perderás tus puntos.')) { conexion.manda('salir'); cierraHoja(); } })));
  hoja.scrollTop = y;
};
hoja.addEventListener('click', (e) => { if (e.target === hoja) cierraHoja(); });
document.addEventListener('pointerdown', () => despierta.arranca(), { passive: true });
/* El menú de mantener pulsado estorba al jugar, pero hace falta para pegar un texto. */
document.addEventListener('contextmenu', (e) => { if (!(e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement)) e.preventDefault(); });

pon(app, centro(M.conectando));
return { repinta, vista: () => v };
};
