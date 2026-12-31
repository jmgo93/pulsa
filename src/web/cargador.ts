/** Pegar o abrir el JSON de una IA, repasarlo pregunta a pregunta y quedarse con las que valen. Lo usan el editor y el móvil. */
import { leeRespuesta, promptArreglo } from '../dominio/ia.ts';
import type { Leida, PorBuscar } from '../dominio/ia.ts';
import type { Pregunta } from '../dominio/tipos.ts';
import { h, pon } from './dom.ts';
import { botonCopiar } from './piezas.ts';
import { T } from './textos.ts';
import { fotosDe, reintenta } from './wikimedia.ts';

const C = T.cargador;
export type Cargador = { readonly nodo: HTMLElement; readonly mete: (texto: string) => void; readonly limpia: () => void };

export const creaCargador = (o: {
  readonly origen: string;
  /** Las que ya hay, para no repetirlas. */
  readonly ya: () => readonly Pregunta[];
  readonly rotulo: (n: number) => string;
  /** Lo que se enseña al acabar. Si devuelve un texto, es el motivo del fallo, y no se pierde lo pegado. */
  readonly acepta: (ps: readonly Pregunta[], di: (t: string) => void) => Promise<readonly HTMLElement[] | string>;
}): Cargador => {
  let leida: Leida = { buenas: [], porBuscar: [], malas: [], repetidas: 0, cortada: false };
  let fuera = new Set<string>();
  let espera: ReturnType<typeof setTimeout> | null = null;
  const resultado = h('div.resultado-carga');
  const estado = h('p.lectura', { role: 'status' });
  const caja = h('textarea', { id: 'pegado', rows: 5, placeholder: C.ejemplo, 'aria-label': C.pega, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', input: () => { if (espera) clearTimeout(espera); espera = setTimeout(revisa, 250); } }) as HTMLTextAreaElement;
  const fichero = h('input', { type: 'file', id: 'archivo-json', accept: '.json,.txt,application/json,text/plain', change: () => { const f = fichero.files?.[0]; if (f) f.text().then(mete, () => { estado.textContent = C.ilegible; }); fichero.value = ''; } }) as HTMLInputElement;
  const pegar = 'clipboard' in navigator && typeof navigator.clipboard.readText === 'function'
    ? h('button.lado', { type: 'button', click: () => { navigator.clipboard.readText().then((t) => { if (t.trim()) mete(t); else caja.focus(); }, () => caja.focus()); } }, C.pegar) : null;

  const elegidas = (): readonly Pregunta[] => leida.buenas.filter((p) => !fuera.has(p.id));
  const confirma = h('button.principal', { type: 'button', click: () => void acaba() }) as HTMLButtonElement;
  const cuenta = (): void => { const n = elegidas().length; confirma.textContent = o.rotulo(n); confirma.disabled = n === 0; };
  const acaba = async (): Promise<void> => {
    const ps = elegidas();
    if (ps.length === 0) return;
    confirma.disabled = true;
    const fin = await o.acepta(ps, (t) => { estado.textContent = t; });
    if (typeof fin === 'string') { estado.textContent = fin; confirma.disabled = false; return; }
    limpia();
    pon(resultado, h('div.cargadas', {}, ...fin));
  };

  const fila = (p: Pregunta): HTMLElement => h('li', {}, h('label', {},
    h('input', { type: 'checkbox', checked: !fuera.has(p.id), change: (e) => { if ((e.target as HTMLInputElement).checked) fuera.delete(p.id); else fuera.add(p.id); cuenta(); } }),
    h('span', {}, p.imagen ? h('img', { src: p.imagen, alt: '', referrerpolicy: 'no-referrer', error: reintenta(() => undefined) }) : null, h('b', {}, p.texto),
      h('span.buena', {}, p.numero ? T.cifra(p.numero.valor, p.numero.unidad) : (p.opciones[0] ?? '')),
      p.numero ? null : h('span.falsas', {}, p.opciones.slice(1).join(' · ')),
      p.explicacion ? h('span.porque', {}, p.explicacion) : null)));

  const revisa = (): void => {
    if (espera) clearTimeout(espera);
    espera = null;
    fuera = new Set();
    if (caja.value.trim() === '') { estado.textContent = ''; pon(resultado); return; }
    leida = leeRespuesta(caja.value, { nombre: o.origen, propia: true }, o.ya());
    if (leida.porBuscar.length) return void busca(leida);
    pinta();
  };
  /** Primero las fotos: sin ellas, «¿Qué monumento es este?» no se puede ni repasar. */
  let vuelta = 0;
  const busca = async (l: Leida): Promise<void> => {
    const mia = ++vuelta;
    pon(resultado);
    estado.textContent = C.buscando(l.porBuscar.length);
    const fotos = await fotosDe(l.porBuscar.map((x) => x.articulo)).catch(() => null);
    if (mia !== vuelta || leida !== l) return;
    const foto = (x: PorBuscar): ReturnType<ReadonlyMap<string, { url: string; credito: string }>['get']> => fotos?.get(x.articulo);
    leida = {
      ...l, porBuscar: [],
      buenas: [...l.buenas, ...l.porBuscar.flatMap((x) => { const f = foto(x); return f ? [{ ...x.pregunta, imagen: f.url, credito: f.credito.slice(0, 120) }] : []; })],
      malas: [...l.malas, ...l.porBuscar.filter((x) => !foto(x)).map((x) => ({ motivo: fotos ? C.sinFoto(x.articulo) : C.sinRed, crudo: x.crudo }))],
    };
    pinta();
  };
  const pinta = (): void => {
    const { buenas, malas, repetidas, cortada } = leida;
    estado.textContent = [buenas.length ? C.leidas(buenas.length) : malas.length ? C.ninguna : repetidas ? '' : C.nada, repetidas ? C.repetidas(repetidas) : ''].filter((x) => x).join(' ');
    pon(resultado,
      buenas.length ? h('ul.repaso', {}, ...buenas.map(fila)) : null,
      malas.length || cortada ? h('div.fallos', {},
        malas.length ? h('p', {}, C.malas(malas.length)) : null,
        malas.length ? h('ul', {}, ...malas.slice(0, 5).map((m) => h('li', {}, m.motivo)), malas.length > 5 ? h('li', {}, C.masMalas(malas.length - 5)) : null) : null,
        cortada ? h('p', {}, C.cortada) : null,
        botonCopiar(C.arreglo, '.lado', () => promptArreglo(malas, cortada))) : null,
      buenas.length ? confirma : null);
    cuenta();
  };
  const limpia = (): void => { caja.value = ''; revisa(); };
  const mete = (t: string): void => { caja.value = t; revisa(); };

  return { mete, limpia, nodo: h('div.cargador', {}, h('p', {}, C.pega), caja, h('div.acciones-carga', {}, pegar, h('label.lado', { for: 'archivo-json' }, C.archivo, fichero)), estado, resultado) };
};
