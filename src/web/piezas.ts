import { h } from './dom.ts';

export const baja = (nombre: string, texto: string, tipo: string): void => {
  const url = URL.createObjectURL(new Blob([texto], { type: tipo }));
  const a = h('a', { href: url, download: nombre }) as HTMLAnchorElement;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** `navigator.clipboard` no existe sin https: entonces se copia a la antigua, seleccionando un texto. */
export const copia = async (texto: string): Promise<boolean> => {
  try { await navigator.clipboard.writeText(texto); return true; } catch { /* sin permiso o sin https */ }
  const t = h('textarea', { readonly: true, 'aria-hidden': 'true', style: 'position:fixed;top:0;left:0;opacity:0;font-size:16px;-webkit-user-select:text;user-select:text' }) as HTMLTextAreaElement;
  t.value = texto;
  document.body.appendChild(t);
  t.select();
  t.setSelectionRange(0, texto.length);
  let si = false;
  try { si = document.execCommand('copy'); } catch { si = false; }
  t.remove();
  return si;
};

/** Botón que copia y lo dice en el propio botón. */
export const botonCopiar = (rotulo: string, clase: string, texto: () => string, luego: (si: boolean) => void = () => undefined): HTMLButtonElement => {
  const b = h(`button${clase}`, { type: 'button', click: () => void copia(texto()).then((si) => { b.textContent = si ? 'Copiado' : 'No se ha podido copiar'; setTimeout(() => { b.textContent = rotulo; }, 2200); luego(si); }) }, rotulo) as HTMLButtonElement;
  return b;
};
