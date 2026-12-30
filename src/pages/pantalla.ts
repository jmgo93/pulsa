import './compatible.ts';
import { salaNueva } from '../dominio/motor.ts';
import type { Fonoteca, Ritmo, Sala } from '../dominio/tipos.ts';
import { esObjeto, leePreguntas } from '../dominio/validar.ts';
import { RED_INTERNET, creaMesa } from '../mesa/mesa.ts';
import type { Almacen } from '../mesa/mesa.ts';
import { arrancaPantalla } from '../pantalla/principal.ts';
import { T } from '../web/textos.ts';
import { anfitriona, reles, tuboInterno } from './remoto.ts';

type Indice = Record<string, Record<Ritmo, readonly [desde: number, bytes: number, ms: number]>>;
const GUARDADA = 'pulsa.partida';

const almacen: Almacen = {
  lee: () => {
    try {
      const x = JSON.parse(localStorage.getItem(GUARDADA) ?? 'null') as unknown;
      return esObjeto(x) && x.version === 1 && typeof x.hora === 'number' && esObjeto(x.sala) ? { sala: { ...salaNueva(''), ...(x.sala as Partial<Sala>) }, hora: x.hora } : null;
    } catch { return null; }
  },
  guarda: (sala, hora) => { try { localStorage.setItem(GUARDADA, JSON.stringify({ version: 1, hora, sala })); } catch { /* sin memoria: se juega igual, pero no sobrevive a una recarga */ } },
};
const json = (ruta: string): Promise<unknown> => fetch(ruta).then((r) => (r.ok ? (r.json() as Promise<unknown>) : Promise.reject(new Error(ruta))));

const arranca = async (): Promise<void> => {
  const [preguntas, propias, indice] = await Promise.all([json('preguntas.json'), json('mis-preguntas.json').catch(() => []), json('voz.json').catch(() => ({})) as Promise<Indice>]);
  const { buenas, errores } = [leePreguntas(preguntas, 'preguntas'), leePreguntas(propias, 'mis-preguntas')].reduce((a, b) => ({ buenas: [...a.buenas, ...b.buenas], errores: [...a.errores, ...b.errores] }));
  errores.forEach((e) => console.warn(e));

  const fonoteca: Fonoteca = (texto, ritmo) => { const e = indice[texto]?.[ritmo]; return e ? { archivo: `${ritmo}|${texto}`, ms: e[2] } : null; };
  /* Todas las voces de un ritmo van en un solo archivo: se baja una vez y ya no hace falta la red. */
  const tomos: Partial<Record<Ritmo, Promise<ArrayBuffer>>> = {};
  const tomo = (r: Ritmo): Promise<ArrayBuffer> => (tomos[r] ??= fetch(`voz-${r}.bin`).then((x) => (x.ok ? x.arrayBuffer() : Promise.reject(new Error(r)))).catch((e: unknown) => { delete tomos[r]; throw e; }));
  void tomo('normal').catch(() => undefined);

  const base = location.href.replace(/[^/]*$/, '');
  const mesa = creaMesa({ fonoteca, banco: buenas, almacen, urls: () => [base], red: RED_INTERNET });
  let vivos = (): number => 0;
  const nacida = Date.now();
  arrancaPantalla({
    tubo: tuboInterno(mesa),
    enlace: (url, codigo) => `${url}movil.html#${codigo}`,
    rotulo: (url) => url.replace(/^https?:\/\//, '').replace(/\/$/, ''),
    quienPuede: T.pantalla.cualquiera,
    aviso: () => (vivos() > 0 || Date.now() - nacida < 9000 ? null : reles().length ? 'Sin conexión con los móviles. Reintentando…' : 'Falta config.js'),
    voz: (clip) => {
      const [ritmo, texto] = (mesa.clip(clip) ?? '').split(/\|(.*)/) as [Ritmo, string];
      const e = indice[texto]?.[ritmo];
      return e ? tomo(ritmo).then((b) => b.slice(e[0], e[0] + e[1])) : Promise.reject(new Error('sin voz'));
    },
  });
  const rele = await anfitriona(mesa);
  vivos = rele.vivos;
};
arranca().catch((e: unknown) => { const p = document.getElementById('plato'); if (p) p.textContent = `No se ha podido cargar el juego (${e instanceof Error ? e.message : 'error'}). Recarga la página.`; });
