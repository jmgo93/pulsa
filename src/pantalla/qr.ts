import qrcode from 'qrcode-generator';
import { h } from '../web/dom.ts';

export const qr = (texto: string): HTMLElement => {
  const q = qrcode(0, 'M');
  q.addData(texto);
  q.make();
  const n = q.getModuleCount();
  let d = '';
  for (let f = 0; f < n; f++) for (let c = 0; c < n; c++) if (q.isDark(f, c)) d += `M${c + 4} ${f + 4}h1v1h-1z`;
  const e = h('div.qr', { role: 'img', 'aria-label': texto });
  e.innerHTML = `<svg viewBox="0 0 ${n + 8} ${n + 8}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n + 8}v${n + 8}H0z"/><path fill="#10282b" d="${d}"/></svg>`;
  return e;
};
