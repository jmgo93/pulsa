import './compatible.ts';
import { restaura } from '../dominio/motor.ts';
import type { Pregunta, Ritmo, Sala } from '../dominio/tipos.ts';
import { esObjeto, leePreguntas } from '../dominio/validar.ts';
import { RED_INTERNET, creaMesa } from '../mesa/mesa.ts';
import type { Almacen } from '../mesa/mesa.ts';
import { busca, fonotecaDe } from '../mesa/voces.ts';
import type { Indice } from '../mesa/voces.ts';
import { arrancaPantalla } from '../pantalla/principal.ts';
import { T } from '../web/textos.ts';
import { GUARDADAS, leePropias } from './propias.ts';
import { anfitriona, reles, tuboInterno } from './remoto.ts';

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
const json = (ruta: string): Promise<unknown> => fetch(ruta).then((r) => (r.ok ? (r.json() as Promise<unknown>) : Promise.reject(new Error(ruta))));

const arranca = async (): Promise<void> => {
  const [preguntas, propias, indice] = await Promise.all([json('preguntas.json'), json('mis-preguntas.json').catch(() => []), json('voz.json').catch(() => ({})) as Promise<Indice>]);
  const { buenas, errores } = [leePreguntas(preguntas, 'preguntas'), leePreguntas(propias, 'mis-preguntas', true)].reduce((a, b) => ({ buenas: [...a.buenas, ...b.buenas], errores: [...a.errores, ...b.errores] }));
  errores.forEach((e) => console.warn(e));

  /* Las del editor están en este navegador. Si se guardan otras en la pestaña de al lado, entran en la próxima partida. */
  let banco: readonly Pregunta[] = [];
  const junta = (): void => { banco = [...buenas, ...leePreguntas(leePropias(), 'editor', true).buenas]; };
  junta();
  window.addEventListener('storage', (e) => { if (e.key === GUARDADAS) junta(); });
  /* Todas las voces de un ritmo van en un solo archivo: se baja una vez y ya no hace falta la red. */
  const tomos: Partial<Record<Ritmo, Promise<ArrayBuffer>>> = {};
  const tomo = (r: Ritmo): Promise<ArrayBuffer> => (tomos[r] ??= fetch(`voz-${r}.bin`).then((x) => (x.ok ? x.arrayBuffer() : Promise.reject(new Error(r)))).catch((e: unknown) => { delete tomos[r]; throw e; }));
  void tomo('normal').catch(() => undefined);

  const base = location.href.replace(/[^/]*$/, '');
  const mesa = creaMesa({ fonoteca: fonotecaDe(indice), banco: () => banco, almacen, urls: () => [base], red: RED_INTERNET });
  let vivos = (): number => 0;
  const nacida = Date.now();
  arrancaPantalla({
    tubo: tuboInterno(mesa),
    enlace: (url, codigo) => `${url}movil.html#${codigo}`,
    rotulo: (url) => url.replace(/^https?:\/\//, '').replace(/\/$/, ''),
    quienPuede: T.pantalla.cualquiera,
    aviso: () => (vivos() > 0 || Date.now() - nacida < 9000 ? null : reles().length ? 'Sin conexión con los móviles. Reintentando…' : 'Falta config.js'),
    voz: (clip) => {
      const e = busca(indice, mesa.clip(clip) ?? '');
      return e ? tomo(e.ritmo).then((b) => b.slice(e.desde, e.hasta)) : Promise.reject(new Error('sin voz'));
    },
    imagen: (id) => mesa.imagen(id) ?? '',
    editor: 'editor.html',
  });
  const rele = await anfitriona(mesa);
  vivos = rele.vivos;
};
arranca().catch((e: unknown) => { const p = document.getElementById('plato'); if (p) p.textContent = `No se ha podido cargar el juego (${e instanceof Error ? e.message : 'error'}). Recarga la página.`; });
