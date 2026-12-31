/** Editor de preguntas propias. En casa guarda en el servidor; en la web, en este navegador. */
import { PLANTILLA, escribeCsv, leeCsv } from '../dominio/csv.ts';
import type { Pregunta } from '../dominio/tipos.ts';
import { MAX_IMAGEN, enLimpio, huella, leeEpoca, leePregunta, leePreguntas } from '../dominio/validar.ts';
import { creaCargador } from '../web/cargador.ts';
import { LETRAS, forma, h, pon } from '../web/dom.ts';
import { baja } from '../web/piezas.ts';
import { T } from '../web/textos.ts';
import { buscaFotos, reintenta } from '../web/wikimedia.ts';
import { creaAsistente } from './asistente.ts';

export type Archivo = { readonly lee: () => Promise<unknown>; readonly guarda: (x: unknown) => Promise<void>; readonly volver: string; readonly rotuloVolver?: string; /** Cómo llegan estas preguntas a la partida. */ readonly comoJugar: string };

const ORIGEN = { nombre: 'editor', propia: true };


/** Encoge la foto en el propio navegador: del móvil salen de varios megas. */
const reduce = async (f: File): Promise<string> => {
  const url = URL.createObjectURL(f);
  try {
    const img = new Image();
    await new Promise((si, no) => { img.onload = si; img.onerror = no; img.src = url; });
    for (const lado of [1280, 960, 640]) {
      const k = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const d = c.getContext('2d');
      if (!d) break;
      d.fillStyle = '#fff';
      d.fillRect(0, 0, c.width, c.height);
      d.drawImage(img, 0, 0, c.width, c.height);
      const r = c.toDataURL('image/jpeg', 0.82);
      if (r.length <= MAX_IMAGEN) return r;
    }
    throw new Error('pesa demasiado');
  } finally { URL.revokeObjectURL(url); }
};

export const arrancaEditor = async (archivo: Archivo): Promise<void> => {
  const app = document.getElementById('app') as HTMLElement;
  let lista: readonly Pregunta[] = [];
  /** Las del archivo que no valen. Se vuelven a escribir tal cual: borrarlas sería perder trabajo de alguien. */
  let malas: readonly unknown[] = [];
  let legible = true;
  /** Posición de la que se está cambiando; -1 es una nueva. */
  let editando = -1;
  let tipo: 'opciones' | 'numero' = 'opciones';
  let imagen: string | null = null;
  let credito = '';

  const aviso = h('p.aviso', { role: 'status' });
  const di = (t: string, mal = false): void => { aviso.textContent = t; aviso.className = `aviso${mal ? ' mal' : ''}`; };
  const guarda = async (nueva: readonly Pregunta[], hecho: string): Promise<boolean> => {
    if (!legible) { di('Recarga la página antes de guardar: no se han podido leer las que ya tenías, y se perderían.', true); return false; }
    try { await archivo.guarda([...nueva.map(enLimpio), ...malas]); lista = nueva; di(hecho); return true; } catch (e) { di(`No se ha podido guardar. ${e instanceof Error && /quota/i.test(e.name + e.message) ? 'Este navegador no tiene más sitio: usa menos imágenes o descarga una copia.' : 'Comprueba que el juego sigue abierto.'}`, true); return false; }
  };

  const campo = (id: string, rotulo: string, at: Record<string, string | number | boolean> = {}): HTMLInputElement => h('input', { id, 'aria-label': rotulo, placeholder: rotulo, autocomplete: 'off', type: 'text', ...at, input: () => previa() }) as HTMLInputElement;
  const texto = h('textarea', { id: 'texto', maxlength: 200, rows: 2, placeholder: 'Escribe la pregunta', 'aria-label': 'Pregunta', input: () => previa() }) as HTMLTextAreaElement;
  const respuestas = ['Respuesta buena', 'Respuesta falsa', 'Otra falsa', 'Y otra falsa'].map((r, i) => campo(`r${i}`, r, { maxlength: 60 }));
  const numero = campo('numero', 'Número exacto', { inputmode: 'numeric', maxlength: 15 });
  const unidad = campo('unidad', 'Unidad (metros, kilos, año…)', { maxlength: 20 });
  const tema = campo('tema', 'Tema', { maxlength: 30, list: 'temas' });
  const anio = campo('anio', 'Año, si es de una época (1994 o 1971-1980)', { maxlength: 12 });
  const dificultad = h('select', { id: 'dificultad', 'aria-label': 'Dificultad' }, ...['Muy fácil', 'Fácil', 'Media', 'Difícil', 'Muy difícil'].map((d, i) => h('option', { value: i + 1 }, d))) as HTMLSelectElement;
  const peques = h('input', { type: 'checkbox', id: 'peques' }) as HTMLInputElement;
  const aclara = h('input', { type: 'checkbox', id: 'aclara', change: () => previa() }) as HTMLInputElement;
  const explicacion = h('textarea', { id: 'explicacion', maxlength: 300, rows: 2, placeholder: 'Explicación que se lee al final (opcional)', 'aria-label': 'Explicación' }) as HTMLTextAreaElement;
  const fichero = h('input', { type: 'file', accept: 'image/*', id: 'imagen', change: () => { const f = fichero.files?.[0]; if (f) reduce(f).then((x) => { imagen = x; credito = ''; previa(); }, () => di('Esa imagen no se puede usar.', true)); fichero.value = ''; } }) as HTMLInputElement;

  /* ---------- Una foto de internet ---------- */
  const fotos = h('div.hallazgos');
  /** Si se busca otra cosa antes de que llegue lo anterior, lo anterior ya no cuenta. */
  let busqueda = 0;
  const pide = h('input', { id: 'busca-foto', type: 'text', maxlength: 600, placeholder: 'Busca una foto libre o pega su dirección', 'aria-label': 'Buscar una foto', autocomplete: 'off', keydown: (e) => { if ((e as KeyboardEvent).key === 'Enter') { e.preventDefault(); void encuentra(); } } }) as HTMLInputElement;
  const pone = (url: string, de: string): void => { busqueda += 1; imagen = url; credito = de; pon(fotos); pide.value = ''; previa(); };
  const encuentra = async (): Promise<void> => {
    const t = pide.value.trim();
    if (t === '') return pide.focus();
    if (/^https?:/i.test(t)) return /^https:/i.test(t) ? pone(t, '') : di('La dirección de la foto tiene que empezar por https://', true);
    pon(fotos, h('p.vacio', {}, 'Buscando…'));
    const mia = ++busqueda;
    const hay = await buscaFotos(t).catch(() => null);
    if (mia !== busqueda) return;
    pon(fotos, ...(hay?.length ? [...hay.map((f) => { const b = h('button', { type: 'button', 'aria-label': `Usar esta foto. ${f.credito}`, click: () => pone(f.url, f.credito) }, h('img', { src: f.mini, alt: '', error: reintenta(() => b.remove()) })); return b; }), h('p.vacio', {}, 'Son de Wikimedia Commons y de uso libre. El autor sale en la tele al decir la respuesta.')]
      : [h('p.vacio', {}, hay ? 'No encuentro ninguna. Prueba con otras palabras.' : 'El buscador de Wikimedia no contesta. Prueba dentro de un momento o comprueba la conexión.')]));
  };

  const borrador = (): unknown => ({
    texto: texto.value, tema: tema.value || 'De la casa', dificultad: Number(dificultad.value), edadMinima: peques.checked ? 0 : 9, explicacion: explicacion.value, ...(anio.value.trim() ? { anio: anio.value } : {}), ...(imagen ? { imagen, credito, aclara: aclara.checked } : {}),
    ...(tipo === 'numero' ? { numero: numero.value.replace(/[.\s]/g, '') === '' ? NaN : Number(numero.value.replace(/[.\s]/g, '')), unidad: unidad.value } : { opciones: respuestas.map((r) => r.value) }),
  });

  const tele = h('div.tele', { 'aria-label': 'Así se verá en la tele' });
  const opcionales = h('div.opcionales');
  const previa = (): void => {
    pon(tele, h('h3', {}, texto.value || 'Tu pregunta'), h('div.escena', {}, imagen ? h('img', { src: imagen, alt: '', referrerpolicy: 'no-referrer', class: aclara.checked ? 'borrosa' : '', error: () => di('Esa foto no se puede ver. Prueba con otra.', true) }) : null,
      tipo === 'numero' ? h('p.exacto', {}, numero.value ? T.cifra(Number(numero.value.replace(/[.\s]/g, '')) || 0, unidad.value.trim()) : '¿…?') : h('ol', {}, ...respuestas.map((r, i) => h(`li.o${i}`, {}, forma(i), h('b', {}, LETRAS[i] ?? ''), h('span', {}, r.value || '…'))))));
    pon(opcionales, imagen ? h('label.casilla', {}, aclara, 'Empieza borrosa y se va aclarando') : null, imagen ? h('button.lado', { type: 'button', click: () => { imagen = null; credito = ''; previa(); } }, 'Quitar imagen') : null, imagen && credito ? h('p.vacio', {}, `Foto: ${credito}`) : null);
  };

  const carga = (p: Pregunta | null, i: number): void => {
    editando = i;
    tipo = p?.numero ? 'numero' : 'opciones';
    imagen = p?.imagen ?? null;
    credito = p?.credito ?? '';
    anio.value = p?.epoca ? (p.epoca[0] === p.epoca[1] ? String(p.epoca[0]) : p.epoca.join('-')) : '';
    texto.value = p?.texto ?? '';
    respuestas.forEach((r, k) => { r.value = p?.opciones[k] ?? ''; });
    numero.value = p?.numero ? String(p.numero.valor) : '';
    unidad.value = p?.numero?.unidad ?? '';
    tema.value = p?.tema ?? tema.value;
    dificultad.value = String(p?.dificultad ?? 2);
    peques.checked = p ? p.edadMinima <= 8 : true;
    aclara.checked = p?.aclara ?? false;
    explicacion.value = p?.explicacion ?? '';
    pinta();
    if (p) texto.focus();
  };

  const envia = async (e: Event): Promise<void> => {
    e.preventDefault();
    const p = leePregunta(borrador(), ORIGEN);
    if (typeof p === 'string') return di(`Falta algo: ${p}.`, true);
    if (anio.value.trim() && !leeEpoca(anio.value)) return di('Ese año no lo entiendo. Escribe 1994, o 1971-1980.', true);
    if (lista.some((q, i) => huella(q) === huella(p) && i !== editando)) return di('Esa pregunta ya está en la lista.', true);
    if (await guarda(editando < 0 ? [...lista, p] : lista.map((q, i) => (i === editando ? p : q)), 'Pregunta guardada. Saldrá en la próxima partida.')) { carga(null, -1); texto.focus(); }
  };

  /* ---------- Las tres vistas: la lista, el asistente y pegar un JSON ---------- */
  type Seccion = 'lista' | 'ia' | 'json';
  const deUrl = (): Seccion => (location.hash === '#ia' ? 'ia' : location.hash === '#json' ? 'json' : 'lista');
  let seccion = deUrl();
  const ve = (x: Seccion): void => { if (deUrl() !== x) location.hash = x === 'lista' ? '' : x; seccion = x; pinta(); window.scrollTo(0, 0); };
  window.addEventListener('hashchange', () => { if (deUrl() !== seccion) { seccion = deUrl(); pinta(); } });

  const cuantas = (n: number): string => (n === 1 ? '1 pregunta' : `${n} preguntas`);
  const cargador = creaCargador({
    origen: 'editor', ya: () => lista, rotulo: (n) => `Añadir ${cuantas(n)}`,
    acepta: async (ps) => {
      if (!(await guarda([...lista, ...ps], ''))) return aviso.textContent ?? '';
      rotula();
      return [h('p', {}, h('b', {}, `${n1(ps.length)} a tus preguntas.`), ` ${archivo.comoJugar}`), h('div.fila', {}, h('button.lado', { type: 'button', click: () => { cargador.limpia(); ve('lista'); app.querySelector('.tira')?.scrollIntoView(); } }, 'Ver mis preguntas'), h('button.lado', { type: 'button', click: () => { cargador.limpia(); asistente.alPaso(0); ve('ia'); } }, 'Pedir más a la IA'))];
    },
  });
  const n1 = (n: number): string => (n === 1 ? '1 añadida' : `${n} añadidas`);
  const asistente = creaAsistente({ lista: () => lista, cargador: cargador.nodo });

  const importa = async (f: File): Promise<void> => {
    let t: string;
    try { t = await f.text(); } catch { return di('Ese archivo no se puede leer.', true); }
    /* Un JSON se repasa antes de añadirlo; una hoja de cálculo ya la ha repasado quien la ha escrito. */
    if (!/\.csv$/i.test(f.name) && /[{[]/.test(t.trim().charAt(0))) { ve('json'); return cargador.mete(t); }
    const r = leeCsv(t, 'editor');
    const ya = new Set(lista.map(huella));
    const nuevas = r.buenas.filter((p) => !ya.has(huella(p)));
    if (nuevas.length > 0 && !(await guarda([...lista, ...nuevas], ''))) return;
    pinta();
    di(`${nuevas.length === 1 ? '1 pregunta añadida' : `${nuevas.length} preguntas añadidas`}${r.buenas.length > nuevas.length ? `, ${r.buenas.length - nuevas.length} ya en la lista` : ''}.${r.errores.length ? ` ${r.errores.length} con problemas: ${r.errores.slice(0, 6).join(' · ')}` : ''}`, r.errores.length > 0);
  };
  const subida = h('input', { type: 'file', accept: '.csv,.json,.txt', id: 'subida', change: () => { const f = subida.files?.[0]; if (f) void importa(f); subida.value = ''; } }) as HTMLInputElement;

  const pestana = (t: typeof tipo, rotulo: string): HTMLElement => h(`button.fichita${tipo === t ? '.si' : ''}`, { type: 'button', 'aria-pressed': String(tipo === t), click: () => { tipo = t; pinta(); } }, rotulo);
  const boton = (rotulo: string, f: () => void): HTMLElement => h('button.lado', { type: 'button', click: f }, rotulo);
  const nav = h('nav');
  const rotula = (): void => pon(nav, ...([['lista', 'Mis preguntas'], ['ia', 'Crear con IA'], ['json', 'Cargar JSON']] as const).map(([k, t]) => h(`button${k === seccion ? '.si' : ''}`, { type: 'button', ...(k === seccion ? { 'aria-current': 'page' } : {}), click: () => ve(k) }, t)));
  const pinta = (): void => {
    rotula();
    const cabeza = h('header', {}, h('h1', {}, 'Preguntas'), h('a.lado', { href: archivo.volver }, archivo.rotuloVolver ?? 'Volver al juego'));
    if (seccion === 'ia') { asistente.pinta(); return pon(app, cabeza, nav, asistente.nodo); }
    if (seccion === 'json') return pon(app, cabeza, nav, h('section.asistente', {}, h('h2', {}, 'Cargar preguntas en JSON'), cargador.nodo));
    const temas = [...new Set(lista.map((p) => p.tema))];
    pon(app,
      cabeza, nav,
      h('main', {},
        h('form', { submit: (e) => void envia(e) },
          h('h2', {}, editando < 0 ? 'Nueva pregunta' : 'Cambiar pregunta'),
          h('div.fichitas', {}, pestana('opciones', 'Cuatro respuestas'), pestana('numero', 'Un número (Aproxímate)')),
          texto,
          ...(tipo === 'numero' ? [h('div.dos', {}, numero, unidad)] : [h('div.dos.respuestas', {}, ...respuestas)]),
          h('div.dos', {}, tema, dificultad), anio, h('datalist', { id: 'temas' }, ...temas.map((t) => h('option', { value: t }))),
          explicacion,
          h('label.casilla', {}, peques, 'Vale para peques'),
          h('div.dos.foto', {}, h('label.lado', { for: 'imagen' }, 'Poner una imagen', fichero), opcionales),
          h('div.buscafoto', {}, pide, boton('Buscar', () => void encuentra())), fotos,
          h('div.acciones', {}, h('button.principal', { type: 'submit' }, editando < 0 ? 'Guardar' : 'Guardar cambios'), editando < 0 ? null : boton('Cancelar', () => { di(''); carga(null, -1); })),
          aviso),
        h('section', {}, h('h2', {}, 'En la tele'), tele,
          h('div.tira', {}, h('h2', {}, `Guardadas: ${lista.length}`), h('label.lado', { for: 'subida' }, 'Importar CSV o JSON', subida)),
          h('div.acciones', {}, boton('Plantilla CSV', () => baja('plantilla-pulsa.csv', PLANTILLA, 'text/csv')), lista.length ? boton('Descargar CSV', () => baja('mis-preguntas.csv', escribeCsv(lista), 'text/csv')) : null, lista.length ? boton('Descargar JSON', () => baja('mis-preguntas.json', JSON.stringify(lista.map(enLimpio), null, 1), 'application/json')) : null),
          lista.length === 0 ? h('p.vacio', {}, 'Escribe la primera, créalas con una IA o importa una hoja de cálculo con la plantilla. En la sala podrás elegir si salen solo estas o mezcladas con las del juego.') : h('ul.lista', {}, ...lista.map((p, i) => h('li', {},
            p.imagen ? h('img', { src: p.imagen, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }) : null,
            h('div', {}, h('b', {}, p.texto), h('span', {}, `${p.numero ? T.cifra(p.numero.valor, p.numero.unidad) : (p.opciones[0] ?? '')} · ${p.tema}`)),
            boton('Cambiar', () => { di(''); carga(p, i); window.scrollTo(0, 0); }), boton('Borrar', () => { if (window.confirm(`¿Borrar «${p.texto}»?`)) void guarda(lista.filter((_q, k) => k !== i), 'Borrada.').then((si) => { if (si) carga(null, -1); }); })))))));
    previa();
  };

  try {
    const crudo = await archivo.lee();
    const r = leePreguntas(crudo, 'editor', true);
    lista = r.buenas;
    malas = Array.isArray(crudo) ? crudo.filter((p: unknown) => typeof leePregunta(p, ORIGEN) === 'string') : [];
    if (r.errores.length) di(`Hay ${r.errores.length} preguntas que no se pueden usar: ${r.errores.slice(0, 4).join(' · ')}`, true);
  } catch { legible = false; di('No se han podido leer tus preguntas. Recarga la página.', true); }
  carga(null, -1);
};
