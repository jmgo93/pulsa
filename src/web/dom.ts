type Hijo = Node | string | null | false;
type Atributos = Readonly<Record<string, string | number | boolean | ((e: Event) => void)>>;

/** Crea nodos con texto siempre escapado: nada de lo que escribe un jugador pasa por innerHTML. */
export const h = (tipo: string, at: Atributos = {}, ...hijos: readonly Hijo[]): HTMLElement => {
  const [etiqueta = 'div', ...clases] = tipo.split('.');
  const e = document.createElement(etiqueta);
  if (clases.length) e.className = clases.join(' ');
  Object.keys(at).forEach((k) => {
    const v = at[k];
    if (typeof v === 'function') e.addEventListener(k, v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v !== undefined) e.setAttribute(k, String(v));
  });
  hijos.forEach((x) => { if (x) e.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); });
  return e;
};
export const pon = (donde: Element, ...hijos: readonly Hijo[]): void => {
  while (donde.firstChild) donde.removeChild(donde.firstChild);
  hijos.forEach((x) => { if (x) donde.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); });
};
/** Solo para dibujos propios del código. */
const svg = (clase: string, dentro: string): HTMLElement => {
  const e = h(`span.${clase}`, { 'aria-hidden': 'true' });
  e.innerHTML = `<svg viewBox="0 0 100 100">${dentro}</svg>`;
  return e;
};

export const COLORES = ['#ff8a1f', '#4cc3e0', '#ff7fb0', '#bbd63a', '#ffd23f', '#b79cff', '#ff6b57', '#5fd6a2'] as const;
const CUERPOS = [
  '<path d="M50 6 60 20 76 12 78 30 95 34 86 50 95 66 78 70 76 88 60 80 50 94 40 80 24 88 22 70 5 66 14 50 5 34 22 30 24 12 40 20Z"/>',
  '<path d="M50 5C62 26 84 42 84 64a34 32 0 0 1-68 0C16 42 38 26 50 5Z"/>',
  '<path d="M18 94V46a32 38 0 0 1 64 0v48l-11-9-10 9-11-9-11 9-10-9Z"/>',
  '<path d="M26 80a20 20 0 0 1-6-39 24 24 0 0 1 44-12 21 21 0 0 1 19 26 14 14 0 0 1-3 25Z"/>',
  '<rect x="12" y="14" width="76" height="74" rx="22"/>',
  '<path d="M50 92C18 70 6 50 10 32 14 14 38 8 50 28 62 8 86 14 90 32c4 18-8 38-40 60Z"/>',
  '<path d="M50 8 94 86H6Z" stroke-linejoin="round" stroke-width="10" stroke="currentColor"/>',
  '<path d="M14 10 34 28h32L86 10v50a36 32 0 0 1-72 0Z"/>',
] as const;
const CARAS = [
  '<circle cx="39" cy="54" r="6"/><circle cx="61" cy="54" r="6"/><path d="M40 67q10 9 20 0" fill="none" stroke-width="5" stroke-linecap="round"/>',
  '<circle cx="39" cy="54" r="6"/><circle cx="61" cy="54" r="6"/><circle cx="50" cy="69" r="5"/>',
] as const;
export const FIGURAS = CUERPOS.length;
export const figura = (n: number, color: number): HTMLElement => {
  const e = svg('figura', `<g fill="currentColor">${CUERPOS[n % CUERPOS.length] ?? ''}</g><g fill="#10282b" stroke="#10282b" stroke-width="0">${CARAS[n % 2] ?? ''}</g>`);
  e.style.color = COLORES[color % COLORES.length] ?? COLORES[0];
  return e;
};

/** Dibujados y no escritos: muchas teles no tienen el corazón en sus letras. */
export const corazones = (quedan: number, de: number): HTMLElement => svg('corazones', Array.from({ length: de }, (_x, i) => `<path transform="translate(${i * 34} 34) scale(.32)" d="M50 90C16 66 4 46 9 28 14 8 38 4 50 24 62 4 86 8 91 28c5 18-7 38-41 62Z" fill="${i < quedan ? '#ff6b57' : 'none'}" stroke="${i < quedan ? '#ff6b57' : 'currentColor'}" stroke-width="8"/>`).join(''));
export const LETRAS = ['A', 'B', 'C', 'D'] as const;
const FORMAS = [
  '<circle cx="50" cy="50" r="24"/><path d="M50 4v14M50 82v14M4 50h14M82 50h14M17 17l10 10M73 73l10 10M83 17 73 27M27 73 17 83" stroke="currentColor" stroke-width="10" stroke-linecap="round"/>',
  '<path d="M50 6C64 30 82 44 82 64a32 31 0 0 1-64 0C18 44 36 30 50 6Z"/>',
  '<path d="M12 88C4 40 34 8 90 10 94 66 62 98 24 82l26-32-38 38Z"/>',
  '<path d="M66 8A44 44 0 1 0 92 66 36 36 0 0 1 66 8Z"/>',
] as const;
export const forma = (i: number): HTMLElement => svg('forma', `<g fill="currentColor">${FORMAS[i] ?? ''}</g>`);
