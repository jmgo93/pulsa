/**
 * La tele solo enseña: la partida la lleva un móvil. Tres formas de llegar aquí:
 *  - sin nada detrás, muestra un código y espera a que un móvil la llame a su sala;
 *  - con `#SALA`, entra directamente en esa sala (así vuelve sola si se recarga);
 *  - dentro de la página del móvil que lleva la partida, para duplicar su pantalla.
 */
import '../web/compatible.ts';
import { codigoNuevo } from '../mesa/azar.ts';
import { arrancaPantalla } from '../pantalla/principal.ts';
import type { Pantalla } from '../pantalla/principal.ts';
import { qr } from '../pantalla/qr.ts';
import type { Mensaje, Sitio, Tubo } from '../web/conexion.ts';
import { h } from '../web/dom.ts';
import { T } from '../web/textos.ts';
import { cancionesDeAqui } from '../web/canciones.ts';
import { creaTomos } from '../web/trae.ts';
import { base, enlaceDe, rotuloDe } from './direccion.ts';
import type { Nido } from './nido.ts';
import { CODIGO } from './reciente.ts';
import { avisoDeRed, enEspera, invitado } from './remoto.ts';

const X = T.tele;
const comun = { enlace: enlaceDe, rotulo: rotuloDe, quienPuede: T.pantalla.cualquiera, editor: null, canciones: cancionesDeAqui, cancionesEnMovil: true };

const dentroDelMovil = (nido: Nido): void => {
  arrancaPantalla({ ...comun, tubo: nido.tubo, voz: nido.voz, imagen: nido.imagen, aviso: () => null, ajena: { espera: () => h('section.apagado', {}, h('p', {}, T.movil.conectando)), recibe: () => undefined, perdida: T.pantalla.reconecta, perdidaSub: T.pantalla.reconectaSub } });
  document.addEventListener('pointerdown', (e) => { const i = (e.target as Element).closest?.('.opcion')?.getAttribute('data-i'); if (i) nido.toca(Number(i)); });
};

const PACIENCIA_MS = 20_000;
const REPITE_MS = 1500;
const LIMITE_MS = 10_000;
const suelta = (): void => {
  const mia = codigoNuevo(6);
  const directa = location.hash.slice(1).toUpperCase();
  let sala = CODIGO.test(directa) ? directa : '';
  let hayVista = false;
  let tarda = false;
  let dormido: Tubo | null = null;
  let entrada: { readonly tubo: () => Tubo; readonly vivos: () => number } | null = null;
  const red = avisoDeRed();
  const tomos = creaTomos();

  const busca = (): void => { red.vigila({ vivos: () => entrada?.vivos() ?? 0 }); setTimeout(() => { if (!hayVista) { tarda = true; p.redibuja(); } }, PACIENCIA_MS); };
  /** Mientras no hay sala, una conexión que no va a ninguna parte. Al cerrarla, se vuelve a pedir otra. */
  const tubo = (): Tubo => {
    if (sala) return (entrada ??= invitado(sala)).tubo();
    return (dormido = { readyState: 0, send: () => undefined, close: () => undefined, onopen: null, onmessage: null, onclose: null });
  };

  /* Lo que la tele no sabe por sí misma: dónde está cada voz y las fotos de las preguntas. */
  type Falta<R> = { readonly en: number; readonly si: (r: R) => void; readonly no: (e: Error) => void };
  const sitios: Record<string, Sitio> = {};
  const voces: Record<string, Falta<Sitio>[]> = {};
  const fotos: Record<string, Falta<string> & { readonly trozos: string[] }> = {};
  let pronto = 0;
  const pide = (): void => { pronto = 0; const ids = Object.keys(voces); if (ids.length) p.manda('voces', { ids }); };
  const sitio = (id: string): Promise<Sitio> => new Promise((si, no) => {
    const ya = sitios[id];
    if (ya) return si(ya);
    (voces[id] ??= []).push({ en: Date.now(), si, no });
    if (!pronto) pronto = window.setTimeout(pide, 20);
  });
  setInterval(() => {
    const viejo = Date.now() - LIMITE_MS;
    Object.keys(voces).forEach((id) => { const fs = voces[id] ?? []; if ((fs[0]?.en ?? 0) < viejo) { delete voces[id]; fs.forEach((f) => f.no(new Error('sin voz'))); } });
    pide();
    Object.keys(fotos).forEach((id) => { const f = fotos[id]; if (!f) return; if (f.en < viejo) { delete fotos[id]; f.no(new Error('sin foto')); } else p.manda('imagen', { id }); });
  }, REPITE_MS);
  const recibe = (m: Mensaje): void => {
    if (m.tipo === 'vista') hayVista = true;
    if (m.tipo === 'voces') Object.keys(m.donde).forEach((id) => {
      const s = m.donde[id];
      const fs = voces[id] ?? [];
      delete voces[id];
      if (s) sitios[id] = s;
      fs.forEach((f) => (s ? f.si(s) : f.no(new Error('sin voz'))));
    });
    if (m.tipo === 'imagen') {
      const f = fotos[m.id];
      if (!f) return;
      f.trozos[m.parte] = m.datos;
      let hay = 0;
      for (let i = 0; i < m.partes; i++) if (f.trozos[i] !== undefined) hay += 1;
      if (hay === m.partes) { delete fotos[m.id]; f.si(f.trozos.join('')); }
    }
  };

  const espera = (): HTMLElement => {
    if (sala) return h('section.apagado', {}, h('h1', {}, tarda ? X.noEsta(sala) : X.entrando), h('p', {}, tarda ? X.noEstaSub : sala), tarda ? h('button.boton.menor', { type: 'button', click: () => { location.href = location.pathname; } }, X.otra) : null);
    return h('section.sala', {},
      h('div.invita', {}, h('h2', {}, X.escanea), qr(enlaceDe(base(), mia)), h('p.chico', {}, T.pantalla.oEscribe), h('p.url', {}, rotuloDe(base())), h('p.codigo', {}, h('span', {}, T.pantalla.codigo), h('b', {}, mia))),
      h('div.gente', {}, h('h1.marca', {}, T.marca), h('p.vacio', {}, X.explica), h('ol.pasitos', {}, ...X.pasos.map((t, i) => h('li', {}, h('b', {}, String(i + 1)), h('span', {}, t)))), h('p.guardia', { id: 'guardia' })));
  };

  const p: Pantalla = arrancaPantalla({
    ...comun, tubo, aviso: red.aviso,
    voz: (id) => sitio(id).then(tomos.pieza),
    imagen: (id) => new Promise((si, no) => { fotos[id] = { en: Date.now(), si, no, trozos: [] }; p.manda('imagen', { id }); }),
    ajena: { espera, recibe, perdida: X.perdida, perdidaSub: X.perdidaSub },
  });
  tomos.adelanta();
  if (sala) return busca();
  const rele = enEspera(mia, (s) => {
    sala = s;
    /* Con la sala en la dirección, si la tele se recarga vuelve a entrar sin emparejarse otra vez. */
    try { history.replaceState(null, '', `#${s}`); } catch { /* solo se pierde esa comodidad */ }
    dormido?.onclose?.({ code: 0 });
    p.redibuja();
    busca();
    setTimeout(() => { void rele.then((r) => r.cierra()); }, 5 * 60_000);
  });
  void rele.then((r) => { if (!sala) red.vigila(r); });
};

const nido = ((): Nido | null => { try { return window.parent !== window ? ((window.parent as Window & { pulsaNido?: Nido }).pulsaNido ?? null) : null; } catch { return null; } })();
if (nido) dentroDelMovil(nido); else suelta();
