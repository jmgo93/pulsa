/** Lo que hace falta para llevar una partida en la propia página, sea la de la tele o la de un móvil. */
import { restaura } from '../dominio/motor.ts';
import type { Pregunta, Sala } from '../dominio/tipos.ts';
import { esObjeto, leePreguntas } from '../dominio/validar.ts';
import { RED_INTERNET, creaMesa } from '../mesa/mesa.ts';
import type { Almacen, Mesa } from '../mesa/mesa.ts';
import { busca, fonotecaDe } from '../mesa/voces.ts';
import type { Indices } from '../mesa/voces.ts';
import type { TraeVoz } from '../pantalla/sonido.ts';
import { creaTomos, traeJson } from '../web/trae.ts';
import { base } from './direccion.ts';
import { GUARDADAS, leePropias } from './propias.ts';

const GUARDADA = 'pulsa.partida';
const almacen: Almacen = {
  lee: () => {
    try {
      const x = JSON.parse(localStorage.getItem(GUARDADA) ?? 'null') as unknown;
      return esObjeto(x) && x.version === 1 && typeof x.hora === 'number' && esObjeto(x.sala) ? { sala: restaura(x.sala as Partial<Sala>), hora: x.hora } : null;
    } catch { return null; }
  },
  guarda: (sala, hora) => { try { localStorage.setItem(GUARDADA, JSON.stringify({ version: 1, hora, sala })); } catch { /* sin memoria: se juega igual, pero no sobrevive a una recarga */ } },
};

export type Casa = { readonly mesa: Mesa; readonly voz: TraeVoz; readonly adelanta: () => void };
/** Dos páginas del mismo navegador llevarían la misma partida a la vez. Se la queda la última, y la otra vuelve a la portada. */
const unica = (): void => { navigator.locks?.request('pulsa.lleva', { steal: true }, () => new Promise(() => undefined)).catch(() => location.replace('./')); };
export const montaCasa = async (): Promise<Casa> => {
  unica();
  const [preguntas, propias, fijas, mas] = await Promise.all([traeJson('preguntas.json'), traeJson('mis-preguntas.json').catch(() => []), traeJson('voz.json').catch(() => ({})) as Promise<Indices['fijas']>, traeJson('voz-enciclopedia.json').catch(() => ({ tomos: [], textos: {} })) as Promise<Omit<Indices, 'fijas'>>]);
  const indice: Indices = { fijas, ...mas };
  const { buenas, errores } = [leePreguntas(preguntas, 'preguntas'), leePreguntas(propias, 'mis-preguntas', true)].reduce((a, b) => ({ buenas: [...a.buenas, ...b.buenas], errores: [...a.errores, ...b.errores] }));
  errores.forEach((e) => console.warn(e));

  /* Las del editor están en este navegador. Si se guardan otras en la pestaña de al lado, entran en la próxima partida. */
  let banco: readonly Pregunta[] = [];
  const junta = (): void => { banco = [...buenas, ...leePreguntas(leePropias(), 'editor', true).buenas]; };
  junta();
  window.addEventListener('storage', (e) => { if (e.key === GUARDADAS) junta(); });

  const donde = (archivo: string): ReturnType<typeof busca> => busca(indice, archivo);
  const mesa = creaMesa({ fonoteca: fonotecaDe(indice), banco: () => banco, almacen, urls: () => [base()], red: RED_INTERNET, donde });
  const { pieza, adelanta } = creaTomos();
  return { mesa, adelanta, voz: (clip) => { const s = donde(mesa.clip(clip) ?? ''); return s ? pieza(s) : Promise.reject(new Error('sin voz')); } };
};
