/** Una velada con los cinco primeros juegos en un navegador real: una tele y tres móviles, con cortes a mitad. Uso: npm run partida */
import assert from 'node:assert/strict';
import { NINGUNO } from '../src/dominio/veladas.ts';
import type { Page } from 'playwright-core';
import { total } from '../src/dominio/puntos.ts';
import { abreNavegador, casa, contesta, entra, errores, espera, estado, foto, recorre, teclea } from './navegador.ts';

const PROPIA = { ...NINGUNO, todos: 3, cifras: 1, pulsador: 2, lluvia: 3, escalera: 3 };
const c = await casa(8123, { velada: 'propia', propia: PROPIA, estilo: 'ametralladora', leeExplicacion: false, segundos: 45 });
await c.arranca();
const { nav, pagina } = await abreNavegador();
const tele = await pagina('tele', false);
await tele.goto(`${c.local}/pantalla`); await espera(500); await foto(tele, 't00-apagada');
await tele.keyboard.press('Enter'); await tele.waitForSelector('.codigo b'); await espera(900);
const e = await estado(tele); assert.ok(e.suena && e.video && e.cerrojo, 'sonido, vídeo y bloqueo activos');
await foto(tele, 't01-sala-vacia');
const codigo = (await tele.textContent('.codigo b')) ?? ''; assert.notEqual(codigo, 'AYER', 'la partida de ayer no vuelve');
const [ana, luis, marta] = (await Promise.all(['Ana', 'Luis', 'Marta'].map((n) => pagina(n, true)))) as [Page, Page, Page];
const entrada = ana.goto(`${c.red}/j/${codigo}`).then(() => ana.waitForSelector('.entrada')).then(() => foto(ana, 'm00-entrada')); await entrada;
for (const [i, m] of [ana, luis, marta].entries()) await entra(m, `${c.red}/j/${codigo}`, ['Ana', 'Luis', 'Marta'][i] ?? '', i);
await espera(500); await luis.click('.muestra'); await espera(150);
await Promise.all([foto(tele, 't02-sala'), foto(ana, 'm01-mando'), foto(luis, 'm02-dentro')]);
await ana.click('text=Empezar');

const cortes: string[] = []; const pulsa = (m: Page): Promise<void> => m.dispatchEvent('#pulsador', 'pointerdown');
/** Para no esperar a las pausas de lectura. Si la partida ya ha pasado sola, no hay botón que tocar. */
const sigue = (): Promise<void> => ana.click('text=Siguiente', { timeout: 800 }).catch(() => undefined);
const texto = (): Promise<string | null> => tele.textContent('.enunciado');
const cuenta = await recorre({
  sala: c.sala, limiteMs: 240_000,
  alPresentar: async (x) => { await espera(500); await foto(tele, `t10-${x.modo}-presenta`); await sigue(); },
  alContestar: async ({ modo, n, buena, mala }) => {
    const antes = await texto();
    if (modo === 'todos') {
      await contesta(ana, buena);
      if (n === 0) {
        await luis.waitForSelector('.op:not([disabled])'); await Promise.all([foto(tele, 't11-todos'), foto(luis, 'm11-todos'), foto(ana, 'm11-todos-enviada')]);
        await tele.reload(); await tele.waitForSelector('.enunciado'); assert.equal(await texto(), antes); await foto(tele, 't12-recargada'); await tele.keyboard.press('Enter'); cortes.push('tele');
      }
      if (n === 1) { c.mata(); await espera(600); await foto(tele, 't13-sin-programa'); await contesta(luis, mala); await c.arranca(); await tele.waitForFunction(() => document.getElementById('capa')?.className !== 'visible'); assert.equal(await texto(), antes); cortes.push('programa'); }
      else { if (n === 2) { await luis.reload(); cortes.push('móvil'); } await contesta(luis, mala); }
      await contesta(marta, buena);
    }
    if (modo === 'cifras') {
      const valor = c.sala().rondas[c.sala().ronda]?.preguntas[n]?.numero?.valor ?? 0;
      await ana.waitForSelector('.teclado'); await ana.click('.tecla:text-is("1")'); await ana.click('.tecla:text-is("000")'); await Promise.all([foto(tele, 't14-cifras'), foto(ana, 'm14-cifras')]);
      for (let i = 0; i < 4; i++) await ana.click('[aria-label=Borrar]');
      await teclea(ana, valor); await teclea(luis, valor + 7); await teclea(marta, 3);
    }
    if (modo === 'pulsador') {
      if (n === 0) { await luis.waitForSelector('.pulsador:not(.pronto)'); await Promise.all([foto(tele, 't15-pulsador'), foto(luis, 'm15-pulsador')]); }
      await Promise.all([pulsa(luis), pulsa(marta)]);
      const g = await Promise.race([luis.waitForSelector('.contesta').then(() => luis), marta.waitForSelector('.contesta').then(() => marta)]);
      if (n === 0) {
        await Promise.all([foto(tele, 't16-turno'), foto(g, 'm16-turno'), foto(ana, 'm16-otro')]);
        await contesta(g, mala); await ana.waitForSelector('text=¡Rebote!'); await foto(tele, 't17-rebote'); await pulsa(ana); await ana.waitForSelector('.contesta'); await contesta(ana, buena);
      } else await contesta(g, buena);
    }
    if (modo === 'lluvia') { if (n === 1) await Promise.all([foto(tele, 't18-lluvia'), foto(marta, 'm18-lluvia')]); await Promise.all([contesta(ana, buena), contesta(luis, mala), contesta(marta, buena)].map((p) => p.catch(() => undefined))); }
    if (modo === 'escalera') {
      const definitiva = async (m: Page, i: number): Promise<void> => { await contesta(m, i); await m.click('text=Sí, definitiva'); };
      if (n === 0) { await contesta(ana, buena); await Promise.all([foto(tele, 't19-escalera'), foto(ana, 'm19-definitiva'), foto(luis, 'm19-escalera')]); await ana.click('text=Sí, definitiva'); await definitiva(luis, buena); await definitiva(marta, buena); }
      if (n === 1) {
        await marta.click('text=Mitad'); await marta.waitForFunction(() => document.querySelectorAll('.op[disabled]').length === 2);
        await definitiva(luis, mala); await marta.click('text=Público'); await marta.waitForSelector('.votos'); await foto(marta, 'm20-comodines'); await definitiva(marta, buena);
        await ana.click('text=Me planto'); await foto(ana, 'm20-plantarse'); await ana.click('text=Sí, me planto');
      }
      if (n === 2) { await foto(ana, 'm21-grada'); await contesta(ana, buena); await contesta(luis, buena); await definitiva(marta, buena); }
    }
  },
  alRevelar: async ({ modo, n }) => { if (n === (modo === 'escalera' ? 1 : 0)) { await espera(modo === 'cifras' ? 1500 : 700); await Promise.all([foto(tele, `t20-${modo}-revela`), foto(ana, `m22-${modo}-ana`), foto(luis, `m22-${modo}-luis`)]); } if (modo !== 'lluvia') await sigue(); },
  alClasificar: async ({ modo, n }) => { if (modo === 'todos' && n === 1) { await espera(1100); await foto(tele, 't21-clasifica'); } await sigue(); },
});
await espera(4200); await Promise.all([foto(tele, 't22-podio'), foto(ana, 'm23-podio')]);
assert.deepEqual({ ...NINGUNO, ...Object.fromEntries([...cuenta]) }, { ...PROPIA, pulsador: (cuenta.get('pulsador') ?? 0) }); assert.deepEqual(cortes, ['tele', 'programa', 'móvil']);
const s = c.sala(); const puntos = Object.fromEntries(s.jugadores.map((j) => [j.nombre, total(s.libro, j.id)]));
console.log(puntos); assert.ok((puntos.Ana ?? 0) > (puntos.Luis ?? 0));
assert.deepEqual(errores, []); await nav.close(); c.mata(); console.log('PARTIDA CON LOS CINCO PRIMEROS JUEGOS: BIEN'); process.exit(0);
