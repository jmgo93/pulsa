/** Asistente para crear preguntas con una IA de fuera: construye el prompt paso a paso y recoge la respuesta. */
import { MAX_DATOS, MAX_EVITAR, MAX_NUMEROS, MAX_OPCIONES, MAX_TEMA, PEDIDO, creaPrompt, leePedido, paraPartida } from '../dominio/ia.ts';
import type { Nivel, Pedido, Publico, Tono } from '../dominio/ia.ts';
import type { Pregunta } from '../dominio/tipos.ts';
import { esObjeto } from '../dominio/validar.ts';
import { h, pon } from '../web/dom.ts';
import { baja, botonCopiar } from '../web/piezas.ts';

const GUARDADO = 'pulsa.pedido';
const PASOS = ['Tema', 'Quién juega', 'Cuántas', 'Prompt', 'Respuesta'] as const;
const IDEAS = ['Cultura general', 'Nuestra familia', 'Cine y series', 'Música', 'Deporte', 'Historia', 'Viajes', 'Animales', 'Comida', 'Nuestra ciudad', 'Un libro', 'Apuntes de clase'] as const;
/** Temas de los que una IA no sabe nada si no se lo cuentan. */
const PRIVADAS: readonly string[] = ['Nuestra familia', 'Apuntes de clase'];
const PUBLICOS: Readonly<Record<Publico, string>> = { peques: 'Peques', familia: 'Toda la familia', jovenes: 'Adolescentes', adultos: 'Adultos', expertos: 'Expertos en el tema' };
const NIVELES: Readonly<Record<Nivel, string>> = { facil: 'Fáciles', mezcla: 'De fácil a difícil', dificil: 'Difíciles' };
const TONOS: Readonly<Record<Tono, string>> = { curioso: 'Curioso', divertido: 'Divertido', clasico: 'Concurso clásico' };
const TANDAS: readonly { readonly rotulo: string; readonly n: { readonly opciones: number; readonly numeros: number } }[] = [
  { rotulo: 'Para probar', n: { opciones: PEDIDO.opciones, numeros: PEDIDO.numeros } },
  { rotulo: 'Partida de 5 min', n: paraPartida('corta') },
  { rotulo: 'Partida de 15 min', n: paraPartida('media') },
  { rotulo: 'Partida de 30 min', n: paraPartida('larga') },
];
const MUCHAS = 40;

type Guardado = { readonly pedido: Pedido; readonly paso: number };
/** Al ir a ChatGPT y volver, el móvil puede haber cerrado la página: se retoma donde estaba. */
const lee = (): Guardado => {
  try {
    const x = JSON.parse(localStorage.getItem(GUARDADO) ?? 'null') as unknown;
    return esObjeto(x) ? { pedido: leePedido(x.pedido), paso: typeof x.paso === 'number' && Number.isInteger(x.paso) && x.paso >= 0 && x.paso < PASOS.length ? x.paso : 0 } : { pedido: PEDIDO, paso: 0 };
  } catch { return { pedido: PEDIDO, paso: 0 }; }
};

export type Asistente = { readonly nodo: HTMLElement; readonly pinta: () => void; readonly alPaso: (n: number) => void };
export const creaAsistente = (o: { readonly lista: () => readonly Pregunta[]; readonly cargador: HTMLElement }): Asistente => {
  let { pedido, paso } = lee();
  let sinRepetir = true;
  let datosAbiertos = pedido.datos !== '';
  const nodo = h('section.asistente');
  const guarda = (): void => { try { localStorage.setItem(GUARDADO, JSON.stringify({ pedido, paso })); } catch { /* sin sitio: solo se pierde el recuerdo */ } };
  const cambia = (x: Partial<Pedido>): void => { pedido = { ...pedido, ...x }; guarda(); };
  const total = (): number => pedido.opciones + pedido.numeros;

  const fichas = <K extends string>(titulo: string, pares: Readonly<Record<K, string>>, actual: K, f: (k: K) => void): HTMLElement =>
    h('fieldset', {}, h('legend', {}, titulo), h('div.fichitas', {}, ...(Object.keys(pares) as K[]).map((k) => h(`button.fichita${k === actual ? '.si' : ''}`, { type: 'button', 'aria-pressed': String(k === actual), click: () => { f(k); pinta(); } }, pares[k]))));
  const casilla = (id: string, rotulo: string, si: boolean, f: (x: boolean) => void): HTMLElement => h('label.casilla', {}, h('input', { type: 'checkbox', id, checked: si, change: (e) => f((e.target as HTMLInputElement).checked) }), rotulo);
  const texto = (id: string, rotulo: string, ejemplo: string, k: 'tema' | 'datos' | 'evitar', max: number, rows: number): HTMLTextAreaElement => {
    const t = h('textarea', { id, rows, maxlength: max, placeholder: ejemplo, 'aria-label': rotulo, input: () => { cambia({ [k]: t.value }); siguiente.disabled = !puede(); } }) as HTMLTextAreaElement;
    t.value = pedido[k];
    return t;
  };
  /** Sin tema ni datos, la IA haría lo que quisiera. */
  const puede = (): boolean => (paso === 0 ? pedido.tema.trim() !== '' || pedido.datos.trim() !== '' : paso === 2 ? total() > 0 : true);

  const pTema = (): readonly (HTMLElement | null)[] => {
    const t = texto('ia-tema', 'Tema', 'Por ejemplo: el pueblo de los abuelos, Harry Potter, el Mundial de 2010…', 'tema', MAX_TEMA, 3);
    const suma = (x: string): void => {
      const ya = t.value.trim();
      if (ya.toLowerCase().includes(x.toLowerCase())) return t.focus();
      cambia({ tema: (ya ? `${ya}, ${x.charAt(0).toLowerCase()}${x.slice(1)}` : x).slice(0, MAX_TEMA) });
      if (PRIVADAS.includes(x)) datosAbiertos = true;
      pinta();
    };
    return [
      h('h2', {}, '¿De qué van las preguntas?'), t,
      h('div.fichitas', { 'aria-label': 'Ideas' }, ...IDEAS.map((x) => h('button.fichita', { type: 'button', click: () => suma(x) }, x))),
      h('details', { open: datosAbiertos, toggle: (e) => { datosAbiertos = (e.target as HTMLDetailsElement).open; } }, h('summary', {}, 'Contarle cosas que solo sabéis vosotros'),
        texto('ia-datos', 'Datos', 'Nombres, fechas, anécdotas, apuntes… Una cosa por línea.\nLa abuela nació en Cádiz en 1948.\nEl perro se llama Trufa.', 'datos', MAX_DATOS, 7),
        casilla('ia-solo', 'Usar solo estos datos, sin añadir nada', pedido.soloDatos, (soloDatos) => cambia({ soloDatos })),
        h('p.vacio', {}, 'Esto va dentro del prompt. No pongas nada que no quieras compartir con la IA.')),
    ];
  };
  const pPublico = (): readonly (HTMLElement | null)[] => [
    h('h2', {}, '¿Quién va a jugar?'),
    fichas('Personas', PUBLICOS, pedido.publico, (publico) => cambia({ publico })),
    fichas('Dificultad', NIVELES, pedido.nivel, (nivel) => cambia({ nivel })),
    fichas('Tono', TONOS, pedido.tono, (tono) => cambia({ tono })),
    h('fieldset', {}, h('legend', {}, 'Algo que evitar (opcional)'), texto('ia-evitar', 'Algo que evitar', 'Política, spoilers, preguntas de fechas…', 'evitar', MAX_EVITAR, 2)),
  ];
  const elige = h('div.fichitas');
  const tandas = (): void => pon(elige, ...TANDAS.map((t) => { const si = t.n.opciones === pedido.opciones && t.n.numeros === pedido.numeros; return h(`button.fichita${si ? '.si' : ''}`, { type: 'button', 'aria-pressed': String(si), click: () => { cambia(t.n); pinta(); } }, `${t.rotulo} · ${t.n.opciones + t.n.numeros}`); }));
  const pCuantas = (): readonly (HTMLElement | null)[] => {
    const aviso = h('p.vacio', { role: 'status' });
    const di = (): void => { aviso.textContent = total() === 0 ? 'Pon al menos una.' : total() >= MUCHAS ? `Son ${total()}. En listas tan largas las IA fallan más: suele salir mejor pedir 20 o 30 y repetir.` : ''; siguiente.disabled = !puede(); };
    const barra = (id: string, rotulo: string, k: 'opciones' | 'numeros', max: number): HTMLElement => {
      const b = h('b', {}, String(pedido[k]));
      return h('label.barra', { for: id }, h('span', {}, rotulo), b, h('input', { type: 'range', id, min: 0, max, step: 1, value: pedido[k], input: (e) => { cambia({ [k]: Number((e.target as HTMLInputElement).value) }); b.textContent = String(pedido[k]); di(); tandas(); } }));
    };
    const ya = o.lista().length;
    di();
    tandas();
    return [
      h('h2', {}, '¿Cuántas quieres?'),
      elige,
      barra('ia-opciones', 'De cuatro respuestas', 'opciones', MAX_OPCIONES),
      barra('ia-numeros', 'De número, para «Aproxímate»', 'numeros', MAX_NUMEROS),
      aviso,
      casilla('ia-explicacion', 'Con una explicación para leer al final', pedido.explicacion, (explicacion) => cambia({ explicacion })),
      casilla('ia-fotos', 'Que algunas lleven foto (la app las busca en la Wikipedia)', pedido.fotos, (fotos) => cambia({ fotos })),
      ya ? casilla('ia-repetir', ya === 1 ? 'Decirle que no repita la que ya tengo' : `Decirle que no repita las ${ya} que ya tengo`, sinRepetir, (x) => { sinRepetir = x; }) : null,
    ];
  };
  const pPrompt = (): readonly (HTMLElement | null)[] => {
    const t = h('textarea.prompt', { id: 'ia-prompt', rows: 14, 'aria-label': 'Prompt', spellcheck: 'false' }) as HTMLTextAreaElement;
    t.value = creaPrompt(pedido, sinRepetir ? o.lista().map((p) => p.texto) : []);
    const fuera = (rotulo: string, href: string): HTMLElement => h('a.lado', { href, target: '_blank', rel: 'noopener noreferrer' }, rotulo);
    const comparte = typeof navigator.share === 'function' ? h('button.lado', { type: 'button', click: () => { navigator.share({ text: t.value }).catch(() => undefined); } }, 'Compartir') : null;
    return [
      h('h2', {}, 'Tu prompt está listo'),
      h('ol.receta', {}, h('li', {}, 'Cópialo. Si quieres, retócalo antes.'), h('li', {}, 'Pégalo en ChatGPT, Gemini o la IA que uses, y envíalo.'), h('li', {}, 'Cuando conteste, copia el bloque de código entero y vuelve aquí.')),
      t,
      h('div.acciones', {}, botonCopiar('Copiar el prompt', '.principal', () => t.value), h('button.lado', { type: 'button', click: () => baja('prompt-pulsa.txt', t.value, 'text/plain;charset=utf-8') }, 'Descargar'), comparte),
      h('div.acciones', {}, fuera('Abrir ChatGPT', 'https://chatgpt.com/'), fuera('Abrir Gemini', 'https://gemini.google.com/app')),
    ];
  };
  const pRespuesta = (): readonly (HTMLElement | null)[] => [h('h2', {}, 'Trae la respuesta'), o.cargador];

  const siguiente = h('button.principal', { type: 'button', id: 'ia-sigue', click: () => alPaso(paso + 1) }) as HTMLButtonElement;
  const alPaso = (n: number): void => { paso = Math.min(PASOS.length - 1, Math.max(0, n)); guarda(); pinta(); window.scrollTo(0, 0); };
  const pinta = (): void => {
    siguiente.textContent = paso === 3 ? 'Ya tengo la respuesta' : 'Siguiente';
    siguiente.disabled = !puede();
    pon(nodo,
      h('ol.pasos', { 'aria-label': 'Pasos' }, ...PASOS.map((p, i) => h('li', {}, h(`button${i === paso ? '.si' : i < paso ? '.hecho' : ''}`, { type: 'button', 'aria-label': `Paso ${i + 1} de ${PASOS.length}: ${p}`, ...(i === paso ? { 'aria-current': 'step' } : {}), disabled: i > paso && !puede(), click: () => alPaso(i) }, h('b', {}, String(i + 1)), h('span', {}, p))))),
      ...([pTema, pPublico, pCuantas, pPrompt, pRespuesta][paso] ?? pTema)(),
      h('div.acciones.marcha', {}, paso > 0 ? h('button.lado', { type: 'button', click: () => alPaso(paso - 1) }, 'Atrás') : null, paso < PASOS.length - 1 ? siguiente : null));
  };
  return { nodo, pinta, alPaso };
};
