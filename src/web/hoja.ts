import { h, pon } from './dom.ts';

type Hoja = { readonly nodo: HTMLElement; readonly abre: () => void; readonly cierra: () => void; readonly cuerpo: (titulo: string, ...dentro: readonly (HTMLElement | null)[]) => void };
/** Panel que sale desde abajo, con su título y su botón de cerrar. Va aparte de la página: repintarla no lo cierra. */
export const creaHoja = (nombre: string): Hoja => {
  const nodo = h('div.hoja-guia', { role: 'dialog', 'aria-modal': 'true', 'aria-label': nombre, click: (e) => { if (e.target === nodo) cierra(); } });
  const tecla = (e: KeyboardEvent): void => { if (e.key === 'Escape') cierra(); };
  const cierra = (): void => { nodo.remove(); document.removeEventListener('keydown', tecla); };
  return {
    nodo, cierra,
    abre: () => { document.body.appendChild(nodo); document.addEventListener('keydown', tecla); },
    cuerpo: (titulo, ...dentro) => pon(nodo, h('div.panel-guia', {}, h('div.tira', {}, h('h2', {}, titulo), h('button.lado', { type: 'button', click: cierra }, 'Cerrar')), ...dentro)),
  };
};
