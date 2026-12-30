import type { Ajustes, EstiloLectura, VeladaId } from '../dominio/tipos.ts';
import type { Vista, VistaJugador } from '../dominio/vistas.ts';
import { conecta } from './conexion.ts';
import type { Mensaje, Tubo } from './conexion.ts';
import { vigia } from './despierto.ts';
import { COLORES, FIGURAS, LETRAS, figura, forma, h, pon } from './dom.ts';
import { T } from './textos.ts';

export const arrancaMovil = (o: { readonly tubo: () => Tubo; readonly codigo: string; readonly inicio: string | null }): void => {
const M = T.movil;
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
let clave = '';
let hojaAbierta = false;
/** Lo tocado en esta pregunta, para responder al dedo sin esperar a la red. */
let tocado: { pregunta: number; opcion: number } | null = null;
let pulsoEn = 0;

const al = Math.floor(Math.random() * 64);
const eleccion = { nombre: memoria.lee('pulsa.nombre') ?? '', color: al % 8, figura: Math.floor(al / 8), codigo: o.codigo };

const conexion = conecta({
  tubo: o.tubo,
  saluda: () => ({ papel: 'movil', testigo }),
  recibe: (m: Mensaje) => {
    if (m.tipo === 'vista') { v = m.vista; pinta(); }
    else if (m.tipo === 'bienvenida') { testigo = m.testigo; memoria.pon(CLAVE, testigo); }
    else if (m.tipo === 'entra') { v = null; clave = ''; testigo = null; memoria.pon(CLAVE, null); pintaEntrada(); }
    else if (m.tipo === 'error') { const e = document.getElementById('error'); if (e) e.textContent = m.texto; }
    else if (m.tipo === 'fuera') { testigo = null; memoria.pon(CLAVE, null); v = null; clave = ''; cierraHoja(); mensaje(M.expulsado); }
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
  const codigo = h('input.codigo', { type: 'text', maxlength: 4, placeholder: M.codigo, 'aria-label': M.codigo, autocomplete: 'off', autocapitalize: 'characters', value: eleccion.codigo }) as HTMLInputElement;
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
    memoria.pon('pulsa.nombre', nombre.value);
    eleccion.nombre = nombre.value;
    conexion.manda('entrar', { nombre: nombre.value, codigo: codigo.value, color: eleccion.color, figura: eleccion.figura });
  } }, h('div.cabeza', {}, muestra, h('h1', {}, M.titulo)), nombre, eleccion.codigo ? null : codigo, h('p.rotulo', {}, M.elige), cuerpos, colores, h('p.error', { id: 'error', role: 'alert' }), h('button.principal', { type: 'submit' }, M.entrar)));
};

const yo = (x: Vista): VistaJugador | undefined => x.jugadores.filter((j) => j.id === x.yo)[0];
const otro = (x: Vista, id: string | null): string => x.jugadores.filter((j) => j.id === id)[0]?.nombre ?? '';
const boton = (texto: string, clase: string, f: () => void): HTMLElement => h(`button${clase}`, { type: 'button', click: f }, texto);
const orden = (tipo: string, datos?: unknown) => (): void => conexion.manda(tipo, datos);
const ajusta = (a: Partial<{ [K in keyof Ajustes]: Partial<Ajustes[K]> }>): void => conexion.manda('ajustes', a);

const selector = <K extends string>(titulo: string, pares: Readonly<Record<K, string>>, actual: K, f: (k: K) => void): HTMLElement =>
  h('fieldset', {}, h('legend', {}, titulo), h('div.fichitas', {}, ...(Object.keys(pares) as K[]).map((k) => h(`button.fichita${k === actual ? '.si' : ''}`, { type: 'button', 'aria-pressed': String(k === actual), click: () => f(k) }, pares[k]))));
const interruptor = (texto: string, si: boolean, f: (x: boolean) => void): HTMLElement => h('label.interruptor', {}, h('span', {}, texto), h('input', { type: 'checkbox', checked: si, change: (e) => f((e.target as HTMLInputElement).checked) }));

const manda = (x: Vista): boolean => { const j = yo(x); return Boolean(j && (j.anfitrion || j.presenta)); };
const pinta = (): void => {
  const x = v;
  if (!x) return;
  const j = yo(x);
  if (!j) return;
  if (tocado && (tocado.pregunta !== x.numero || (x.fase !== 'leer' && x.fase !== 'abrir' && x.fase !== 'cerrar'))) tocado = null;
  const k = JSON.stringify([x.fase, x.numero, x.pausa?.motivo, x.juego, x.ajustes, x.solucion, x.jugadores, x.haySonido, x.hayPantalla, x.aviso, tocado, x.hasta, Date.now() < pulsoEn]);
  if (k === clave) return;
  clave = k;
  document.documentElement.style.setProperty('--mio', COLORES[j.color] ?? COLORES[0]);
  pon(app, h('header', {}, figura(j.figura, j.color), h('b', {}, j.nombre), x.fase === 'sala' || j.presenta ? null : h('span.puntos', {}, T.puntos(j.puntos))), x.pausa && x.fase !== 'sala' ? pPausa(x) : j.presenta ? pPresentador(x) : pJuego(x, j), manda(x) ? barra(x, j) : null);
  if (hojaAbierta) pintaHoja(x);
};

const centro = (titulo: string, sub = '', clase = ''): HTMLElement => h(`section.centro${clase}`, {}, h('h1', {}, titulo), sub ? h('p', {}, sub) : null);
const pPausa = (x: Vista): HTMLElement => centro(M.pausa, x.pausa ? M.pausaMotivo[x.pausa.motivo] : '');

const pSala = (x: Vista, j: VistaJugador): HTMLElement => {
  if (!j.anfitrion) return h('section.centro', {}, h('div.muestra', {}, figura(j.figura, j.color)), h('h1', {}, M.dentro), h('p', {}, M.mira));
  const falta = !x.hayPantalla ? M.faltaTele : !x.haySonido ? M.faltaSonido : '';
  return h('section.mando', {},
    h('h1', {}, M.mandas),
    selector<VeladaId>('Partida', T.velada, x.ajustes.velada, (velada) => ajusta({ velada })),
    selector<EstiloLectura>('Cómo lee la voz', T.estilo, x.ajustes.estilo, (estilo) => ajusta({ estilo })),
    selector<string>('Tiempo para contestar', { 10: '10 s', 15: '15 s', 20: '20 s', 30: '30 s' }, String(x.ajustes.segundos), (s) => ajusta({ segundos: Number(s) })),
    interruptor('Preguntas para peques', x.ajustes.peques, (peques) => ajusta({ peques })),
    interruptor('Restar al fallar en el pulsador', x.ajustes.restar, (restar) => ajusta({ restar })),
    interruptor('Solo presento: veo las soluciones y no juego', j.presenta, (si) => conexion.manda('presentar', { si })),
    falta ? h('p.falta', {}, falta) : null,
  );
};

const responde = (i: number): void => {
  if (!v || tocado) return;
  tocado = { pregunta: v.numero, opcion: i };
  conexion.manda('accion', { opcion: i }, performance.now());
  vibra(25);
  pinta();
};
const mandoOpciones = (textos: readonly string[] | null, elegida: number | null, fuera: readonly number[], activas: boolean): HTMLElement =>
  h(`div.mandoOpciones${activas ? '' : '.quietas'}${elegida === null ? '' : '.elegida'}`, {}, ...LETRAS.map((l, i) =>
    h(`button.op.o${i}${elegida === i ? '.mia' : ''}`, { type: 'button', disabled: !activas || elegida !== null || fuera.indexOf(i) >= 0, 'aria-label': `${l}. ${textos?.[i] ?? ''}`, pointerdown: () => responde(i), click: () => responde(i) }, forma(i), h('b', {}, l), h('span', {}, textos?.[i] ?? ''))));

const pulsa = (): void => {
  if (Date.now() < pulsoEn) return;
  pulsoEn = Date.now() + 250;
  conexion.manda('accion', { pulso: true }, performance.now());
  vibra(40);
  const b = document.getElementById('pulsador');
  if (b) b.className += ' hundido';
  setTimeout(pinta, 260);
};
const botonPulsador = (texto: string, clase: string): HTMLElement => h(`button.pulsador${clase}`, { id: 'pulsador', type: 'button', pointerdown: pulsa, keydown: (e) => { if ((e as KeyboardEvent).key === 'Enter') pulsa(); } }, h('span', {}, texto));

const pResultado = (x: Vista, j: VistaJugador): HTMLElement => {
  const g = x.juego;
  const participo = g?.tipo === 'todos' ? g.mia !== null : g?.tipo === 'pulsador' && (g.ganador === j.id || g.fuera.indexOf(j.id) >= 0);
  const bien = j.gana > 0;
  const orden = x.jugadores.filter((o) => !o.presenta).sort((a, b) => b.puntos - a.puntos);
  const delante = orden.filter((o) => o.puesto < j.puesto).slice(-1)[0];
  const empatado = orden.filter((o) => o.id !== j.id && o.puesto === j.puesto)[0];
  return h(`section.centro.resultado${bien ? '.bien' : participo ? '.mal' : ''}`, {},
    h('h1', {}, bien ? M.acierto : participo ? M.fallo : g?.tipo === 'pulsador' ? M.libre : M.nada),
    j.gana !== 0 ? h('strong', {}, `${j.gana > 0 ? '+' : '−'}${T.puntos(Math.abs(j.gana))}`) : null,
    x.solucion && !bien ? h('p.era', {}, forma(x.solucion.correcta), h('span', {}, x.pregunta?.opciones?.[x.solucion.correcta] ?? '')) : null,
    bien && j.racha > 1 ? h('p', {}, `${j.racha} seguidas`) : null,
    h('p.lugar', {}, h('b', {}, M.puesto(j.puesto, orden.length)), ' ', delante ? M.delante(delante.puntos - j.puntos, delante.nombre) : empatado ? M.empate(empatado.nombre) : M.primero));
};

const pJuego = (x: Vista, j: VistaJugador): HTMLElement => {
  const g = x.juego;
  if (x.fase === 'sala') return pSala(x, j);
  if (x.fase === 'presentacion') return centro(x.modo?.nombre ?? '', x.modo?.explicacion ?? '');
  if (x.fase === 'revelar' || x.fase === 'puntos') return pResultado(x, j);
  if (x.fase === 'podio') {
    const n = x.jugadores.filter((o) => !o.presenta).length;
    return h('section.centro.resultado', {}, h('h1', {}, j.puesto === 1 ? '¡Has ganado!' : M.fin), h('strong', {}, `${j.puesto}.º`), h('p', {}, `${T.puntos(j.puntos)} puntos entre ${n} jugadores`), ...x.premios.filter((p) => p.quien === j.id).map((p) => h('p.premio', {}, `${p.titulo}: ${p.dato}`)));
  }
  if (g?.tipo === 'pulsador') {
    if (g.turno === j.id) return h('section.contesta', {}, h('h1', {}, M.tuTurno), mandoOpciones(x.pregunta?.opciones ?? null, tocado?.opcion ?? null, g.descartadas, true));
    if (g.fuera.indexOf(j.id) >= 0) return centro(M.fuera, '', '.mal');
    const mia = g.diferencias.filter((d) => d.quien === j.id)[0];
    if (g.turno) return centro(M.otro(otro(x, g.turno), g.miPulso === 'perdido' && mia ? mia.ms : null));
    if (x.fase === 'cerrar') return centro('…');
    const veto = g.esperaHasta !== null && conexion.horaJuego(x) < g.esperaHasta;
    if (veto) setTimeout(() => { clave = ''; pinta(); }, Math.max(60, (g.esperaHasta ?? 0) - conexion.horaJuego(x) + 20));
    if (g.miPulso === 'enviado') return h('section.centro', {}, botonPulsador('…', '.hundido'), h('p', {}, M.esperando));
    return h('section.centro', {}, botonPulsador(x.fase === 'preparar' ? M.ojo : M.pulsa, x.fase === 'preparar' ? '.pronto' : veto ? '.vetado' : ''), h('p', {}, veto ? M.pronto : g.rebote ? '¡Rebote!' : ' '));
  }
  if (x.fase === 'preparar') return centro(T.pantalla.pregunta(x.numero, x.total), x.pregunta?.tema ?? '');
  const mia = g?.tipo === 'todos' ? (g.mia ?? tocado?.opcion ?? null) : null;
  return h('section.contesta', {}, h('p.guia', {}, x.fase === 'leer' ? M.escucha : mia !== null ? M.enviado : x.fase === 'cerrar' ? M.tarde : x.pregunta?.texto ?? ''), mandoOpciones(x.pregunta?.opciones ?? null, mia, [], x.fase === 'abrir'));
};

const pPresentador = (x: Vista): HTMLElement => {
  if (x.fase === 'sala') { const j = yo(x); return j ? pSala(x, { ...j, anfitrion: true }) : centro(''); }
  const g = x.juego;
  const p = x.pregunta;
  const juegan = x.jugadores.filter((j) => !j.presenta).sort((a, b) => b.puntos - a.puntos);
  return h('section.guion', {},
    h('p.guia', {}, `${T.pantalla.pregunta(x.numero, x.total)} · ${x.modo?.nombre ?? ''}`),
    p ? h('h1', {}, p.texto || p.tema) : null,
    p && x.solucion ? h('p.solucion', {}, forma(x.solucion.correcta), `${LETRAS[x.solucion.correcta] ?? ''}. ${p.opciones?.[x.solucion.correcta] ?? ''}`) : null,
    x.solucion?.explicacion ? h('p.nota', {}, x.solucion.explicacion) : null,
    g?.tipo === 'todos' && x.fase === 'abrir' ? h('p', {}, `Han contestado ${g.respondieron.length} de ${juegan.length}`) : null,
    g?.tipo === 'pulsador' && g.turno ? h('p', {}, T.pantalla.contesta(otro(x, g.turno))) : null,
    h('ul.marcador', {}, ...juegan.map((j) => h('li', {}, figura(j.figura, j.color), h('span', {}, j.nombre), boton('−100', '.suma', orden('sumar', { quien: j.id, puntos: -100 })), h('b', {}, T.puntos(j.puntos)), boton('+100', '.suma', orden('sumar', { quien: j.id, puntos: 100 }))))));
};

const barra = (x: Vista, j: VistaJugador): HTMLElement => {
  const mas = boton('Más', '.lado', () => { hojaAbierta = true; pintaHoja(x); });
  if (x.fase === 'sala') return h('footer', {}, mas, boton(M.empezar, '.principal', () => { despierta.arranca(); conexion.manda('empezar'); }));
  if (x.fase === 'podio') return h('footer', {}, boton(M.aSala, '.lado', orden('sala')), boton(M.otra, '.principal', orden('empezar')));
  if (x.pausa) return h('footer', {}, mas, x.pausa.motivo === 'manual' ? boton('Seguir', '.principal', orden('seguir')) : null);
  const fino = !j.presenta && (x.fase === 'leer' || x.fase === 'abrir' || x.fase === 'cerrar' || x.fase === 'preparar');
  return h(`footer${fino ? '.fino' : ''}`, {}, mas, boton('Pausa', '.lado', orden('pausa')), fino ? null : boton('Siguiente', '.principal', orden('siguiente')));
};

const cierraHoja = (): void => { hojaAbierta = false; hoja.className = ''; pon(hoja); };
const pintaHoja = (x: Vista): void => {
  const j = yo(x);
  if (!j || !manda(x)) return cierraHoja();
  const jugando = x.fase !== 'sala' && x.fase !== 'podio';
  const y = hoja.scrollTop;
  const haz = (tipo: string, pregunta?: string) => (): void => { if (!pregunta || window.confirm(pregunta)) { conexion.manda(tipo); cierraHoja(); } };
  const deslizador = (texto: string, k: 'voz' | 'musica' | 'efectos'): HTMLElement => h('label.volumen', {}, h('span', {}, texto), h('input', { type: 'range', min: 0, max: 1, step: 0.1, value: x.ajustes.volumen[k], change: (e) => ajusta({ volumen: { [k]: Number((e.target as HTMLInputElement).value) } }) }));
  hoja.className = 'abierta';
  pon(hoja, h('div.panel', {},
    h('div.tira', {}, h('h2', {}, 'Mando'), boton('Cerrar', '.lado', cierraHoja)),
    x.aviso ? h('p.falta', {}, x.aviso) : null,
    jugando ? h('div.acciones', {}, boton('Repetir pregunta', '.lado', haz('repetir')), boton('Siguiente', '.lado', haz('siguiente')), boton('Anular pregunta', '.lado', haz('anular', '¿Anular esta pregunta? Los puntos que haya dado se devuelven.')), boton('Terminar partida', '.lado', haz('terminar', '¿Terminar la partida y pasar al podio?'))) : null,
    selector<EstiloLectura>('Cómo lee la voz (desde la próxima lectura)', T.estilo, x.ajustes.estilo, (estilo) => ajusta({ estilo })),
    h('fieldset', {}, h('legend', {}, 'Volumen en la tele'), deslizador('Voz', 'voz'), deslizador('Música', 'musica'), deslizador('Efectos', 'efectos')),
    interruptor('Leer la explicación', x.ajustes.leeExplicacion, (leeExplicacion) => ajusta({ leeExplicacion })),
    interruptor('Pasar de pregunta automáticamente', x.ajustes.automatico, (automatico) => ajusta({ automatico })),
    h('fieldset', {}, h('legend', {}, 'Jugadores'), ...x.jugadores.filter((o) => o.id !== j.id).map((o) => h('div.persona', {}, figura(o.figura, o.color), h('span', {}, `${o.nombre}${o.conectado ? '' : ' (sin conexión)'}`), boton('Dar mando', '.lado', orden('ceder', { quien: o.id })), boton('Sacar', '.lado', () => { if (window.confirm(`¿Sacar a ${o.nombre}?`)) conexion.manda('expulsar', { quien: o.id }); })))),
    boton('Salir de la sala', '.lado', () => { if (window.confirm('¿Salir? Perderás tus puntos.')) { conexion.manda('salir'); cierraHoja(); } })));
  hoja.scrollTop = y;
};
hoja.addEventListener('click', (e) => { if (e.target === hoja) cierraHoja(); });
document.addEventListener('pointerdown', () => despierta.arranca(), { passive: true });
document.addEventListener('contextmenu', (e) => e.preventDefault());

pon(app, centro(M.conectando));
};
