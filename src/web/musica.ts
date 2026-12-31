/** Elegir la música desde el móvil que lleva el mando: la del juego, canciones propias, un enlace o ninguna. */
import { leeEnlace } from '../dominio/musica.ts';
import type { Ajustes, FuenteMusica } from '../dominio/tipos.ts';
import type { Vista } from '../dominio/vistas.ts';
import { creaOtraMusica, nivelDe } from '../pantalla/musica.ts';
import type { Cancion } from '../pantalla/musica.ts';
import { ACEPTA, cancionesDeAqui, guardaAqui, quitaDeAqui } from './canciones.ts';
import { h } from './dom.ts';
import { T } from './textos.ts';

const U = T.musica;
export type Canciones = {
  /** Suenan en este mismo aparato si la tele no tiene las suyas. */
  readonly aqui: boolean;
  readonly lista: () => Promise<readonly { readonly id: string; readonly nombre: string }[]>;
  readonly abre: () => Promise<readonly Cancion[]>;
  readonly guarda: (archivos: readonly File[], testigo: string, di: (t: string) => void) => Promise<string>;
  readonly quita: (id: string, testigo: string) => Promise<void>;
};
export const enEsteAparato: Canciones = {
  aqui: true, lista: cancionesDeAqui, abre: cancionesDeAqui,
  guarda: async (fs, _t, di) => { di(U.subiendo(1, fs.length)); const n = await guardaAqui(fs); return n ? U.guardadas(n) : U.ninguna; },
  quita: quitaDeAqui,
};
export const enElServidor: Canciones = {
  aqui: false,
  lista: () => fetch('/musica.json').then((r) => r.json() as Promise<{ id: string; nombre: string }[]>),
  abre: () => Promise.resolve([]),
  guarda: async (fs, testigo, di) => {
    let n = 0;
    const malas: string[] = [];
    for (const [i, f] of fs.entries()) {
      di(U.subiendo(i + 1, fs.length));
      const r = await fetch(`/musica/${encodeURIComponent(f.name)}`, { method: 'PUT', headers: { 'x-testigo': testigo }, body: f }).then(async (x) => (x.ok ? '' : await x.text()), () => 'se ha cortado la conexión');
      if (r) malas.push(U.noVale(f.name, r)); else n += 1;
    }
    return [n || malas.length === 0 ? U.guardadas(n) : '', ...malas.slice(0, 3)].filter((x) => x).join(' ');
  },
  quita: (id, testigo) => fetch(`/musica/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { 'x-testigo': testigo } }).then(() => undefined),
};

export type PanelMusica = {
  /** El panel, con lo que haya ahora. `repinta` se llama cuando cambia algo que no viene de la tele. */
  readonly nodo: (x: Vista, repinta: () => void) => HTMLElement;
  /** Si las canciones están en este móvil y no en la tele, suenan aquí. */
  readonly suena: (x: Vista, manda: boolean) => void;
};
export const creaPanelMusica = (o: {
  readonly canciones: Canciones;
  readonly testigo: () => string;
  readonly manda: (tipo: string) => void;
  readonly ajusta: (c: { musica?: Partial<Ajustes['musica']>; volumen?: { musica: number } }) => void;
  readonly chips: <K extends string>(pares: Readonly<Partial<Record<K, string>>>, si: (k: K) => boolean, f: (k: K) => void) => HTMLElement;
}): PanelMusica => {
  let lista: readonly { readonly id: string; readonly nombre: string }[] | null = null;
  let dicho = '';
  /** Se ha tocado la opción, pero aún no hay canción o enlace que poner: la música no cambia hasta que los haya. */
  let quiere: FuenteMusica | null = null;
  let redibuja: () => void = () => undefined;
  const reproductor = o.canciones.aqui ? creaOtraMusica({ hueco: null, falla: () => undefined }) : null;
  const mira = (): Promise<void> => o.canciones.lista().then((l) => { lista = l; if (reproductor) void o.canciones.abre().then(reproductor.canciones); }, () => { lista = lista ?? []; });
  if (reproductor) void mira();

  /* Los campos viven fuera del dibujo: si se volvieran a crear, se perdería lo escrito. */
  const enlace = h('input', { type: 'url', maxlength: 500, placeholder: U.pega, 'aria-label': U.pega, autocomplete: 'off', autocapitalize: 'off', enterkeyhint: 'done' }) as HTMLInputElement;
  const estado = h('p.nota', { role: 'status' });
  const di = (t: string): void => { dicho = t; estado.textContent = t; };
  const ficheros = h('input', { type: 'file', multiple: true, accept: ACEPTA, change: () => {
    const fs = Array.from(ficheros.files ?? []);
    ficheros.value = '';
    if (fs.length === 0) return;
    o.canciones.guarda(fs, o.testigo(), di).then(async (r) => {
      await mira();
      di(r);
      o.manda('canciones');
      if (lista?.length) { quiere = null; o.ajusta({ musica: { fuente: 'mias' } }); }
      redibuja();
    }, () => di(U.ninguna));
  } }) as HTMLInputElement;
  const formaEnlace = h('form.renglon', { submit: (e) => {
    e.preventDefault();
    const r = leeEnlace(enlace.value);
    if ('fallo' in r) return di(r.fallo === 'spotify' ? U.spotify : U.enlaceMalo);
    enlace.blur();
    quiere = null;
    di(U.puesta);
    o.ajusta({ musica: { fuente: 'enlace', enlace: r.enlace } });
  } }, enlace, h('button.lado', { type: 'submit' }, U.poner));

  return {
    nodo: (x, repinta) => {
      redibuja = repinta;
      const m = x.ajustes.musica;
      const elegida = quiere ?? m.fuente;
      const elige = (fuente: FuenteMusica): void => {
        di('');
        const puede = fuente === 'mias' ? x.canciones > 0 || (lista?.length ?? 0) > 0 : fuente === 'enlace' ? m.enlace !== '' : true;
        quiere = puede ? null : fuente;
        if (puede) o.ajusta({ musica: { fuente } });
        repinta();
      };
      if (elegida === 'mias' && lista === null) void mira().then(repinta);
      if (elegida === 'enlace' && document.activeElement !== enlace && enlace.value === '') enlace.value = m.enlace;
      const deLaTele = o.canciones.aqui && x.canciones > 0 && x.canciones !== lista?.length;
      const falla = x.falloMusica as keyof typeof U.falla | null;
      estado.textContent = dicho;
      return h('div.musica', {},
        o.chips<FuenteMusica>(U.fuente, (k) => k === elegida, elige),
        falla && falla === (m.fuente === 'enlace' ? falla : 'mias') && m.fuente !== 'juego' && !(falla === 'mias' && o.canciones.aqui && !deLaTele) ? h('p.falta', { role: 'alert' }, U.falla[falla]) : null,
        elegida === 'mias' ? h('div.canciones', {},
          deLaTele ? h('p.nota', {}, U.enTele(x.canciones)) : null,
          deLaTele ? null : h('p.nota', {}, o.canciones.aqui ? U.enMovil : U.enOrdenador),
          h('label.lado', {}, o.canciones.aqui ? U.anade : U.anadeTele, ficheros),
          lista && lista.length > 0 ? h('ul', {}, ...lista.map((c) => h('li', {}, h('span', {}, c.nombre), h('button.lado', { type: 'button', 'aria-label': `${U.quitar} ${c.nombre}`, click: () => { if (window.confirm(U.quitarla(c.nombre))) void o.canciones.quita(c.id, o.testigo()).then(mira).then(() => { o.manda('canciones'); repinta(); }); } }, U.quitar)))) : deLaTele ? null : h('p.nota', {}, U.vacia)) : null,
        elegida === 'enlace' ? h('div', {}, formaEnlace, h('p.nota', {}, U.enlaceAyuda)) : null,
        elegida === 'mias' || elegida === 'enlace' ? estado : null,
        (elegida === 'enlace' && dicho !== U.spotify) || elegida === 'ninguna' ? h('p.nota', {}, U.spotify) : null,
        m.fuente === 'ninguna' ? null : h('label.volumen', {}, h('span', {}, U.volumen), h('input', { type: 'range', min: 0, max: 1, step: 0.1, value: x.ajustes.volumen.musica, change: (e) => o.ajusta({ volumen: { musica: Number((e.target as HTMLInputElement).value) } }) })));
    },
    suena: (x, manda) => {
      if (!reproductor) return;
      if (manda && x.ajustes.musica.fuente === 'mias' && x.canciones === 0 && (lista?.length ?? 0) > 0) reproductor.pon(x.ajustes.musica, x.ajustes.volumen.musica, nivelDe(x));
      else reproductor.calla();
    },
  };
};
