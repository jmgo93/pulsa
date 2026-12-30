/** Editor de preguntas propias. En casa guarda en el servidor; en la web, en este navegador. */
import { PLANTILLA, escribeCsv, leeCsv } from '../dominio/csv.ts';
import type { Pregunta } from '../dominio/tipos.ts';
import { MAX_IMAGEN, leePregunta, leePreguntas } from '../dominio/validar.ts';
import { LETRAS, forma, h, pon } from '../web/dom.ts';
import { T } from '../web/textos.ts';

export type Archivo = { readonly lee: () => Promise<unknown>; readonly guarda: (x: unknown) => Promise<void>; readonly volver: string };

const ORIGEN = { nombre: 'editor', propia: true };
/** Lo que se escribe en el archivo: sin los campos vacíos, para que se pueda leer y retocar a mano. */
const enLimpio = (p: Pregunta): object => ({
  texto: p.texto,
  ...(p.numero ? { numero: p.numero.valor, ...(p.numero.unidad ? { unidad: p.numero.unidad } : {}) } : { opciones: p.opciones }),
  tema: p.tema, dificultad: p.dificultad, ...(p.edadMinima ? { edadMinima: p.edadMinima } : {}), ...(p.explicacion ? { explicacion: p.explicacion } : {}), ...(p.imagen ? { imagen: p.imagen, ...(p.aclara ? { aclara: true } : {}) } : {}),
});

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

const baja = (nombre: string, texto: string, tipo: string): void => {
  const url = URL.createObjectURL(new Blob([texto], { type: tipo }));
  const a = h('a', { href: url, download: nombre }) as HTMLAnchorElement;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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
  const dificultad = h('select', { id: 'dificultad', 'aria-label': 'Dificultad' }, ...['Muy fácil', 'Fácil', 'Media', 'Difícil', 'Muy difícil'].map((d, i) => h('option', { value: i + 1 }, d))) as HTMLSelectElement;
  const peques = h('input', { type: 'checkbox', id: 'peques' }) as HTMLInputElement;
  const aclara = h('input', { type: 'checkbox', id: 'aclara', change: () => previa() }) as HTMLInputElement;
  const explicacion = h('textarea', { id: 'explicacion', maxlength: 300, rows: 2, placeholder: 'Explicación que se lee al final (opcional)', 'aria-label': 'Explicación' }) as HTMLTextAreaElement;
  const fichero = h('input', { type: 'file', accept: 'image/*', id: 'imagen', change: () => { const f = fichero.files?.[0]; if (f) reduce(f).then((x) => { imagen = x; previa(); }, () => di('Esa imagen no se puede usar.', true)); fichero.value = ''; } }) as HTMLInputElement;

  const borrador = (): unknown => ({
    texto: texto.value, tema: tema.value || 'De la casa', dificultad: Number(dificultad.value), edadMinima: peques.checked ? 0 : 9, explicacion: explicacion.value, ...(imagen ? { imagen, aclara: aclara.checked } : {}),
    ...(tipo === 'numero' ? { numero: numero.value.replace(/[.\s]/g, '') === '' ? NaN : Number(numero.value.replace(/[.\s]/g, '')), unidad: unidad.value } : { opciones: respuestas.map((r) => r.value) }),
  });

  const tele = h('div.tele', { 'aria-label': 'Así se verá en la tele' });
  const opcionales = h('div.opcionales');
  const previa = (): void => {
    pon(tele, h('h3', {}, texto.value || 'Tu pregunta'), h('div.escena', {}, imagen ? h('img', { src: imagen, alt: '', class: aclara.checked ? 'borrosa' : '' }) : null,
      tipo === 'numero' ? h('p.exacto', {}, numero.value ? T.cifra(Number(numero.value.replace(/[.\s]/g, '')) || 0, unidad.value.trim()) : '¿…?') : h('ol', {}, ...respuestas.map((r, i) => h(`li.o${i}`, {}, forma(i), h('b', {}, LETRAS[i] ?? ''), h('span', {}, r.value || '…'))))));
    pon(opcionales, imagen ? h('label.casilla', {}, aclara, 'Empieza borrosa y se va aclarando') : null, imagen ? h('button.lado', { type: 'button', click: () => { imagen = null; previa(); } }, 'Quitar imagen') : null);
  };

  const carga = (p: Pregunta | null, i: number): void => {
    editando = i;
    tipo = p?.numero ? 'numero' : 'opciones';
    imagen = p?.imagen ?? null;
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
    if (lista.some((q, i) => q.id === p.id && i !== editando)) return di('Esa pregunta ya está en la lista.', true);
    if (await guarda(editando < 0 ? [...lista, p] : lista.map((q, i) => (i === editando ? p : q)), 'Pregunta guardada. Saldrá en la próxima partida.')) { carga(null, -1); texto.focus(); }
  };

  const importa = async (f: File): Promise<void> => {
    const t = await f.text();
    const json = /\.json$/i.test(f.name);
    let r: ReturnType<typeof leePreguntas>;
    try { r = json ? leePreguntas(JSON.parse(t) as unknown, 'editor', true) : leeCsv(t, 'editor'); } catch { return di('Ese archivo no se puede leer.', true); }
    const nuevas = r.buenas.filter((p) => !lista.some((q) => q.id === p.id));
    if (nuevas.length > 0 && !(await guarda([...lista, ...nuevas], ''))) return;
    pinta();
    di(`${nuevas.length === 1 ? '1 pregunta añadida' : `${nuevas.length} preguntas añadidas`}${r.buenas.length > nuevas.length ? `, ${r.buenas.length - nuevas.length} ya en la lista` : ''}.${r.errores.length ? ` ${r.errores.length} con problemas: ${r.errores.slice(0, 6).join(' · ')}` : ''}`, r.errores.length > 0);
  };
  const subida = h('input', { type: 'file', accept: '.csv,.json,.txt', id: 'subida', change: () => { const f = subida.files?.[0]; if (f) void importa(f); subida.value = ''; } }) as HTMLInputElement;

  const pestana = (t: typeof tipo, rotulo: string): HTMLElement => h(`button.fichita${tipo === t ? '.si' : ''}`, { type: 'button', 'aria-pressed': String(tipo === t), click: () => { tipo = t; pinta(); } }, rotulo);
  const boton = (rotulo: string, f: () => void): HTMLElement => h('button.lado', { type: 'button', click: f }, rotulo);
  const pinta = (): void => {
    const temas = [...new Set(lista.map((p) => p.tema))];
    pon(app,
      h('header', {}, h('h1', {}, 'Mis preguntas'), h('a.lado', { href: archivo.volver }, 'Volver al juego')),
      h('main', {},
        h('form', { submit: (e) => void envia(e) },
          h('h2', {}, editando < 0 ? 'Nueva pregunta' : 'Cambiar pregunta'),
          h('div.fichitas', {}, pestana('opciones', 'Cuatro respuestas'), pestana('numero', 'Un número (Aproxímate)')),
          texto,
          ...(tipo === 'numero' ? [h('div.dos', {}, numero, unidad)] : [h('div.dos.respuestas', {}, ...respuestas)]),
          h('div.dos', {}, tema, dificultad), h('datalist', { id: 'temas' }, ...temas.map((t) => h('option', { value: t }))),
          explicacion,
          h('label.casilla', {}, peques, 'Vale para peques'),
          h('div.dos.foto', {}, h('label.lado', { for: 'imagen' }, 'Poner una imagen', fichero), opcionales),
          h('div.acciones', {}, h('button.principal', { type: 'submit' }, editando < 0 ? 'Guardar' : 'Guardar cambios'), editando < 0 ? null : boton('Cancelar', () => { di(''); carga(null, -1); })),
          aviso),
        h('section', {}, h('h2', {}, 'En la tele'), tele,
          h('div.tira', {}, h('h2', {}, `Guardadas: ${lista.length}`), h('label.lado', { for: 'subida' }, 'Importar CSV o JSON', subida)),
          h('div.acciones', {}, boton('Plantilla CSV', () => baja('plantilla-pulsa.csv', PLANTILLA, 'text/csv')), lista.length ? boton('Descargar CSV', () => baja('mis-preguntas.csv', escribeCsv(lista), 'text/csv')) : null, lista.length ? boton('Descargar JSON', () => baja('mis-preguntas.json', JSON.stringify(lista.map(enLimpio), null, 1), 'application/json')) : null),
          lista.length === 0 ? h('p.vacio', {}, 'Escribe la primera, o importa una hoja de cálculo con la plantilla. En la sala podrás elegir si salen solo estas o mezcladas con las del juego.') : h('ul.lista', {}, ...lista.map((p, i) => h('li', {},
            p.imagen ? h('img', { src: p.imagen, alt: '' }) : null,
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
