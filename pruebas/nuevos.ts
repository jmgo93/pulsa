/**
 * Los cuatro juegos nuevos con el servidor de verdad: una tele y cuatro móviles. Uso: npm run nuevos
 * Con SOLO=vidas, apuesta, bomba o trola se prueba uno, y se pueden lanzar a la vez.
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { NINGUNO } from '../src/dominio/veladas.ts';
import { abreNavegador, casa, contesta, entra, errores, espera, foto, recorre } from './navegador.ts';

const CUANTAS = { trola: 3, bomba: 10, apuesta: 3, vidas: 5 };
type Nuevo = keyof typeof CUANTAS;
const SOLO = Object.keys(CUANTAS).indexOf(process.env.SOLO ?? '');
const hay = (m: Nuevo): boolean => SOLO < 0 || m === process.env.SOLO;
const propia = { ...NINGUNO, ...Object.fromEntries(Object.entries(CUANTAS).filter(([m]) => hay(m as Nuevo))) };
const c = await casa(8411 + (SOLO + 1) * 10, { velada: 'propia', propia, estilo: 'ametralladora', leeExplicacion: false, segundos: 20, temas: ['Geografía', 'Naturaleza', 'Historia', 'Comida', 'Espacio', 'Cuerpo humano'], fotos: 'no' });
await c.arranca();
const { nav, pagina } = await abreNavegador();
const tele = await pagina('tele', false); await tele.goto(`${c.local}/pantalla`); await tele.keyboard.press('Enter'); await tele.waitForSelector('.codigo b');
const ms = (await Promise.all(['Ana', 'Luis', 'Marta', 'Noa'].map((n) => pagina(n, true)))) as [Page, Page, Page, Page];
const [ana, luis, marta, noa] = ms; const nombres = ['Ana', 'Luis', 'Marta', 'Noa'];
for (const [i, m] of ms.entries()) await entra(m, `${c.red}/j/${c.sala().codigo}`, nombres[i] ?? '', i);
await foto(ana, 'n0-mando'); await ana.click('text=Empezar');
const sigue = (): Promise<void> => ana.click('text=Siguiente', { timeout: 800 }).catch(() => undefined);
const una = new Set<string>(); const fotos = async (k: string, ...ps: readonly (readonly [Page, string])[]): Promise<void> => { if (una.has(k)) return; una.add(k); await Promise.all(ps.map(([p, n]) => foto(p, `n-${n}`))); };
let bombas = 0; let mentiras = 0;
const vota = async (m: Page, texto: string): Promise<void> => { await m.click(`.voto:not([disabled]):has(span:text-is("${texto}"))`, { timeout: 8000 }); };

const cuenta = await recorre({
  sala: c.sala, limiteMs: 260_000, alPresentar: sigue, alClasificar: sigue,
  alPreparar: async ({ modo, n }) => {
    if (modo !== 'apuesta') return;
    await ana.waitForSelector('.fichones'); await espera(500); if (n === 0) await fotos('apuesta', [tele, 'apuesta-tele'], [ana, 'apuesta-movil']);
    await ana.click('.fichon:text-is("1.000")'); await luis.click('.fichon:text-is("300")'); await marta.click('.fichon:text-is("600"):not([disabled]), .fichon:text-is("100")'); if (n > 0) await noa.click('.fichon:text-is("100")');
    if (n === 0) { await espera(300); await fotos('apuesta2', [tele, 'apuesta-tele2'], [ana, 'apuesta-movil2']); }
  },
  alContestar: async ({ modo, n, buena, mala, sala }) => {
    if (modo === 'vidas') { await contesta(ana, buena); if (n === 0) { await espera(300); await fotos('vidas', [tele, 'vidas-tele'], [luis, 'vidas-movil']); } await Promise.all([contesta(luis, mala), contesta(marta, n % 2 ? mala : buena), contesta(noa, buena)]); return; }
    if (modo === 'apuesta') { await contesta(ana, buena); await contesta(luis, mala); await contesta(marta, buena); await contesta(noa, mala); return; }
    if (modo === 'bomba') {
      /* La tele tiene que decir lo mismo que el servidor, y el móvil de esa persona, dejarle contestar. */
      const lleva = sala.jugadores.find((j) => j.id === (sala.estadoModo as { lleva: string }).lleva)?.nombre ?? '?'; const i = nombres.indexOf(lleva); const m = ms[i]; assert.ok(m, lleva);
      await tele.waitForFunction((x) => document.querySelector('#turno b')?.textContent?.includes(x), lleva, { timeout: 5000 }); await espera(300);
      if (n < 2) await fotos(`bomba${n}`, [tele, `bomba-tele${n}`], [m, `bomba-suya${n}`], [ms[(i + 1) % 4] as Page, `bomba-otro${n}`]);
      /* A partir de la quinta, quien la tenga se bloquea y le estalla. */
      if (n < 5) await contesta(m, n === 2 ? mala : buena);
      return;
    }
    if (modo !== 'trola') return;
    const p = sala.rondas[sala.ronda]?.preguntas[n]; const verdad = p?.opciones[p.correcta] ?? '';
    await ana.waitForSelector('.cuela input'); if (n === 0) await fotos('trola', [tele, 'trola-tele'], [ana, 'trola-movil']);
    if (n === 0) { await ana.fill('.cuela input', verdad); await ana.click('text=Colarla'); await ana.waitForSelector('text=¡Esa es la buena!'); await fotos('buena', [ana, 'trola-buena']); }
    /* Otra persona acaba mientras Ana escribe: ni se le borra el texto ni pierde el foco. */
    await ana.click('.cuela input'); await ana.keyboard.type('Un pat'); await luis.fill('.cuela input', 'Chocolate'); await luis.click('text=Colarla'); await luis.waitForSelector('text=Trola colada');
    await ana.keyboard.type('o mareado'); assert.equal(await ana.inputValue('.cuela input'), 'Un pato mareado'); await ana.keyboard.press('Enter'); await ana.waitForSelector('text=Trola colada');
    await marta.fill('.cuela input', 'Felipe el Hermoso'); await marta.click('text=Colarla'); await marta.waitForSelector('text=Trola colada');
    if (n === 1) { await noa.fill('.cuela input', 'Sin mandar'); await noa.waitForSelector('.votar', { timeout: 70_000 }); assert.ok((await tele.textContent('.trolas'))?.includes('Sin mandar'), 'lo que estaba a medias se cuela solo'); }
    else { await noa.fill('.cuela input', 'chocolate'); await noa.click('text=Colarla'); }
    await tele.waitForSelector('.trolas li'); await espera(500); if (n === 0) await fotos('votan', [tele, 'trola-votan'], [ana, 'trola-votan-movil']);
    const buenaDe = async (m: Page): Promise<void> => vota(m, verdad.charAt(0).toUpperCase() + verdad.slice(1));
    assert.ok(await ana.isDisabled('.voto.propia'), 'la propia no se vota'); await buenaDe(ana); await vota(luis, 'Un pato mareado'); await vota(marta, 'Chocolate'); await vota(noa, 'Un pato mareado'); mentiras += 1;
  },
  alRevelar: async ({ modo, n }) => {
    if (modo === 'bomba') { const boom = await tele.$('.turno.boom'); if (boom) { bombas += 1; await espera(900); await fotos('boom', [tele, 'bomba-bum'], ...ms.map((m, i) => [m, `bomba-bum${i}`] as const)); } return; }
    await espera(900); if (n === 0 || (modo === 'vidas' && n === 2)) await fotos(`${modo}${n}r`, [tele, `${modo}-revela${n}`], [ana, `${modo}-ana${n}`], [luis, `${modo}-luis${n}`]);
    await sigue();
  },
});
await tele.waitForSelector('.podio'); await espera(2600); await foto(tele, 'n-podio');
for (const m of ['vidas', 'apuesta', 'trola'] as const) if (hay(m)) assert.equal(cuenta.get(m), CUANTAS[m]);
if (hay('bomba')) assert.equal(bombas, 1, 'la bomba ha estallado');
if (hay('trola')) { assert.equal(mentiras, 3); assert.ok((await tele.textContent('.premios'))?.includes('Quien mejor miente')); }
assert.deepEqual(errores, []); await nav.close(); c.mata(); console.log('JUEGOS NUEVOS: BIEN'); process.exit(0);
