/** Un móvil lleva la partida: la mesa corre en esta página, que además es el mando de su dueño. La tele solo la enseña. */
import { h, pon } from '../web/dom.ts';
import { creaHoja } from '../web/hoja.ts';
import { casoDe, dibuja } from '../web/instala.ts';
import { enEsteAparato } from '../web/musica.ts';
import { botonCopiar } from '../web/piezas.ts';
import { arrancaMovil } from '../web/principal.ts';
import type { Tubo } from '../web/conexion.ts';
import { T } from '../web/textos.ts';
import { qr } from '../pantalla/qr.ts';
import type { Vista } from '../dominio/vistas.ts';
import { montaCasa } from './anfitrion.ts';
import { registraApp } from './app.ts';
import { base, enlaceDe, rotuloDe } from './direccion.ts';
import type { Nido } from './nido.ts';
import { CODIGO, reciente, recuerda } from './reciente.ts';
import { EN_SALA, anfitriona, invitado, llama, tuboInterno } from './remoto.ts';

const L = T.lleva;
const app = document.getElementById('app') as HTMLElement;
const boton = (texto: string, clase: string, f: () => void): HTMLElement => h(`button${clase}`, { type: 'button', click: f }, texto);
const aSala = (codigo: string): void => location.replace(`movil.html#${codigo}`);

const lleva = async (tele: string | null): Promise<void> => {
  pon(app, h('section.centro', {}, h('h1', {}, L.preparando)));
  const casa = await montaCasa();
  const { mesa } = casa;
  await anfitriona(mesa);
  /* Sin el código de la tele en la dirección: al recargar se sigue con esta partida, no se empieza otra. */
  history.replaceState(null, '', location.pathname);
  const enlace = enlaceDe(base(), mesa.codigo());
  const nuevoTubo = tuboInterno(mesa);

  /* ---------- La imagen de la tele, en esta misma pantalla ---------- */
  let marco: HTMLElement | null = null;
  let hilo: Tubo | null = null;
  const nido: Nido = {
    tubo: () => (hilo = nuevoTubo()),
    voz: casa.voz,
    imagen: (id) => mesa.imagen(id) ?? '',
    /* Es como tocar el botón del mando: así valen las mismas reglas, dudas y confirmaciones. */
    toca: (i) => { const b = app.querySelector(`.op.o${i}`); if (b && !(b as HTMLButtonElement).disabled) b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); },
  };
  (window as Window & { pulsaNido?: Nido }).pulsaNido = nido;
  const raiz = document.documentElement;
  const pone = (): void => {
    if (marco) return;
    marco = h('iframe', { src: 'tele.html', title: 'Imagen de la tele', allow: 'autoplay; screen-wake-lock' });
    document.body.insertBefore(marco, app);
    raiz.classList.add('espejo');
    const gira = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> } | undefined;
    if (raiz.requestFullscreen) raiz.requestFullscreen().then(() => gira?.lock?.('landscape')).catch(() => undefined);
    movil.repinta();
  };
  const quita = (): void => {
    marco?.remove();
    marco = null;
    hilo?.close();
    raiz.classList.remove('espejo');
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    movil.repinta();
  };

  /* ---------- Paneles ---------- */
  const hoja = creaHoja(L.donde);
  const pasos = (ts: readonly string[], ...ultimo: readonly HTMLElement[]): HTMLElement => h('ol.pasos-guia', {}, ...ts.map((t, i) => h('li', {}, h('div', {}, h('span', {}, t), ...(i === ts.length - 1 ? ultimo : [])))));
  const abreDuplicar = (): void => {
    const c = casoDe({ ua: navigator.userAgent, dedos: navigator.maxTouchPoints || 0, suelta: false });
    const g = L.duplica[c.startsWith('safari') || c.includes('iphone') ? 'iphone' : /Android/.test(navigator.userAgent) ? 'android' : 'otro'];
    hoja.cuerpo(L.duplicaTitulo, pasos(g.pasos), g.nota ? h('p.nota', {}, g.nota) : null, h('p.nota', {}, L.secreto), boton(L.poner, '.principal', () => { hoja.cierra(); pone(); }));
    hoja.abre();
  };
  const abreTele = (dicho = ''): void => {
    const campo = h('input.codigo', { id: 'codigo-tele', type: 'text', maxlength: 6, placeholder: L.teleCodigo, 'aria-label': L.teleCodigo, autocomplete: 'off', autocapitalize: 'characters' }) as HTMLInputElement;
    const di = h('p.nota', { role: 'status' }, dicho);
    const f = h('form', { submit: (e) => {
      e.preventDefault();
      const c = campo.value.replace(/\s/g, '').toUpperCase();
      if (!CODIGO.test(c)) { di.textContent = L.malCodigo; return; }
      di.textContent = L.buscando;
      void llama(c, mesa.codigo()).then((r) => {
        if (r === mesa.codigo()) { hoja.cuerpo(L.hecha, h('p', {}, L.hechaSub), boton('Cerrar', '.principal', hoja.cierra)); return; }
        di.textContent = r ? L.ocupada(r) : L.noContesta;
      });
    } }, campo, h('button.principal', { type: 'submit' }, L.conectar));
    hoja.cuerpo(L.teleTitulo, pasos(L.telePasos(`${rotuloDe(base())}/tele`), f), di, h('p.nota', {}, L.noPuede), boton(L.duplicar, '.lado', abreDuplicar));
    hoja.abre();
  };
  const abreInvitar = (): void => {
    const comparte = typeof navigator.share === 'function' ? boton(L.compartir, '.principal', () => { navigator.share({ title: 'Pulsa', text: `Entra a jugar a Pulsa. Código: ${mesa.codigo()}`, url: enlace }).catch(() => undefined); }) : null;
    hoja.cuerpo(L.invitar, h('p', {}, L.invitarSub), qr(enlace), h('b.codigo-guia', {}, mesa.codigo()), comparte, botonCopiar(L.copiar, '.lado', () => enlace));
    hoja.abre();
  };

  const icono = (i: 'casa' | 'compartir'): HTMLElement => dibuja(i);
  const tarjeta = (x: Vista): HTMLElement => h('div.invita.donde-tele', {},
    ...(marco ? [h('b', {}, L.conectadaAqui), h('div.fila', {}, boton(L.quitar, '.lado', quita))]
      : x.hayPantalla ? [h('b', {}, L.conectada), h('div.fila', {}, boton(L.otra, '.lado', () => abreTele()))]
        : [h('b', {}, L.donde), h('div.modos', {}, boton(L.enTele, '.lado.si', () => abreTele()), boton(L.duplicar, '.lado.si', abreDuplicar), boton(L.aca, '.lado', pone))]),
    h('button.lado.invitar', { type: 'button', click: abreInvitar }, icono('compartir'), h('span', {}, `${L.invitar} · ${mesa.codigo()}`)));

  const movil = arrancaMovil({
    tubo: nuevoTubo, codigo: mesa.codigo(), inicio: './', instalador: null,
    propias: { lee: () => [], crear: 'editor.html#ia' },
    canciones: enEsteAparato,
    alEntrar: (dentro) => recuerda(dentro ? mesa.codigo() : null, true),
    lleva: { tarjeta, boton: (cierra) => boton(marco ? L.quitar : L.poner, '.lado', () => { cierra(); if (marco) quita(); else pone(); }) },
  });

  /* Al bloquear el móvil o cambiar de aplicación, la página se congela. La partida se para antes, para que nadie pierda su turno. */
  document.addEventListener('visibilitychange', () => { if (document.hidden) mesa.duerme(); else mesa.despierta(); });
  window.addEventListener('pagehide', () => mesa.guardaYa());
  window.addEventListener('beforeunload', (e) => { const f = movil.vista()?.fase; if (f && f !== 'sala' && f !== 'podio') e.preventDefault(); });

  if (tele) void llama(tele, mesa.codigo()).then((r) => { if (r === null) abreTele(L.noContesta); else if (r !== mesa.codigo()) aSala(r); });
};

/** Se ha escaneado el código de una tele que espera. Puede que quien lo escanea solo quiera jugar. */
const pregunta = (tele: string): void => {
  let decidido = false;
  let hilo: Tubo | null = null;
  /* Tras decidirse, una respuesta atrasada de la tele diría «ya estoy en una sala»: la de este mismo móvil, que se iría de su partida. */
  const desvia = (n: number, dato: string): boolean => { if (decidido) return true; if (n !== EN_SALA || !CODIGO.test(dato)) return false; aSala(dato); return true; };
  const oye = invitado(tele, desvia);
  const vigila = (): void => { if (decidido) return; hilo = oye.tubo(); hilo.onclose = () => { setTimeout(vigila, 1500); }; };
  vigila();
  const nota = h('p.nota', { role: 'status' });
  pon(app, h('section.centro.larga', {}, h('h1', {}, L.pregunta), h('p', {}, L.preguntaSub), h('p', {}, L.condiciones),
    boton(L.si, '.principal', () => { decidido = true; hilo?.close(); arranca(tele); }), h('button.lado.aparte', { type: 'button', click: () => { nota.textContent = L.espera; } }, L.no), nota));
};

const arranca = (tele: string | null): void => { lleva(tele).catch((e: unknown) => { console.error(e); pon(app, h('section.centro', {}, h('h1', {}, T.movil.sinRed), h('p', {}, T.movil.sinRedAyuda), boton('Reintentar', '.principal', () => location.reload()))); }); };
const pista = decodeURIComponent(location.hash.slice(1)).toUpperCase();
const tele = CODIGO.test(pista) ? pista : null;
if (tele && !reciente()?.lleva) pregunta(tele); else arranca(tele);
registraApp();
