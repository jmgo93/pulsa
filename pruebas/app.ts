/** La app instalable, el asistente para crear preguntas con una IA y la carga desde el móvil a la tele. Uso: npm run app */
import assert from 'node:assert/strict';
import type { BrowserContextOptions, Page } from 'playwright-core';
import { AJUSTES, salaNueva } from '../src/dominio/motor.ts';
import type { Sala } from '../src/dominio/tipos.ts';
import { GUIAS } from '../src/web/instala.ts';
import { abreNavegador, entra, errores, espera, foto } from './navegador.ts';
import { intermediario, sirve } from './web.ts';

const U = sirve(8221, ['ws://localhost:8231/mqtt']); await intermediario(8231, 0.1);
const { nav, pagina } = await abreNavegador();
const abre = async (o: BrowserContextOptions): Promise<Page> => { const p = await (await nav.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, ...o })).newPage(); p.on('pageerror', (e) => errores.push(e.message)); return p; };
const SAFARI = (v: string): string => `Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${v} Mobile/15E148 Safari/604.1`;
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';

const app = async (): Promise<void> => {
  const m = await abre({ userAgent: ANDROID });
  await m.goto(U); await m.waitForSelector('.invita'); await foto(m, 'p0-portada');
  const cdp = await m.context().newCDPSession(m);
  const man = await cdp.send('Page.getAppManifest'); assert.deepEqual(man.errors, []); assert.match(man.url, /manifest\.webmanifest$/);
  const fallos = ((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors).map((e) => e.errorId).filter((e) => e !== 'in-incognito'); assert.deepEqual(fallos, [], 'se puede instalar');
  /* El aviso de Chrome no llega en un navegador de pruebas: se le manda uno igual. */
  await m.click('text=Instalar la app'); await m.waitForSelector('.pasos-guia'); assert.equal(await m.locator('.pasos-guia li').count(), GUIAS.android.pasos.length); await foto(m, 'p1-android'); await m.click('.hoja-guia >> text=Cerrar');
  await m.evaluate(() => { const e = new Event('beforeinstallprompt') as Event & Record<string, unknown>; e.prompt = () => { (window as unknown as { pedido: boolean }).pedido = true; setTimeout(() => window.dispatchEvent(new Event('appinstalled')), 50); return Promise.resolve(); }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); });
  await m.click('text=Instalar la app'); await foto(m, 'p2-permiso'); await m.click('.hoja-guia .principal'); await m.waitForSelector('text=Ya está instalada'); assert.equal(await m.evaluate(() => (window as unknown as { pedido: boolean }).pedido), true); await m.click('.hoja-guia >> text=Cerrar'); assert.equal(await m.locator('.invita').count(), 0);
  /* Sin conexión: la portada, el editor y el asistente siguen; la sala dice que no hay red. */
  await m.evaluate(() => navigator.serviceWorker.ready); await espera(600); await m.context().setOffline(true);
  await m.goto(`${U}editor.html#ia`); await m.waitForSelector('#ia-tema'); await m.goto(U); await m.waitForSelector('#codigo'); await m.goto(`${U}movil.html#ABCDEF`); await m.waitForSelector('text=Conectando');
  await m.context().setOffline(false); await m.goto(U); await m.waitForSelector('#codigo'); await m.context().close();
  const luego = await abre({ userAgent: ANDROID }); await luego.goto(U); await luego.click('text=Ahora no'); assert.equal(await luego.locator('.invita').count(), 0); await luego.reload(); await luego.waitForSelector('#instalar:not([hidden])'); assert.equal(await luego.locator('.invita').count(), 0, 'no insiste'); await luego.context().close();
  const viejo = await abre({ userAgent: SAFARI('18.5') }); await viejo.goto(U); await viejo.click('text=Instalar la app'); assert.equal(await viejo.locator('.pasos-guia li').count(), GUIAS.safari.pasos.length); await foto(viejo, 'p3-safari'); await viejo.context().close();
  const pc = await pagina('pc', false, 1280, 800); await pc.goto(U); await pc.waitForSelector('#instalar:not([hidden])'); assert.equal(await pc.evaluate(() => document.activeElement?.id), 'tele', 'en la tele, el mando empieza en su botón'); await foto(pc, 'p4-portada-tele'); await pc.context().close();
};

/** Lo que devolvería una IA descuidada: saludo, una coma de más, una sin las cuatro respuestas y una repetida. */
const P = (n: number, mas = ''): string => `{"texto":"¿Pregunta ${n} de la abuela?","opciones":["Buena ${n}","Mala a","Mala b","Mala c"],"tema":"${n % 2 ? 'Viajes' : 'Infancia'}","dificultad":${1 + (n % 5)},"edadMinima":6,"explicacion":"Porque ${n}."${mas}}`;
const RESPUESTA = `¡Claro! Aquí tienes:\n\`\`\`json\n[\n${Array.from({ length: 12 }, (_, i) => P(i)).join(',\n')},\n${P(3)},\n{"texto":"¿Coja?","opciones":["a","b"]},\n{"texto":"¿En qué año nació?","numero":"1948","unidad":"año","tema":"Infancia","dificultad":3,"edadMinima":6},\n]\n\`\`\`\n¿Quieres más?`;

const asistente = async (m: Page): Promise<void> => {
  await m.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(U).origin });
  await m.goto(U); await m.click('text=Crear preguntas con IA'); await m.waitForSelector('#ia-tema');
  assert.ok(await m.isDisabled('#ia-sigue'), 'sin tema no se avanza'); await foto(m, 'a0-tema');
  await m.click('.fichita:text-is("Nuestra familia")'); assert.equal(await m.inputValue('#ia-tema'), 'Nuestra familia'); await m.fill('#ia-datos', 'La abuela nació en Cádiz en 1948.'); await foto(m, 'a1-datos'); await m.click('#ia-sigue');
  await m.click('.fichita:text-is("Peques")'); await m.click('.fichita:text-is("Divertido")'); await m.fill('#ia-evitar', 'enfermedades'); await foto(m, 'a2-publico'); await m.click('#ia-sigue');
  await m.click('text=Partida de 15 min'); await m.locator('#ia-numeros').fill('1'); assert.match((await m.textContent('.barra >> nth=1')) ?? '', /1$/); assert.equal(await m.locator('.fichita.si').count(), 0, 'ya no es una partida de 15'); await foto(m, 'a3-cuantas');
  await m.reload(); await m.waitForSelector('#ia-opciones'); assert.equal(await m.inputValue('#ia-opciones'), '34', 'al volver, sigue donde estaba'); await m.click('#ia-sigue');
  const prompt = await m.inputValue('#ia-prompt'); for (const x of ['Nuestra familia', 'Cádiz en 1948', 'enfermedades', '34 de cuatro respuestas y 1 de número', '"edadMinima": 6 en todas']) assert.ok(prompt.includes(x), x);
  await foto(m, 'a4-prompt'); await m.click('text=Copiar el prompt'); await m.waitForSelector('text=Copiado'); assert.equal((await m.evaluate(() => navigator.clipboard.readText())).replace(/\r/g, ''), prompt);
  const [bajada] = await Promise.all([m.waitForEvent('download'), m.click('text=Descargar')]); assert.equal(bajada.suggestedFilename(), 'prompt-pulsa.txt');
  assert.equal(await m.getAttribute('text=Abrir ChatGPT', 'href'), 'https://chatgpt.com/'); assert.equal(await m.getAttribute('text=Abrir Gemini', 'rel'), 'noopener noreferrer');
  await m.click('#ia-sigue'); await m.fill('#pegado', 'hola'); await m.waitForSelector('text=no veo ninguna pregunta');
  await m.evaluate((t) => navigator.clipboard.writeText(t), RESPUESTA); await m.click('text="Pegar"'); await m.waitForSelector('.repaso li'); assert.equal(await m.locator('.repaso li').count(), 13); assert.match((await m.textContent('.fallos')) ?? '', /1 pregunta no se puede usar/); await foto(m, 'a5-repaso');
  await m.click('text=Copiar el arreglo para la IA'); await m.waitForSelector('text=Copiado'); assert.match(await m.evaluate(() => navigator.clipboard.readText()), /¿Coja\?/);
  await m.locator('.repaso li input').first().uncheck(); await m.click('text=Añadir 12 preguntas'); await m.waitForSelector('text=12 añadidas'); await foto(m, 'a6-hecho');
  await m.click('text=Ver mis preguntas'); await m.waitForSelector('text=Guardadas: 12'); assert.equal(await m.locator('.lista li').count(), 12); await foto(m, 'a7-lista');
  /* Un archivo pasa por el mismo repaso, y lo que ya está no se repite. */
  await m.setInputFiles('#subida', { name: 'mas.json', mimeType: 'application/json', buffer: Buffer.from(`[${P(1)},${P(20)}]`) }); await m.waitForSelector('text=He quitado 1 repetida'); await m.click('text=Añadir 1 pregunta'); await m.waitForSelector('text=1 añadida');
  await m.goto(`${U}editor.html#ia`); await m.click('[aria-label^="Paso 4"]'); assert.ok((await m.inputValue('#ia-prompt')).includes('- ¿Pregunta 20 de la abuela?'), 'pide que no repita las que ya hay');
};

const deMovilATele = async (m: Page): Promise<void> => {
  const tele = await pagina('tele', false); await tele.goto(U);
  await tele.evaluate((x) => { localStorage.setItem('pulsa.partida', x); }, JSON.stringify({ version: 1, hora: 0, sala: { ...salaNueva('AYERNO'), ajustes: { ...AJUSTES, velada: 'todos', estilo: 'ametralladora', segundos: 45 } } }));
  await tele.click('#tele'); await tele.waitForSelector('.apagado'); await tele.keyboard.press('Enter'); await tele.waitForSelector('.codigo b'); const codigo = (await tele.textContent('.codigo b')) ?? '';
  const sala = (): Promise<Sala> => tele.evaluate(() => (JSON.parse(localStorage.getItem('pulsa.partida') ?? '{}') as { sala: Sala }).sala);
  await entra(m, `${U}movil.html#${codigo}`, 'Ana', 0); await m.locator('summary:has-text("Qué preguntamos")').click(); await m.click('text=Cargar preguntas'); await m.waitForSelector('text=Usar las 13 de este móvil'); await foto(m, 'c0-cargar');
  await m.click('text=Usar las 13 de este móvil'); await m.waitForSelector('text=13 preguntas cargadas', { timeout: 15_000 }); await foto(m, 'c1-cargadas'); assert.equal((await sala()).cargadas.length, 13);
  /* Volver a mandarlas no duplica, y pegar otra la suma. */
  await m.click('text=Usar las 13 de este móvil'); await m.waitForSelector('text=Otras 13 ya estaban', { timeout: 15_000 });
  await m.fill('#pegado', `[${P(30)}]`); await m.click('text=Cargar 1 pregunta en la tele'); await m.waitForSelector('text=1 pregunta cargada', { timeout: 15_000 });
  await m.locator('text=Jugar solo con las mías').last().click(); await m.waitForSelector('text=Quitar las 14 cargadas'); await espera(400); await foto(m, 'c2-sala'); assert.equal((await sala()).ajustes.fuente, 'propias');
  /* Desde el iPhone, la app instalada entra como otro móvil: la guía deja libre el nombre. */
  const iphone = await abre({ userAgent: SAFARI('26.0') }); await entra(iphone, `${U}movil.html#${codigo}`, 'Luis', 1); await iphone.waitForSelector('.invita'); await foto(iphone, 'c3-invita'); await iphone.click('text=Instalar la app'); assert.equal(await iphone.locator('.pasos-guia li').count(), 4); assert.equal(await iphone.textContent('.codigo-guia'), codigo); await foto(iphone, 'c4-iphone');
  await iphone.click('text=Ya tengo el icono: salir de aquí'); await iphone.waitForSelector('text=Has salido de la sala'); await espera(500); assert.equal((await sala()).jugadores.length, 1);
  await m.goto(U); await m.click(`text=Volver a la sala ${codigo}`); await m.waitForSelector('text=Llevas el mando', { timeout: 15_000 });
  await m.click('text=Empezar'); await tele.waitForSelector('.opciones', { timeout: 30_000 }); await m.locator('.op:not([disabled])').first().click({ timeout: 20_000 }); await m.waitForSelector('text=Respuesta enviada', { timeout: 5000 }); assert.match((await tele.textContent('.enunciado')) ?? '', /de la abuela\?/); await foto(tele, 'c5-tele');
  const r = (await sala()).rondas[0]?.preguntas ?? []; assert.equal(r.length, 10); assert.ok(r.every((p) => p.id.startsWith('sala:')));
};

const movil = await abre({ userAgent: ANDROID, acceptDownloads: true });
await Promise.all([app(), asistente(movil).then(() => deMovilATele(movil))]);
assert.deepEqual(errores, []); await nav.close(); console.log('APP, ASISTENTE Y CARGA: BIEN'); process.exit(0);
