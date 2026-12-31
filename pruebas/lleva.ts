/** La partida la lleva un móvil y la tele solo la enseña, con intermediarios que pierden y retrasan. Uso: npm run lleva */
import assert from 'node:assert/strict';
import type { Frame, Page } from 'playwright-core';
import { AJUSTES, salaNueva } from '../src/dominio/motor.ts';
import { NINGUNO } from '../src/dominio/veladas.ts';
import type { Sala } from '../src/dominio/tipos.ts';
import { abreNavegador, contesta, entra, errores, espera, estado, foto, recorre, teclea } from './navegador.ts';
import { intermediario, sirve, trafico } from './web.ts';

/* Con SOLO=tele, duplicando o nuevos se prueba una parte, y se pueden lanzar a la vez. Con SITIO=https://…/ se juega en la web publicada. */
const D = { duplicando: 20, nuevos: 40 }[process.env.SOLO ?? ''] ?? 0;
const U = process.env.SITIO ?? sirve(8321 + D, [`ws://localhost:${8331 + D}/mqtt`, `ws://localhost:${8332 + D}/mqtt`]);
if (!process.env.SITIO) { await intermediario(8331 + D, 0.1); await intermediario(8332 + D, 0.1); }
const { nav, pagina } = await abreNavegador();
/** La imagen de la tele va dentro de la página del móvil, y tarda lo que tarde en abrirse. */
const marcoTele = async (m: Page): Promise<Frame> => { for (let i = 0; i < 100; i++) { const f = m.frame({ url: /tele\.html/ }); if (f) return f; await espera(100); } return assert.fail('no se abre la imagen de la tele'); };
const salaDe = (m: Page) => (): Promise<Sala> => m.evaluate(() => (JSON.parse(localStorage.getItem('pulsa.partida') ?? '{}') as { sala: Sala }).sala);
const deAyer = (m: Page, propia: Sala['ajustes']['propia']): Promise<void> => m.evaluate((x) => { localStorage.setItem('pulsa.partida', x); }, JSON.stringify({ version: 1, hora: 0, sala: { ...salaNueva('AYERNO'), ajustes: { ...AJUSTES, velada: 'propia', propia, estilo: 'ametralladora', leeExplicacion: false, segundos: 45 } } }));
/** Lo que Chrome hace al bloquear el móvil, visto desde la página. */
const oculta = (m: Page, si: boolean): Promise<void> => m.evaluate((x) => { Object.defineProperty(document, 'hidden', { value: x, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, si);

/** Con la imagen duplicada, lo que se ha marcado no se puede distinguir de lo demás. */
const noSeNota = async (m: Page, cual = 'mia'): Promise<void> => {
  await m.waitForSelector(`button.${cual}`); await espera(250);
  const [mia, ...otras] = await m.$$eval('button.op, button.voto', (xs, k) => xs.sort((a, b) => Number(b.classList.contains(k)) - Number(a.classList.contains(k))).map((x) => { const e = getComputedStyle(x); return [e.opacity, e.boxShadow, e.outlineStyle, e.transform, e.borderColor].join(); }), cual);
  assert.ok(otras.length >= 3); assert.deepEqual([...new Set(otras)], [mia], 'desde el sofá no se nota lo que se ha marcado');
};

/** Una tele aparte: se empareja con su código, y dos móviles la escanean a la vez. */
const conTele = async (): Promise<void> => {
  const tele = await pagina('tele', false); await tele.goto(`${U}tele`); await tele.waitForSelector('.codigo b'); await espera(600); await foto(tele, 'l0-espera');
  const letras = (await tele.textContent('.codigo b')) ?? ''; assert.match(letras, /^[A-Z]{6}$/);
  const [ana, luis, marta] = (await Promise.all(['Ana', 'Luis', 'Marta'].map((n) => pagina(n, true)))) as [Page, Page, Page];
  await ana.goto(U); await deAyer(ana, { ...NINGUNO, todos: 3, cifras: 1, pulsador: 1, lluvia: 1, escalera: 1 });
  /* El código de la tele sirve en la portada, sin saber qué clase de código es. */
  await ana.fill('#codigo', letras); await Promise.all([ana.click('button[type=submit]'), luis.goto(`${U}movil.html#${letras}`)]);
  await Promise.all([ana, luis].map((m) => m.waitForSelector('text=¿Llevas tú la partida?', { timeout: 20_000 }))); await foto(ana, 'l1-pregunta');
  await luis.click('text=La lleva otra persona');
  /* La tele le contesta tarde a la pregunta que Ana hizo antes de decidirse. No puede sacarla de su propia partida. */
  if (!process.env.SITIO) { trafico.tapon = true; await espera(2600); }
  await ana.click('text=Llevarla en este móvil'); await tele.waitForFunction(() => location.hash.length === 7, null, { timeout: 20_000 }); trafico.tapon = false;
  await ana.waitForSelector('.entrada', { timeout: 20_000 }); await ana.fill('input', 'Ana'); await ana.click('button[type=submit]'); await ana.waitForSelector('header');
  await tele.waitForFunction((x) => { const c = document.querySelector('.codigo b')?.textContent; return Boolean(c && c !== x); }, letras, { timeout: 20_000 });
  const sala = salaDe(ana); const { codigo } = await sala(); assert.equal(await tele.textContent('.codigo b'), codigo); assert.notEqual(codigo, letras);
  await luis.waitForURL(`**/movil.html#${codigo}`, { timeout: 20_000 }); await luis.waitForSelector('.entrada', { timeout: 20_000 }); await luis.fill('input', 'Luis'); await luis.click('button[type=submit]'); await luis.waitForSelector('header', { timeout: 15_000 });
  await entra(marta, `${U}movil.html#${codigo}`, 'Marta', 2);
  /* Quien escanea el código viejo de la tele acaba en la misma sala. */
  const tarde = await pagina('tarde', true); await tarde.goto(`${U}movil.html#${letras}`); await tarde.waitForURL(`**/movil.html#${codigo}`, { timeout: 20_000 }); await tarde.close();
  await ana.waitForSelector('text=La tele ya está conectada'); await foto(ana, 'l2-sala'); await foto(tele, 'l2-tele');
  await ana.click('text=Invitar a jugar'); await ana.waitForSelector('.panel-guia .qr'); await foto(ana, 'l3-invitar'); await ana.click('.panel-guia >> text=Cerrar');
  await tele.waitForSelector('text=Pulsa OK en el mando para tener sonido'); await tele.keyboard.press('Enter');
  await ana.waitForFunction(() => !document.querySelector('.falta'), null, { timeout: 10_000 }); await ana.click('text=Empezar');

  const cortes: string[] = [];
  const sigue = (): Promise<void> => ana.click('text=Siguiente', { timeout: 800 }).catch(() => undefined);
  const cuenta = await recorre({
    sala, limiteMs: 200_000, alPresentar: sigue, alClasificar: sigue, alRevelar: async ({ modo }) => { if (modo !== 'lluvia') await sigue(); },
    alContestar: async ({ modo, n, buena, mala, sala: s }) => {
      if (modo === 'todos') {
        if (n === 0) {
          await tele.waitForSelector('.opciones'); const texto = await tele.textContent('.enunciado'); await foto(tele, 'l4-tele');
          await contesta(luis, mala); await oculta(ana, true); cortes.push('dormido');
          await tele.waitForSelector('text=Esperando al móvil que lleva la partida', { timeout: 6000 }); await luis.waitForSelector('text=está en otra cosa', { timeout: 6000 }); await foto(tele, 'l5-dormido');
          await espera(1500); await oculta(ana, false); await tele.waitForFunction(() => document.getElementById('capa')?.className === '', null, { timeout: 6000 });
          assert.equal(await tele.textContent('.enunciado'), texto, 'sigue en la misma pregunta');
        }
        if (n === 1) { await ana.reload(); await ana.waitForSelector('.contesta', { timeout: 20_000 }); cortes.push('móvil que la lleva'); }
        if (n === 2) { const texto = await tele.textContent('.enunciado'); await tele.reload(); await tele.waitForSelector('.enunciado', { timeout: 20_000 }); assert.equal(await tele.textContent('.enunciado'), texto); await tele.keyboard.press('Enter'); cortes.push('tele'); }
        await contesta(ana, buena); if (n > 0) await contesta(luis, mala); await contesta(marta, buena);
      }
      if (modo === 'cifras') { const v = s.rondas[s.ronda]?.preguntas[n]?.numero?.valor ?? 0; await teclea(ana, v); await teclea(luis, 1); await teclea(marta, v + 1); }
      if (modo === 'pulsador') { await marta.waitForSelector('.pulsador:not(.pronto)'); await marta.dispatchEvent('#pulsador', 'pointerdown'); await marta.waitForSelector('.contesta'); await contesta(marta, buena); }
      if (modo === 'lluvia') await Promise.all([contesta(ana, buena), contesta(marta, buena)].map((p) => p.catch(() => undefined)));
      if (modo === 'escalera') for (const [m, i] of [[ana, buena], [luis, mala], [marta, buena]] as const) { await contesta(m, i); await m.click('text=Sí, definitiva', { timeout: 700 }).catch(() => undefined); }
    },
  });
  await tele.waitForSelector('.podio', { timeout: 10_000 }); await espera(2500); await foto(tele, 'l6-podio');
  assert.equal(cuenta.get('todos'), 3); assert.equal(cuenta.get('escalera'), 1); assert.deepEqual(cortes, ['dormido', 'móvil que la lleva', 'tele']);
  const g = await estado(tele); assert.ok(g.suena && g.video, JSON.stringify(g));
};

/** Sin navegador en la tele: el móvil enseña la imagen para duplicarla, y su dueño juega desde ahí. */
const duplicando = async (): Promise<void> => {
  const eva = await pagina('Eva', true); await eva.goto(U); await deAyer(eva, { ...NINGUNO, todos: 1, cifras: 1, pulsador: 1, lluvia: 0, escalera: 1 }); await foto(eva, 'd0-portada');
  await eva.click('text=Llevarla en este móvil'); await eva.waitForSelector('.entrada', { timeout: 20_000 }); await eva.fill('input', 'Eva'); await eva.click('button[type=submit]'); await eva.waitForSelector('text=¿Cómo ponemos la tele?'); await foto(eva, 'd1-sala');
  await eva.click('text=Abrirla en el navegador'); await foto(eva, 'd2-navegador'); await eva.fill('#codigo-tele', 'ZZZ'); await eva.click('text=Conectar la tele'); await eva.waitForSelector('text=Son seis letras'); await eva.click('.panel-guia >> text=Duplicar este móvil'); await foto(eva, 'd3-duplicar');
  await eva.click('text=Poner la imagen de la tele'); await eva.waitForSelector('iframe'); await espera(1500); await foto(eva, 'd4-vertical');
  await eva.setViewportSize({ width: 844, height: 390 }); await espera(500); await foto(eva, 'd5-horizontal');
  const tele = await marcoTele(eva); await tele.waitForSelector('.sala'); const sala = salaDe(eva);
  const teo = await pagina('Teo', true); await entra(teo, `${U}movil.html#${(await sala()).codigo}`, 'Teo', 3);
  await eva.click('text=Empezar'); const sigue = (): Promise<void> => eva.click('text=Siguiente', { timeout: 800 }).catch(() => undefined);
  await recorre({
    sala, limiteMs: 120_000, alPresentar: sigue, alClasificar: sigue, alRevelar: sigue,
    alContestar: async ({ modo, n, buena, sala: s }) => {
      if (modo === 'cifras') { const v = s.rondas[s.ronda]?.preguntas[n]?.numero?.valor ?? 0; await eva.waitForSelector('.teclado'); await eva.click('.tecla:text-is("7")'); await foto(eva, 'd7-cifra'); await eva.click('[aria-label=Borrar]'); await teclea(eva, v); await teclea(teo, 3); return; }
      if (modo === 'pulsador') { await eva.waitForSelector('.pulsador:not(.pronto)'); await foto(eva, 'd8-pulsador'); await eva.dispatchEvent('#pulsador', 'pointerdown'); await eva.waitForSelector('.contesta'); }
      await tele.waitForSelector('.opciones'); if (modo === 'todos') await foto(eva, 'd6-pregunta');
      await tele.click(`.opcion.o${buena}`);
      if (modo === 'escalera') { await eva.waitForSelector('text=Sí, definitiva'); await foto(eva, 'd9-escalera'); await eva.click('text=Sí, definitiva'); }
      if (modo !== 'pulsador') await contesta(teo, (buena + 1) % 4).then(() => teo.click('text=Sí, definitiva', { timeout: 700 }).catch(() => undefined));
    },
  });
  await espera(1500); await foto(eva, 'd10-podio'); const eva1 = (await sala()).jugadores.find((j) => j.nombre === 'Eva'); assert.ok(eva1);
  const puntos = await tele.$$eval('.cajon.c1 > b', (xs) => xs.map((x) => x.textContent)); assert.deepEqual(puntos, ['Eva'], 'ha ganado quien ha acertado desde la imagen');
  await eva.click('text=Volver a la sala'); await eva.click('text=Quitar la imagen de aquí'); await eva.waitForSelector('text=¿Cómo ponemos la tele?', { timeout: 5000 });
  /* La misma partida en otra pestaña: se la queda la nueva, y la vieja se aparta. */
  const otra = await eva.context().newPage(); await otra.goto(`${U}lleva.html`); await otra.waitForSelector('text=Llevas el mando', { timeout: 20_000 }); await eva.waitForSelector('text=Seguir llevando la partida', { timeout: 10_000 });
};

/** Los juegos nuevos, con la imagen duplicada: lo que marca quien lleva la partida se ve desde el sofá, así que no puede delatar nada. */
const nuevos = async (): Promise<void> => {
  const eva = await pagina('Eva', true); await eva.goto(U); await deAyer(eva, { ...NINGUNO, trola: 1, bomba: 5, apuesta: 1, vidas: 1 });
  await eva.click('text=Llevarla en este móvil'); await eva.waitForSelector('.entrada', { timeout: 20_000 }); await eva.fill('input', 'Eva'); await eva.click('button[type=submit]'); await eva.waitForSelector('text=¿Cómo ponemos la tele?');
  await eva.click('text=Duplicar este móvil'); await eva.click('text=Poner la imagen de la tele'); await eva.waitForSelector('iframe'); await eva.setViewportSize({ width: 844, height: 390 }); await espera(1000);
  const tele = await marcoTele(eva); await tele.waitForSelector('.sala'); const sala = salaDe(eva);
  const teo = await pagina('Teo', true); await entra(teo, `${U}movil.html#${(await sala()).codigo}`, 'Teo', 3);
  await eva.click('text=Empezar'); const sigue = (): Promise<void> => eva.click('text=Siguiente', { timeout: 800 }).catch(() => undefined);
  const disco = (s: string): Promise<string> => eva.$eval(s, (x) => getComputedStyle(x).getPropertyValue('-webkit-text-security'));
  let suyas = 0;
  const cuenta = await recorre({
    sala, limiteMs: 150_000, alPresentar: sigue, alClasificar: sigue, alRevelar: async ({ modo }) => { if (modo !== 'bomba') await sigue(); },
    alPreparar: async ({ modo }) => { if (modo !== 'apuesta') return; await eva.waitForSelector('.fichones'); await foto(eva, 'e2-apuesta'); await eva.click('.fichon:text-is("600")'); await teo.click('.fichon:text-is("300")'); await espera(400); await foto(eva, 'e3-apostado'); assert.equal(await disco('.secreta b'), 'disc', 'lo apostado no se lee en la tele'); },
    alContestar: async ({ modo, n, buena, mala, sala: s }) => {
      if (modo === 'bomba') {
        const eva1 = s.jugadores.find((j) => j.nombre === 'Eva'); const suya = (s.estadoModo as { lleva: string }).lleva === eva1?.id;
        if (suya && !suyas) { await eva.waitForSelector('.op'); await espera(300); await foto(eva, 'e4-bomba'); suyas += 1; }
        if (n < 4) await contesta(suya ? eva : teo, buena);
        return;
      }
      if (modo === 'trola') {
        await eva.waitForSelector('.cuela input'); await eva.fill('.cuela input', 'Un pato'); assert.equal(await disco('.cuela input'), 'disc', 'lo que se escribe no se lee en la tele'); await foto(eva, 'e0-escribe'); await eva.keyboard.press('Enter');
        await teo.fill('.cuela input', 'Chocolate'); await teo.click('text=Colarla'); await tele.waitForSelector('.trolas li'); await espera(500); await foto(eva, 'e1-vota'); await noSeNota(eva, 'propia');
        const voto = (m: Page, t: string): Promise<void> => m.click(`.voto:not([disabled]):has(span:text-is("${t}"))`, { timeout: 8000 });
        const i = await tele.$$eval('.trolas li', (xs) => xs.findIndex((x) => x.textContent?.includes('Chocolate'))); await eva.click(`.voto >> nth=${i}`); await noSeNota(eva); await voto(teo, 'Un pato'); return;
      }
      await contesta(eva, buena); await noSeNota(eva); if (modo === 'vidas') await foto(eva, 'e5-vidas'); await contesta(teo, mala);
    },
  });
  await tele.waitForSelector('.podio', { timeout: 10_000 }); await espera(1500); await foto(eva, 'e6-podio');
  assert.deepEqual(['trola', 'apuesta', 'vidas'].map((m) => cuenta.get(m as 'trola')), [1, 1, 1]); assert.ok(suyas, 'Eva ha tenido la bomba');
};

const cuales = { tele: conTele, duplicando, nuevos };
await Promise.all((process.env.SOLO ? [cuales[process.env.SOLO as keyof typeof cuales]] : Object.values(cuales)).map((f) => f()));
assert.deepEqual(errores, []); await nav.close(); console.log('LA LLEVA UN MÓVIL: BIEN'); process.exit(0);
