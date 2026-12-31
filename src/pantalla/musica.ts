/** Música que no es la del juego: canciones propias, un archivo de internet o un reproductor de YouTube. */
import { youtubeDe } from '../dominio/musica.ts';
import type { Youtube } from '../dominio/musica.ts';
import type { Ajustes } from '../dominio/tipos.ts';
import type { Vista } from '../dominio/vistas.ts';

/** `abre` da la dirección con la que se puede oír. */
export type Cancion = { readonly id: string; readonly nombre: string; readonly abre: () => Promise<string> };
export type FalloMusica = 'mias' | 'enlace' | 'youtube';
export type OtraMusica = {
  /** `nivel`, de 0 a 1: baja mientras habla la voz. */
  readonly pon: (m: Ajustes['musica'], volumen: number, nivel: number) => void;
  /** Suena, o está a punto: la del juego tiene que callar. */
  readonly manda: () => boolean;
  readonly canciones: (cs: readonly Cancion[]) => void;
  readonly calla: () => void;
  /** Por qué segundo va la canción propia o el archivo, para comprobar que avanza. */
  readonly segundo: () => number;
};

/** Cuánto se oye según lo que esté pasando. La voz tiene que entenderse siempre. */
export const nivelDe = (x: Vista): number => {
  if (x.pausa) return 0.15;
  if (x.modo?.rafaga && x.fase !== 'puntos' && x.fase !== 'podio' && x.fase !== 'sala') return 0.35;
  const n: Readonly<Record<Vista['fase'], number>> = { sala: 1, presentacion: 0.25, preparar: 0.6, leer: 0.18, abrir: 0.75, cerrar: 0.2, revelar: 0.2, puntos: 0.9, podio: 1 };
  return n[x.fase];
};

type Reproductor = { readonly playVideo: () => void; readonly setVolume: (n: number) => void; readonly unMute: () => void; readonly destroy: () => void };
type Api = { readonly Player: new (e: HTMLElement, o: { events: { onReady: () => void; onError: (e: { data: number }) => void; onStateChange: (e: { data: number }) => void } }) => Reproductor };
type VentanaTubo = Window & { YT?: Partial<Api>; onYouTubeIframeAPIReady?: () => void; webkitAudioContext?: typeof AudioContext };
const LIMITE_API_MS = 15_000;
/** Los anuncios cuentan como «sin empezar», así que hay que darle tiempo. */
const LIMITE_SUENA_MS = 60_000;
const SONANDO = 1;

let api: Promise<Api> | null = null;
const traeApi = (): Promise<Api> => (api ??= new Promise<Api>((si, no) => {
  const w = window as VentanaTubo;
  const ya = (): void => { if (w.YT?.Player) si(w.YT as Api); };
  if (w.YT?.Player) return ya();
  w.onYouTubeIframeAPIReady = ya;
  const s = document.createElement('script');
  s.src = 'https://www.youtube.com/iframe_api';
  s.onerror = () => no(new Error('youtube'));
  document.head.appendChild(s);
  setTimeout(() => no(new Error('youtube')), LIMITE_API_MS);
}).catch((e: unknown) => { api = null; throw e; }));

const direccion = (y: Youtube): string => {
  const comun = `enablejsapi=1&autoplay=1&loop=1&playsinline=1&rel=0&origin=${encodeURIComponent(location.origin)}`;
  if (!y.video) return `https://www.youtube.com/embed?listType=playlist&list=${y.lista}&${comun}`;
  /* Para que un vídeo suelto se repita hay que decirle que es una lista de uno. */
  return `https://www.youtube.com/embed/${y.video}?${y.lista ? `list=${y.lista}` : `playlist=${y.video}`}&${comun}`;
};

export const creaOtraMusica = (o: { /** Dónde se ve el reproductor de YouTube, que no se puede esconder. */ readonly hueco: HTMLElement | null; readonly falla: (f: FalloMusica | null) => void; /** Si aquí no hay canciones, las pone el móvil: se calla en vez de volver a la música del juego. */ readonly callaSinCanciones?: boolean }): OtraMusica => {
  let clave = '';
  let fallo = false;
  let volumen = 0;
  let puesto = 0;
  let lista: readonly Cancion[] = [];
  let cual = 0;
  let seguidos = 0;
  let audio: HTMLAudioElement | null = null;
  let ganancia: GainNode | null = null;
  let tubo: Reproductor | null = null;
  let turno = 0;

  const aplica = (): void => {
    if (tubo) { try { tubo.setVolume(Math.round(puesto * 100)); } catch { /* aún no está listo */ } }
    if (ganancia) ganancia.gain.value = puesto; else if (audio) audio.volume = Math.min(1, puesto);
  };
  /* El volumen cambia poco a poco: de golpe molesta. */
  setInterval(() => {
    if (!audio && !tubo) return;
    const d = volumen - puesto;
    if (Math.abs(d) < 0.005) return;
    puesto = Math.abs(d) < 0.03 ? volumen : puesto + d * (d < 0 ? 0.45 : 0.18);
    aplica();
  }, 90);

  const quita = (): void => {
    turno += 1;
    if (audio) { audio.pause(); audio.removeAttribute('src'); audio = null; ganancia = null; }
    if (tubo) { try { tubo.destroy(); } catch { /* ya no está */ } tubo = null; }
    if (o.hueco) { while (o.hueco.firstChild) o.hueco.removeChild(o.hueco.firstChild); o.hueco.className = ''; }
    document.documentElement.classList.remove('contubo');
  };
  const cae = (f: FalloMusica): void => { quita(); fallo = true; o.falla(f); };

  /** En los iPhone el volumen de un `<audio>` no se puede tocar: hay que pasarlo por el mezclador. */
  const porMezclador = (a: HTMLAudioElement): void => {
    a.volume = 0.5;
    const Clase = window.AudioContext || (window as VentanaTubo).webkitAudioContext;
    if (a.volume === 0.5 || !Clase) return;
    const ctx = new Clase();
    ganancia = ctx.createGain();
    ctx.createMediaElementSource(a).connect(ganancia);
    ganancia.connect(ctx.destination);
    void ctx.resume();
  };
  const toca = (a: HTMLAudioElement): void => { const p = a.play() as Promise<void> | undefined; if (p) p.catch(() => undefined); };

  const ponMias = (): void => {
    if (lista.length === 0) return o.callaSinCanciones ? undefined : cae('mias');
    const mio = turno;
    const a = new Audio();
    audio = a;
    porMezclador(a);
    aplica();
    const sigue = (): void => {
      const c = lista[cual % Math.max(1, lista.length)];
      if (!c || seguidos >= Math.min(8, lista.length)) return cae('mias');
      cual += 1;
      c.abre().then((url) => { if (mio !== turno) return; a.src = url; toca(a); }, () => { if (mio === turno) { seguidos += 1; sigue(); } });
    };
    a.onplaying = () => { seguidos = 0; o.falla(null); };
    a.onended = sigue;
    a.onerror = () => { if (mio === turno && a.getAttribute('src')) { seguidos += 1; sigue(); } };
    seguidos = 0;
    sigue();
  };
  const ponArchivo = (url: string): void => {
    const mio = turno;
    const a = new Audio();
    audio = a;
    a.loop = true;
    a.onplaying = () => o.falla(null);
    a.onerror = () => { if (mio === turno && a.getAttribute('src')) cae('enlace'); };
    aplica();
    a.src = url;
    toca(a);
  };
  const ponTubo = (y: Youtube): void => {
    const { hueco } = o;
    if (!hueco) return cae('youtube');
    const mio = turno;
    hueco.className = 'visible';
    document.documentElement.classList.add('contubo');
    traeApi().then((yt) => {
      if (mio !== turno) return;
      const marco = document.createElement('iframe');
      marco.setAttribute('allow', 'autoplay; encrypted-media');
      marco.setAttribute('title', 'YouTube');
      /* YouTube exige saber qué página lo enseña; con «no-referrer» da el error 153. */
      marco.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      marco.src = direccion(y);
      hueco.appendChild(marco);
      let suena = false;
      const plazo = setTimeout(() => { if (mio === turno && !suena) cae('youtube'); }, LIMITE_SUENA_MS);
      const p = new yt.Player(marco, { events: {
        onReady: () => { if (mio !== turno) return; tubo = p; aplica(); p.unMute(); p.playVideo(); },
        onError: () => { clearTimeout(plazo); if (mio === turno) cae('youtube'); },
        onStateChange: (e) => { if (e.data === SONANDO && mio === turno) { suena = true; clearTimeout(plazo); aplica(); o.falla(null); } },
      } });
    }, () => { if (mio === turno) cae('youtube'); });
  };

  const arranca = (m: Ajustes['musica']): void => {
    quita();
    fallo = false;
    const y = m.fuente === 'enlace' ? youtubeDe(m.enlace) : null;
    if (m.fuente === 'mias') ponMias();
    else if (y) ponTubo(y);
    else if (m.fuente === 'enlace' && m.enlace) ponArchivo(m.enlace);
  };
  let ultima: Ajustes['musica'] | null = null;
  return {
    pon: (m, v, nivel) => {
      volumen = v * nivel;
      ultima = m;
      const k = m.fuente === 'enlace' ? `enlace|${m.enlace}` : m.fuente;
      if (k === clave) return;
      clave = k;
      puesto = 0;
      o.falla(null);
      arranca(m);
    },
    manda: () => ultima !== null && (ultima.fuente === 'ninguna' || (ultima.fuente !== 'juego' && !fallo)),
    canciones: (cs) => {
      const antes = lista.map((c) => c.id).join();
      /* Barajadas: que no empiece siempre por la misma. */
      lista = cs.map((c) => ({ c, n: Math.random() })).sort((a, b) => a.n - b.n).map((x) => x.c);
      if (clave === 'mias' && (fallo || antes === '' || lista.length === 0) && ultima) arranca(ultima);
    },
    calla: () => { clave = ''; ultima = null; quita(); },
    segundo: () => (audio && !audio.paused ? audio.currentTime : 0),
  };
};
