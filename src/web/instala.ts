/** Guía para poner Pulsa en la pantalla de inicio. Cada navegador lo esconde en un sitio: aquí se reconoce cuál es y se explica el suyo. */
import { h, pon } from './dom.ts';
import { botonCopiar } from './piezas.ts';

export type Caso = 'puesta' | 'safari-nuevo' | 'safari' | 'iphone-otro' | 'incrustado-iphone' | 'incrustado-android' | 'android' | 'samsung' | 'firefox-android' | 'mac' | 'ordenador' | 'firefox';
export type Aparato = { readonly ua: string; readonly dedos: number; readonly suelta: boolean };

export const casoDe = ({ ua, dedos, suelta }: Aparato): Caso => {
  if (suelta) return 'puesta';
  /* Un iPad se presenta como un Mac: lo delata la pantalla táctil. */
  const iphone = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && dedos > 1);
  if (iphone) {
    if (/CriOS|FxiOS|EdgiOS|OPT\/|OPiOS|DuckDuckGo/.test(ua)) return 'iphone-otro';
    if (/Instagram|FBA[NV]|TikTok|musical_ly|Snapchat|Line\//.test(ua) || !/Safari\//.test(ua)) return 'incrustado-iphone';
    /* Desde iOS 26 el sistema ya no dice su versión, pero Safari sí. */
    return Number(/Version\/(\d+)/.exec(ua)?.[1] ?? 0) >= 26 ? 'safari-nuevo' : 'safari';
  }
  if (/Android/.test(ua)) {
    if (/; wv\)|Instagram|FBA[NV]|TikTok|musical_ly|Snapchat|Line\//.test(ua)) return 'incrustado-android';
    return /SamsungBrowser/.test(ua) ? 'samsung' : /Firefox/.test(ua) ? 'firefox-android' : 'android';
  }
  return /Firefox/.test(ua) ? 'firefox' : /Macintosh/.test(ua) && !/Chrome|Chromium|Edg/.test(ua) ? 'mac' : 'ordenador';
};

type Icono = 'compartir' | 'mas' | 'tres' | 'puntos' | 'casa' | 'abrir' | 'instalar';
const DIBUJOS: Readonly<Record<Icono, string>> = {
  compartir: '<path d="M34 40H22v48h56V40H66M50 62V12M34 28l16-16 16 16"/>',
  mas: '<rect x="14" y="14" width="72" height="72" rx="16"/><path d="M50 32v36M32 50h36"/>',
  tres: '<path d="M22 50h.1M50 50h.1M78 50h.1" stroke-width="16"/>',
  puntos: '<path d="M50 22v.1M50 50v.1M50 78v.1" stroke-width="16"/>',
  casa: '<path d="M14 50 50 18l36 32M24 44v40h52V44"/>',
  abrir: '<path d="M54 16h30v30M84 16 46 54M70 58v26H16V30h26"/>',
  instalar: '<path d="M50 14v44M32 42l18 18 18-18M16 84h68"/>',
};
const dibuja = (i: Icono): HTMLElement => {
  const e = h('span.icono', { 'aria-hidden': 'true' });
  e.innerHTML = `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">${DIBUJOS[i]}</svg>`;
  return e;
};

type Paso = readonly [Icono, string];
export type Guia = { readonly donde: string; readonly pasos: readonly Paso[]; readonly enlace?: true; readonly nota?: string };
const DE_SAFARI: readonly Paso[] = [['mas', 'Baja por la lista y toca «Añadir a pantalla de inicio».'], ['instalar', 'Deja activado «Abrir como app web», si aparece, y toca «Añadir».']];
const SIN_OPCION = '¿No sale en la lista? Al final, toca «Editar acciones» y añádela.';
export const GUIAS: Readonly<Record<Exclude<Caso, 'puesta'>, Guia>> = {
  'safari-nuevo': { donde: 'iPhone y iPad, con Safari', pasos: [['tres', 'Toca el botón de los tres puntos, junto a la dirección. Si ya ves el de compartir, salta al paso siguiente.'], ['compartir', 'Toca «Compartir».'], ...DE_SAFARI], nota: SIN_OPCION },
  safari: { donde: 'iPhone y iPad, con Safari', pasos: [['compartir', 'Toca el botón de compartir: abajo en el iPhone, arriba en el iPad.'], ...DE_SAFARI], nota: SIN_OPCION },
  'iphone-otro': { donde: 'iPhone y iPad', pasos: [['compartir', 'Toca el botón de compartir, junto a la dirección o en el menú.'], ...DE_SAFARI], enlace: true, nota: '¿No aparece? Copia el enlace y ábrelo en Safari.' },
  'incrustado-iphone': { donde: 'Estás dentro de otra aplicación', pasos: [['compartir', 'Copia el enlace de aquí abajo.'], ['abrir', 'Abre Safari y pégalo en la barra de direcciones.'], ['mas', 'Vuelve a tocar «Instalar la app» y sigue los pasos.']], enlace: true },
  'incrustado-android': { donde: 'Estás dentro de otra aplicación', pasos: [['compartir', 'Copia el enlace de aquí abajo.'], ['abrir', 'Abre Chrome y pégalo en la barra de direcciones.'], ['mas', 'Vuelve a tocar «Instalar la app» y sigue los pasos.']], enlace: true },
  android: { donde: 'Android, con Chrome', pasos: [['puntos', 'Toca los tres puntos, arriba a la derecha.'], ['mas', 'Toca «Instalar y crear acceso directo» o «Añadir a pantalla de inicio».'], ['instalar', 'Toca «Instalar».']], nota: '¿Ya la tenías? Búscala entre tus aplicaciones: se llama Pulsa.' },
  samsung: { donde: 'Samsung Internet', pasos: [['instalar', 'Si ves este icono en la barra de direcciones, tócalo.'], ['mas', 'Si no, abre el menú de las tres rayas y toca «Añadir página a» y después «Pantalla de inicio».'], ['casa', 'Confirma en «Instalar» o «Añadir».']] },
  'firefox-android': { donde: 'Android, con Firefox', pasos: [['puntos', 'Toca los tres puntos.'], ['mas', 'Toca «Instalar» o «Añadir a pantalla de inicio».'], ['instalar', 'Toca «Añadir».']] },
  mac: { donde: 'Mac, con Safari', pasos: [['compartir', 'En el menú Archivo, elige «Añadir al Dock».'], ['instalar', 'Pulsa «Añadir».']] },
  ordenador: { donde: 'Ordenador, con Chrome o Edge', pasos: [['instalar', 'Pulsa el icono de instalar, a la derecha de la dirección.'], ['puntos', 'Si no está, abre el menú y busca «Instalar».']] },
  firefox: { donde: 'Ordenador, con Firefox', pasos: [['abrir', 'Abre esta misma página en Chrome o Edge: desde ahí se puede instalar.']], enlace: true },
};

/* Chrome avisa una sola vez de que se puede instalar, y a veces antes de que se pinte nada. */
type Aviso = Event & { prompt: () => Promise<unknown>; readonly userChoice: Promise<{ readonly outcome: string }> };
let aviso: Aviso | null = null;
let instalada = false;
const oyen = new Set<() => void>();
const avisa = (): void => oyen.forEach((f) => f());
const suelta = (): boolean => (navigator as Navigator & { standalone?: boolean }).standalone === true || ['standalone', 'fullscreen', 'minimal-ui'].some((m) => window.matchMedia(`(display-mode: ${m})`).matches);
const miCaso = (): Caso => casoDe({ ua: navigator.userAgent, dedos: navigator.maxTouchPoints || 0, suelta: suelta() });
const esIphone = (c: Caso): boolean => c.startsWith('safari') || c.includes('iphone');

const DESPUES = 'pulsa.instalar-luego';
const LUEGO_MS = 30 * 24 * 3600_000;
const aplazada = (): boolean => { try { return Date.now() - Number(localStorage.getItem(DESPUES) ?? 0) < LUEGO_MS; } catch { return false; } };

export type Instalador = {
  /** Invitación con «Ahora no». Vacía si ya está instalada o se ha aplazado hace poco. */
  readonly tarjeta: () => HTMLElement | null;
  readonly abre: () => void;
  readonly instalada: () => boolean;
};
/** `codigo` y `sal`: si está en una sala, el iPhone abre la app como si fuera otro móvil, y su nombre quedaría cogido. */
export const creaInstalador = (o: { readonly codigo: string | null; readonly sal: (() => void) | null; readonly cambia: () => void }): Instalador => {
  const hoja = h('div.hoja-guia', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Instalar Pulsa', click: (e) => { if (e.target === hoja) cierra(); } });
  const cierra = (): void => { hoja.remove(); document.removeEventListener('keydown', tecla); };
  const tecla = (e: KeyboardEvent): void => { if (e.key === 'Escape') cierra(); };
  const cuerpo = (titulo: string, ...dentro: readonly (HTMLElement | null)[]): void => pon(hoja, h('div.panel-guia', {}, h('div.tira', {}, h('h2', {}, titulo), h('button.lado', { type: 'button', click: cierra }, 'Cerrar')), ...dentro));
  const lista = (): void => cuerpo('Ya está instalada', h('p', {}, 'Busca el icono de Pulsa entre tus aplicaciones. La próxima vez, ábrela desde ahí.'));

  const abre = (): void => {
    const c = miCaso();
    if (instalada || c === 'puesta') lista();
    else if (aviso) {
      const a = aviso;
      cuerpo('Instala Pulsa', h('p', {}, 'Tu móvil o tu ordenador te va a pedir permiso. Acepta y tendrás el icono con el resto de tus aplicaciones.'),
        h('button.principal', { type: 'button', click: () => { aviso = null; void a.prompt().then(() => a.userChoice).then((r) => { if (r.outcome !== 'accepted') { cierra(); avisa(); } }, () => { avisa(); pinta(c); }); } }, 'Instalar'));
    } else pinta(c);
    document.body.appendChild(hoja);
    document.addEventListener('keydown', tecla);
  };
  const pinta = (c: Exclude<Caso, 'puesta'>): void => {
    const g = GUIAS[c];
    const enlace = location.href.replace(/[^/]*$/, '');
    cuerpo('Instala Pulsa', h('p.donde', {}, g.donde),
      h('ol.pasos-guia', {}, ...g.pasos.map(([i, t]) => h('li', {}, dibuja(i), h('span', {}, t)))),
      g.nota ? h('p.nota', {}, g.nota) : null,
      g.enlace ? botonCopiar('Copiar el enlace', '.lado', () => enlace) : null,
      esIphone(c) && o.codigo && o.sal ? h('div.relevo', {}, h('p', {}, 'Cuando tengas el icono, sal de aquí para que tu nombre quede libre. Después abre Pulsa desde el icono y escribe este código:'), h('b.codigo-guia', {}, o.codigo), h('button.lado', { type: 'button', click: () => { cierra(); o.sal?.(); } }, 'Ya tengo el icono: salir de aquí')) : null);
  };
  oyen.add(() => { if (instalada && hoja.isConnected) lista(); o.cambia(); });

  return {
    abre,
    instalada: () => instalada || suelta(),
    tarjeta: () => (instalada || suelta() || aplazada() ? null : h('div.invita', {}, h('p', {}, h('b', {}, 'Lleva Pulsa en tu pantalla de inicio'), ' Se abre de un toque y a pantalla completa. No ocupa casi nada.'),
      h('div.fila', {}, h('button.lado.si', { type: 'button', click: abre }, 'Instalar la app'), h('button.lado', { type: 'button', click: () => { try { localStorage.setItem(DESPUES, String(Date.now())); } catch { /* volverá a salir */ } o.cambia(); } }, 'Ahora no')))),
  };
};
/** Hay que llamarlo cuanto antes: el aviso de Chrome puede llegar antes de que haya nada en pantalla. */
export const escuchaInstalacion = (): void => {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); aviso = e as Aviso; avisa(); });
  window.addEventListener('appinstalled', () => { instalada = true; aviso = null; avisa(); });
};
