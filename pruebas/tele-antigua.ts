/**
 * La pantalla en navegadores de tele de 2016 a 2018, de dos maneras: con el ordenador de casa (los juegos de siempre y los nuevos) y con un móvil llevando la partida.
 * Uso: CHROMIUM_VIEJO=ruta/a/chrome.exe npm run antigua   (con CON_VENTANA=1 si es anterior a la versión 59)
 * Con SITIO=https://…/ y SOLO=movil se juega en la web publicada.
 * Versiones: chromium-browser-snapshots, carpeta Win. Revisiones: 290036 (Chromium 38), 352221 (47), 403380 (53) y 540270 (66).
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { WebSocket } from 'ws';
import { AJUSTES, salaNueva } from '../src/dominio/motor.ts';
import { NINGUNO } from '../src/dominio/veladas.ts';
import type { Ajustes, Sala } from '../src/dominio/tipos.ts';
import type { Vista } from '../src/dominio/vistas.ts';
import { abreNavegador, casa, contesta, entra, errores, espera, recorre, teclea } from './navegador.ts';
import { abreViejo, hasta } from './viejo.ts';
import type { Viejo } from './viejo.ts';
import { intermediario, sirve } from './web.ts';

const AJUSTADA: Partial<Ajustes> = { velada: 'propia', propia: { ...NINGUNO, todos: 1, cifras: 1, pulsador: 1, lluvia: 2, escalera: 2 }, estilo: 'ametralladora', leeExplicacion: false, segundos: 45, temas: ['Banderas', 'Espacio', 'Geografía', 'Cine', 'Arte'] };
const D = Number(process.env.PUERTOS ?? 0);
const acaba = async (t: Viejo): Promise<void> => {
  await espera(3000); const e = String(await t.evalua('JSON.stringify(pulsaEstado())')); console.log(e);
  const ancho = (letra: string): Promise<unknown> => t.evalua(`(function(){var c=document.createElement('canvas').getContext('2d');c.font='40px ${letra}';return c.measureText('Pulsa').width})()`);
  for (const x of ['Bowlby', 'Figtree']) assert.notEqual(await ancho(`${x},monospace`), await ancho('monospace'), `la letra ${x} no ha cargado`);
  assert.deepEqual(t.fallos, []); assert.match(e, /"suena":true/); assert.ok(Number(/"frases":(\d+)/.exec(e)?.[1]) > 0 && Number(/"estiradas":(\d+)/.exec(e)?.[1]) > 0, 'habla, y a su ritmo'); assert.match(e, /"video":true/);
};

type Movil = { v: Vista | null; manda: (tipo: string, datos?: unknown) => void };
const VIEJOS = { ...NINGUNO, todos: 1, cifras: 1, pulsador: 1, lluvia: 2, escalera: 2 };
const NUEVOS = { ...NINGUNO, trola: 1, bomba: 8, apuesta: 1, vidas: 2 };
const enCasa = async (propia: Ajustes['propia'], E: number, f: string): Promise<void> => {
  const c = await casa(8153 + D + E, { ...AJUSTADA, propia }); await c.arranca();
  const t = await abreViejo(9366 + D + E, 'casa'); await t.abre(`${c.local}/pantalla`); await t.hay('.apagado'); await espera(400); await t.foto(`${f}0-apagada`);
  await t.intro(); await t.hay('.codigo b');
  const movil = async (nombre: string, figura: number): Promise<Movil> => {
    const ws = new WebSocket(`ws://127.0.0.1:${8153 + D + E}/ws`); await new Promise((r) => ws.once('open', r)); let k = 0;
    const m: Movil = { v: null, manda: (tipo, datos) => ws.send(JSON.stringify({ id: `${nombre}${k++}`, tipo, datos, horaCliente: Date.now() })) };
    ws.on('message', (b) => { const x = JSON.parse(String(b)) as { vista?: Vista }; if (x.vista) m.v = x.vista; });
    m.manda('hola', { papel: 'movil' }); m.manda('entrar', { nombre, codigo: c.sala().codigo, color: figura, figura }); await hasta(() => m.v !== null, `entra ${nombre}`); return m;
  };
  await hasta(() => c.sala().codigo !== 'AYER', 'sala nueva');
  const [ana, luis] = [await movil('Ana', 1), await movil('Luis', 4)];
  await espera(700); await t.foto(`${f}1-sala`); ana.manda('empezar');
  const cuenta = await recorre({
    sala: c.sala, limiteMs: 100_000,
    alPresentar: async (x) => { await espera(700); if (x.modo === 'todos') await t.foto(`${f}2-presenta`); ana.manda('siguiente'); },
    alPreparar: async ({ modo }) => { if (modo === 'apuesta') { await espera(500); await t.foto(`${f}3-apuestan`); const numero = ana.v?.numero ?? 0; ana.manda('accion', { apuesta: 1000, numero }); luis.manda('accion', { apuesta: 300, numero }); } },
    alContestar: async ({ modo, n: i, buena, mala, sala }) => {
      const numero = ana.v?.numero ?? 0; await espera(250);
      if (i === 0) await t.foto(`${f}3-${modo}`);
      const manda = (m: Movil, x: object): void => m.manda('accion', { ...x, numero });
      if (modo === 'bomba') { const g = ana.v?.juego; const lleva = g?.tipo === 'bomba' && g.lleva === ana.v?.yo ? ana : luis; if (i < 3) manda(lleva, { opcion: i === 1 ? mala : buena }); return; }
      if (modo === 'trola') {
        manda(ana, { trola: 'un pato mareado' }); manda(luis, { trola: 'chocolate' }); await hasta(() => ana.v?.juego?.tipo === 'trola' && ana.v.juego.fase === 'vota', 'se vota'); await t.hay('.trolas li'); await espera(400); await t.foto(`${f}4-votan`);
        const g = ana.v?.juego; const donde = (x: string): number => (g?.tipo === 'trola' ? (g.textos ?? []).indexOf(x) : -1); const p = sala.rondas[sala.ronda]?.preguntas[i]; const verdad = p?.opciones[buena] ?? '';
        manda(ana, { voto: donde(verdad.charAt(0).toUpperCase() + verdad.slice(1)) }); manda(luis, { voto: donde('Un pato mareado') }); return;
      }
      if (modo === 'cifras') { manda(ana, { valor: sala.rondas[sala.ronda]?.preguntas[i]?.numero?.valor }); manda(luis, { valor: 7 }); }
      else if (modo === 'pulsador') { manda(luis, { pulso: true }); await hasta(() => luis.v?.juego?.tipo === 'pulsador' && luis.v.juego.miPulso === 'ganado', 'turno'); await espera(250); await t.foto(`${f}4-turno`); manda(luis, { opcion: buena }); }
      else { manda(ana, { opcion: buena }); manda(luis, { opcion: mala }); }
    },
    alRevelar: async ({ modo, n: i }) => { if (modo === 'lluvia') return; if (modo === 'bomba') { await espera(700); await t.foto(`${f}5-bomba-revela${i}`); return; } await espera(900); if (i === 0) await t.foto(`${f}5-${modo}-revela`); ana.manda('siguiente'); },
    alClasificar: async ({ modo }) => { await espera(900); if (modo === 'todos') await t.foto(`${f}6-clasifica`); ana.manda('siguiente'); },
  });
  await espera(500); await t.foto(`${f}7-podio`); await acaba(t); assert.equal(cuenta.size, Object.values(propia).filter((n) => n > 0).length); c.mata();
};

/** Desde la portada, con el navegador antiguo y todo el camino por internet: cifrado, emparejado, voces y fotos. */
const conMovil = async (): Promise<void> => {
  const U = process.env.SITIO ?? sirve(8161 + D, [`ws://localhost:${8171 + D}/mqtt`]); if (!process.env.SITIO) { await intermediario(8171 + D, 0.05); }
  const t = await abreViejo(9376 + D, 'con móvil'); await t.abre(U); await espera(600); await t.foto('b0-portada');
  await t.abre(`${U}tele`); await t.hay('.codigo b'); await espera(500); await t.foto('b1-espera');
  const letras = String(await t.evalua("document.querySelector('.codigo b').textContent"));
  const { nav, pagina } = await abreNavegador(); const [ana, luis] = [await pagina('Ana', true), await pagina('Luis', true)] as [Page, Page];
  await ana.goto(U); await ana.evaluate((x) => { localStorage.setItem('pulsa.partida', x); }, JSON.stringify({ version: 1, hora: 0, sala: { ...salaNueva('AYERNO'), ajustes: { ...AJUSTES, ...AJUSTADA, propia: { ...NINGUNO, todos: 3, cifras: 1, pulsador: 1, lluvia: 1, escalera: 1 }, temas: ['Banderas', 'Arte', 'Cine', 'Naturaleza'] } } }));
  await ana.goto(`${U}movil.html#${letras}`); await ana.click('text=Llevarla en este móvil', { timeout: 25_000 }); await ana.waitForSelector('.entrada', { timeout: 20_000 }); await ana.fill('input', 'Ana'); await ana.click('button[type=submit]'); await ana.waitForSelector('text=La tele ya está conectada', { timeout: 25_000 });
  const sala = (): Promise<Sala> => ana.evaluate(() => (JSON.parse(localStorage.getItem('pulsa.partida') ?? '{}') as { sala: Sala }).sala);
  await entra(luis, `${U}movil.html#${(await sala()).codigo}`, 'Luis', 1); await t.intro(); await espera(900); await t.foto('b2-sala'); await ana.click('text=Empezar');
  const sigue = (): Promise<void> => ana.click('text=Siguiente', { timeout: 800 }).catch(() => undefined); let fotos = 0; let lejanas = 0;
  const cuenta = await recorre({
    sala, limiteMs: 120_000, alPresentar: sigue, alClasificar: sigue, alRevelar: async ({ modo }) => { if (modo !== 'lluvia') { await espera(500); await sigue(); } },
    alContestar: async ({ modo, n, buena, mala, sala: s }) => {
      const p = s.rondas[s.ronda]?.preguntas[n];
      if (p?.imagen) { fotos += 1; if (p.lejos) lejanas += 1; await hasta(async () => (await t.evalua("(function(){var c=document.getElementById('foto');return !!c&&c.width>0&&c.getAttribute('data-paso')!==null})()")) === true, 'la foto llega a la tele', 5000); await espera(250); await t.foto('b3-foto'); }
      if (modo === 'cifras') { await teclea(ana, p?.numero?.valor ?? 0); await teclea(luis, 1); return; }
      if (modo === 'pulsador') { await luis.waitForSelector('.pulsador:not(.pronto)'); await luis.dispatchEvent('#pulsador', 'pointerdown'); await luis.waitForSelector('.contesta'); await contesta(luis, buena); return; }
      for (const [m, i] of [[ana, buena], [luis, mala]] as const) { await contesta(m, i).catch((e: unknown) => { if (modo !== 'lluvia') throw e; }); if (modo === 'escalera') await m.click('text=Sí, definitiva', { timeout: 700 }).catch(() => undefined); }
    },
  });
  await t.hay('.podio'); await espera(2500); await t.foto('b4-podio'); await acaba(t); assert.equal(cuenta.size, 5); assert.ok(fotos > 0, 'ha salido alguna foto'); console.log(`fotos: ${fotos}, de internet: ${lejanas}; no han llegado: ${(await sala()).fotosMal}`); await nav.close();
};

/* Con SOLO se prueba una parte, y con PUERTOS=100, 200… se pueden lanzar varias a la vez. */
const partes = { casa: () => enCasa(VIEJOS, 0, 'a'), nuevos: () => enCasa(NUEVOS, 50, 'c'), movil: conMovil };
for (const f of process.env.SOLO ? [partes[process.env.SOLO as keyof typeof partes]] : Object.values(partes)) await f();
assert.deepEqual(errores, []); console.log('TELE ANTIGUA: BIEN'); process.exit(0);
