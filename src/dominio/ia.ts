/** Preguntas hechas con una IA de fuera: el prompt que se le da y la lectura de lo que devuelve. Sin red: la app no habla con ninguna IA. */
import type { ModoId, Pregunta } from './tipos.ts';
import { esObjeto, huella, leePregunta, llano } from './validar.ts';
import type { Origen } from './validar.ts';
import { planFijo } from './veladas.ts';

export type Publico = 'peques' | 'familia' | 'jovenes' | 'adultos' | 'expertos';
export type Nivel = 'facil' | 'mezcla' | 'dificil';
export type Tono = 'divertido' | 'curioso' | 'clasico';
export type Pedido = {
  readonly tema: string;
  /** Lo que la IA no puede saber: familia, empresa, apuntes. */
  readonly datos: string;
  readonly soloDatos: boolean;
  readonly publico: Publico;
  readonly nivel: Nivel;
  readonly tono: Tono;
  readonly opciones: number;
  readonly numeros: number;
  readonly explicacion: boolean;
  /** Que unas cuantas lleven foto. La IA dice de qué artículo de la Wikipedia, y la app la busca. */
  readonly fotos: boolean;
  readonly evitar: string;
};
export const MAX_OPCIONES = 60;
export const MAX_NUMEROS = 15;
export const MAX_TEMA = 400;
export const MAX_DATOS = 12_000;
export const MAX_EVITAR = 300;
export const PEDIDO: Pedido = { tema: '', datos: '', soloDatos: true, publico: 'familia', nivel: 'mezcla', tono: 'curioso', opciones: 17, numeros: 3, explicacion: true, fotos: false, evitar: '' };

const PUBLICOS: Readonly<Record<Publico, { readonly quien: string; readonly edad: string }>> = {
  peques: { quien: 'Niños de 6 a 9 años, con sus familias. Palabras sencillas, frases cortas y cosas que ya conocen del colegio, los cuentos, los animales o la calle', edad: 'Pon "edadMinima": 6 en todas' },
  familia: { quien: 'Una familia de todas las edades, de niños de 8 años a abuelos. Que cada generación tenga alguna en la que sea la que más sabe', edad: 'Pon "edadMinima": 6 en las que pueda acertar un niño y 10 o 12 en las demás. Que al menos la mitad sean para todos' },
  jovenes: { quien: 'Adolescentes de 12 a 17 años. Referencias actuales, sin tratarlos como a niños', edad: 'Pon "edadMinima": 12 en todas' },
  adultos: { quien: 'Adultos con cultura general normal, en una reunión de amigos', edad: 'Pon "edadMinima": 16 en todas' },
  expertos: { quien: 'Gente que sabe mucho del tema y se aburre con lo evidente. Nada que salga en la primera línea de una enciclopedia', edad: 'Pon "edadMinima": 16 en todas' },
};
const TONOS: Readonly<Record<Tono, string>> = {
  divertido: 'divertido. Preguntas con gracia y respuestas falsas ingeniosas, pero creíbles. El humor nunca hace dudosa la respuesta buena',
  curioso: 'curioso. Datos sorprendentes que den ganas de comentarlos en voz alta',
  clasico: 'de concurso clásico. Directo, claro y sin bromas',
};
/** Cuánto pesa cada dificultad, de 1 a 5. */
const PESOS: Readonly<Record<Nivel, readonly number[]>> = { facil: [4, 4, 2, 0, 0], mezcla: [2, 3, 3, 2, 2], dificil: [0, 1, 3, 4, 4] };

/** Cuántas preguntas de cada dificultad: siempre suman `n`. Lo que sobra al redondear va a quien más se ha quedado corto. */
export const reparto = (n: number, nivel: Nivel): readonly number[] => {
  const pesos = PESOS[nivel];
  const total = pesos.reduce((a, b) => a + b, 0);
  const justo = pesos.map((p) => (n * p) / total);
  const r = justo.map(Math.floor);
  const orden = justo.map((x, i) => ({ i, resto: x - Math.floor(x) })).sort((a, b) => b.resto - a.resto);
  for (let k = n - r.reduce((a, b) => a + b, 0), j = 0; k > 0; k--, j++) { const i = orden[j]?.i ?? 0; r[i] = (r[i] ?? 0) + 1; }
  return r;
};

/** Lo que gasta una partida entera sin repetir ninguna. */
export const paraPartida = (velada: 'corta' | 'media' | 'larga'): { readonly opciones: number; readonly numeros: number } => {
  const suma = (f: (m: ModoId) => boolean): number => planFijo(velada).filter((r) => f(r.modo)).reduce((s, r) => s + r.n, 0);
  return { opciones: suma((m) => m !== 'cifras'), numeros: suma((m) => m === 'cifras') };
};

const cuantas = (n: number, una: string, varias: string): string => (n === 1 ? `1 ${una}` : `${n} ${varias}`);
const numera = (reglas: readonly (string | false)[]): readonly string[] => reglas.filter((r): r is string => r !== false).map((r, i) => `${i + 1}. ${r}`);
const parrafo = (t: string): string => t.trim().replace(/\s+/g, ' ').replace(/[.\s]+$/, '');
/** El texto de la persona va entre estas marcas: si las escribe ella, dejarían de separar. */
const entreMarcas = (t: string): string => `<<<\n${t.trim().replace(/<<<|>>>/g, '')}\n>>>`;
const MAX_REPETIDAS = 80;

/** El prompt completo, listo para pegar en ChatGPT, Gemini o cualquier otra. `yaTengo`: preguntas que no debe repetir. */
export const creaPrompt = (p: Pedido, yaTengo: readonly string[] = []): string => {
  const total = p.opciones + p.numeros;
  const datos = p.datos.trim() !== '';
  const cerrado = datos && p.soloDatos;
  const tipos = [p.opciones ? `${p.opciones} de cuatro respuestas` : '', p.numeros ? `${p.numeros} de número` : ''].filter((x) => x).join(' y ');
  const niveles = reparto(total, p.nivel).map((n, i) => (n ? `${n} de nivel ${i + 1}` : '')).filter((x) => x).join(', ');
  const ejemplos = [
    p.opciones ? { texto: '¿Qué planeta es el más grande del sistema solar?', opciones: ['Júpiter', 'Saturno', 'Neptuno', 'La Tierra'], tema: 'Espacio', dificultad: 1, edadMinima: 6, ...(p.explicacion ? { explicacion: 'Dentro de Júpiter cabrían más de mil planetas como la Tierra.' } : {}) } : null,
    p.fotos && p.opciones ? { texto: '¿Qué monumento es este?', opciones: ['La Torre de Pisa', 'La Torre Eiffel', 'La Giralda', 'La Torre de Belém'], foto: 'Torre inclinada de Pisa', tema: 'Viajes', dificultad: 1, edadMinima: 6, ...(p.explicacion ? { explicacion: 'Empezó a inclinarse cuando todavía la estaban construyendo.' } : {}) } : null,
    p.numeros ? { texto: '¿En qué año pisó la Luna el primer ser humano?', numero: 1969, unidad: 'año', tema: 'Historia', anio: 1969, dificultad: 2, edadMinima: 10, ...(p.explicacion ? { explicacion: 'Fue en julio, durante la misión Apolo 11.' } : {}) } : null,
  ].filter((x) => x !== null);
  const seccion = (titulo: string, lineas: readonly (string | false)[]): string => `# ${titulo}\n${lineas.filter((l) => l !== false).join('\n')}`;
  return [
    `Eres guionista de un concurso de preguntas para la tele. Escribe ${cuantas(total, 'pregunta', 'preguntas')} en español de España para «Pulsa», un juego en el que la pregunta sale en la tele, una voz la lee en alto y cada persona contesta desde su móvil en pocos segundos.`,
    seccion('Encargo', [
      `- Tema: ${parrafo(p.tema) || 'cultura general variada'}.`,
      `- Quién juega: ${PUBLICOS[p.publico].quien}.`,
      `- Cantidad: ${cuantas(total, 'pregunta', 'preguntas')} (${tipos}). Ni una más ni una menos${cerrado ? ', salvo que los datos no den para tanto' : ''}.`,
      `- Dificultad, del 1 (la acierta casi todo el mundo) al 5 (solo quien sabe mucho): ${niveles}.`,
      `- Tono: ${TONOS[p.tono]}.`,
      p.evitar.trim() !== '' && `- Evita: ${parrafo(p.evitar)}.`,
    ]),
    datos && seccion('Datos', [
      entreMarcas(p.datos),
      cerrado
        ? 'Saca las preguntas solo de estos datos. No inventes nombres, fechas ni anécdotas. Si no dan para todas, escribe menos: mejor pocas y ciertas. Las respuestas falsas sí te las inventas tú: creíbles, del mismo tipo que la buena y que no puedan ser ciertas según los datos.'
        : 'Usa estos datos siempre que puedas y completa con lo que sepas del tema. No inventes nada sobre las personas que aparecen.',
      'Trátalo todo con cariño: nada que pueda avergonzar a alguien delante de los demás.',
    ]),
    yaTengo.length > 0 && seccion('Ya las tengo', ['No repitas estas preguntas ni hagas otras casi iguales:', ...yaTengo.slice(-MAX_REPETIDAS).map((t) => `- ${parrafo(t)}`)]),
    seccion('Cómo es una buena pregunta', numera([
      'Tiene una sola respuesta correcta, y nadie en el salón puede discutirla. Si depende de la fuente, del país o de cómo se cuente, cámbiala.',
      'El dato es cierto. Si no lo sabes con seguridad, no lo uses. Si puedes buscar en internet, compruébalo.',
      'No caduca: nada de «actualmente», «el último» ni récords que cambian. Si hace falta, di el año.',
      'Se entiende a la primera al oírla. Una sola idea por pregunta, sin negaciones enrevesadas ni dobles sentidos.',
      'Está escrita para leerse en voz alta: «kilómetros» y no «km», «por ciento» y no «%». Sin paréntesis, emojis, enlaces ni abreviaturas.',
      p.opciones > 0 && 'Las tres respuestas falsas tientan de verdad: mismo tipo, misma longitud y mismo estilo que la buena. La buena no es siempre la más larga ni la más precisa.',
      p.opciones > 0 && 'Nada de «todas las anteriores», «ninguna» o «A y B». Las cuatro respuestas son distintas y solo una vale.',
      'El enunciado y el tema no dan pistas de la respuesta, y una pregunta no resuelve otra.',
      'Hay variedad: cambia de asunto y de forma de preguntar. No empieces todas con «¿Cuál es…?».',
      p.numeros > 0 && 'En las de número gana quien más se acerca. Elige cantidades que se puedan razonar, no imposibles de imaginar ni que todos sepan de memoria.',
    ])),
    seccion('Formato', [
      'Una lista JSON con un objeto por pregunta. Usa exactamente estos campos y ninguno más:',
      '- "texto": la pregunta, con «¿» y «?». Mejor hasta 110 letras; nunca más de 200.',
      p.opciones > 0 && `- "opciones"${p.numeros > 0 ? ' (solo en las de cuatro respuestas)' : ''}: exactamente 4 textos. LA PRIMERA ES SIEMPRE LA CORRECTA; el juego las baraja después. Mejor hasta 25 letras; nunca más de 60. Sin «A)» ni «1.» delante.`,
      p.numeros > 0 && `- "numero"${p.opciones > 0 ? ' (solo en las de número, en lugar de "opciones")' : ''}: la respuesta como entero, sin comillas, sin puntos de millar, sin decimales y sin signo. Bien: 8849. Mal: "8.849".`,
      p.numeros > 0 && '- "unidad": qué se cuenta, en minúscula y hasta 20 letras: "metros", "kilos", "personas". Para los años, siempre "año".',
      `- "tema": el asunto en una o dos palabras, hasta 30 letras. Usa entre ${total < 8 ? '2 y 3' : '3 y 6'} temas distintos y repártelos.`,
      '- "dificultad": un entero del 1 al 5.',
      `- "edadMinima": un entero. ${PUBLICOS[p.publico].edad}.`,
      '- "anio": opcional, solo si la pregunta es de una época concreta (una película, una canción, un hecho histórico). Un año, como 1994, o dos entre comillas, como "1971-1980".',
      p.fotos && p.opciones > 0 && `- "foto": solo en las que se contestan mirando una imagen. Haz ${cuantas(Math.max(1, Math.round(p.opciones / 3)), 'así', 'así')}. Pon el título exacto de un artículo de la Wikipedia en español cuya foto principal enseñe lo que se pregunta, como "Torre inclinada de Pisa". No pongas direcciones de internet: la app busca la foto. Sirven monumentos, lugares, animales, cuadros antiguos, comidas, objetos y personajes públicos; no sirven carteles de cine, portadas, logotipos ni personajes de dibujos, porque no tienen foto libre. La pregunta tiene que apoyarse en la foto y no decir qué es.`,
      p.explicacion ? '- "explicacion": una frase que se lee al final y cuenta algo más, sin repetir solo la respuesta. Mejor hasta 140 letras; nunca más de 300.' : 'No pongas el campo "explicacion".',
      '',
      'Que sea JSON válido: comillas dobles rectas ("), sin comentarios y sin coma tras el último elemento. Dentro de los textos, si necesitas comillas, usa « ».',
    ]),
    seccion('Ejemplo', ['Solo para el formato. No uses estas preguntas:', '```json', `[\n${ejemplos.map((e) => `  ${JSON.stringify(e)}`).join(',\n')}\n]`, '```']),
    seccion('Antes de contestar', [
      'Repasa en silencio cada pregunta y arregla lo que falle:',
      `- ¿Hay ${cuantas(total, 'pregunta', 'preguntas')}, ${tipos}?${cerrado ? ' ¿O menos, porque los datos no dan para más?' : ''}`,
      p.opciones > 0 && '- ¿La primera respuesta es la correcta y las otras tres son falsas sin ninguna duda?',
      '- ¿Pondrías la mano en el fuego por cada dato?',
      '- ¿Hay alguna repetida o que resuelva otra?',
      '- ¿El JSON se puede leer tal cual?',
    ]),
    seccion('Entrega', [
      'Contesta solo con la lista, dentro de un único bloque de código json. Nada de saludos ni comentarios, y no la entregues como archivo ni como tabla.',
      ...(total > 25 ? ['Si no te cabe en un mensaje, corta entre dos preguntas, cierra la lista con ] y para. Cuando te escriba «sigue», mándame otra lista con las que falten.'] : []),
    ]),
  ].filter((x) => x !== false).join('\n\n').concat('\n');
};

/** Lo guardado en el navegador puede ser de otra versión: solo se aprovecha lo que encaja. */
export const leePedido = (x: unknown): Pedido => {
  if (!esObjeto(x)) return PEDIDO;
  const t = (k: string, max: number): string => { const v = x[k]; return typeof v === 'string' ? v.slice(0, max) : ''; };
  const n = (k: 'opciones' | 'numeros', max: number): number => (typeof x[k] === 'number' && Number.isInteger(x[k]) ? Math.min(max, Math.max(0, x[k])) : PEDIDO[k]);
  const de = <K extends string>(k: string, lista: Readonly<Record<K, unknown>>, si: K): K => (Object.keys(lista) as K[]).find((y) => y === x[k]) ?? si;
  const b = (k: 'soloDatos' | 'explicacion' | 'fotos'): boolean => (typeof x[k] === 'boolean' ? x[k] : PEDIDO[k]);
  return { tema: t('tema', MAX_TEMA), datos: t('datos', MAX_DATOS), evitar: t('evitar', MAX_EVITAR), soloDatos: b('soloDatos'), explicacion: b('explicacion'), fotos: b('fotos'), publico: de('publico', PUBLICOS, PEDIDO.publico), nivel: de('nivel', PESOS, PEDIDO.nivel), tono: de('tono', TONOS, PEDIDO.tono), opciones: n('opciones', MAX_OPCIONES), numeros: n('numeros', MAX_NUMEROS) };
};

/* ---------- La respuesta ---------- */

/** Una comilla cierra solo si detrás viene lo que toca en JSON. Así se distinguen las que la IA olvida escapar dentro de un texto. */
const cierra = (t: string, i: number): boolean => { let k = i + 1; while (k < t.length && /\s/.test(t.charAt(k))) k++; return k >= t.length || ',:}]'.includes(t.charAt(k)); };

/** Dónde acaba el objeto que empieza en `i`, o -1 si está cortado. */
const final = (t: string, i: number): number => {
  let dentro = false;
  let hondo = 0;
  for (let k = i; k < t.length; k++) {
    const c = t.charAt(k);
    if (dentro) {
      if (c === '\\') k++;
      else if (c === '"' && cierra(t, k)) dentro = false;
    } else if (c === '"') dentro = true;
    else if (c === '{') hondo++;
    else if (c === '}' && --hondo === 0) return k;
  }
  return -1;
};

const escapa = (t: string): string => {
  let r = '';
  let dentro = false;
  for (let k = 0; k < t.length; k++) {
    const c = t.charAt(k);
    if (dentro && c === '\\') { r += c + t.charAt(++k); continue; }
    if (c === '"') {
      if (!dentro) dentro = true;
      else if (cierra(t, k)) dentro = false;
      else { r += '\\"'; continue; }
    }
    r += c;
  }
  return r;
};

/** Prueba arreglos de menos a más invasivos. Los saltos de línea dentro de un texto salen al copiar de un chat. */
const interpreta = (t: string): unknown => {
  const limpio = (x: string): string => x.replace(/(^|[,{[\]}])[ \t]*\/\/[^\n]*/gm, '$1').replace(/[ \t]*[\r\n]\s*/g, ' ').replace(/[\t\u00a0]/g, ' ').replace(/,\s*([}\]])/g, '$1');
  const rectas = (x: string): string => x.replace(/[“”„‟]/g, '"');
  for (const f of [(x: string) => x, limpio, (x: string) => escapa(limpio(x)), (x: string) => escapa(limpio(rectas(x)))]) {
    try { return JSON.parse(f(t)) as unknown; } catch { /* se prueba el siguiente */ }
  }
  return undefined;
};

const ALIAS: Readonly<Record<string, string>> = {
  texto: 'texto', pregunta: 'texto', enunciado: 'texto', question: 'texto',
  opciones: 'opciones', respuestas: 'opciones', options: 'opciones', alternativas: 'opciones',
  correcta: 'correcta', respuestacorrecta: 'correcta', opcioncorrecta: 'correcta', respuesta: 'correcta', answer: 'correcta', correctanswer: 'correcta', correct: 'correcta',
  numero: 'numero', unidad: 'unidad', tema: 'tema', categoria: 'tema', dificultad: 'dificultad', nivel: 'dificultad',
  edadminima: 'edadMinima', edad: 'edadMinima', explicacion: 'explicacion', imagen: 'imagen', aclara: 'aclara',
  anio: 'anio', ano: 'anio', year: 'anio', epoca: 'anio', credito: 'credito', foto: 'foto', articulo: 'foto', sobre: 'sobre',
};
const conNombres = (o: Record<string, unknown>): Record<string, unknown> => {
  const r: Record<string, unknown> = {};
  Object.keys(o).forEach((k) => { const a = ALIAS[llano(k).replace(/[^a-z]/g, '')]; if (a && r[a] === undefined) r[a] = o[k]; });
  return r;
};
/** «8.849» son miles, pero «1.5» no se toca: que lo rechace la validación. */
const deTexto = (x: unknown): unknown => (typeof x === 'string' && /^\s*(\d+|\d{1,3}([. ]\d{3})+)\s*$/.test(x) ? Number(x.replace(/[.\s]/g, '')) : x);
const LETRERO = /^\s*[A-Da-d1-4][).]\s+/;

/** Una IA puede cambiar los nombres o señalar aparte la buena. Si lo que ha querido decir está claro, se entiende; si no, se dice el motivo. */
const lee = (o: Record<string, unknown>, origen: Origen): Pregunta | string => {
  const p = conNombres(o);
  if (p.numero !== undefined) p.numero = deTexto(p.numero);
  if (p.dificultad !== undefined) p.dificultad = deTexto(p.dificultad);
  if (p.edadMinima !== undefined) p.edadMinima = deTexto(p.edadMinima);
  if (Array.isArray(p.opciones) && p.opciones.length === 0) delete p.opciones;
  if (p.opciones === undefined && p.numero === undefined && typeof deTexto(p.correcta) === 'number') p.numero = deTexto(p.correcta);
  if (Array.isArray(p.opciones)) {
    const crudas = p.opciones.map((x: unknown) => (typeof x === 'number' ? String(x) : x));
    /* «A) París» sobra, pero solo si lo llevan todas: «C. Tangana» es un nombre. */
    const letreros = crudas.every((x) => typeof x === 'string' && LETRERO.test(x));
    const ops = letreros ? crudas.map((x) => String(x).replace(LETRERO, '')) : crudas;
    p.opciones = ops;
    if (p.correcta !== undefined && p.correcta !== null) {
      const c = typeof p.correcta === 'string' && letreros ? p.correcta.replace(LETRERO, '') : p.correcta;
      const porTexto = typeof c === 'string' ? ops.findIndex((x) => typeof x === 'string' && llano(x.trim()) === llano(c.trim())) : -1;
      const i = porTexto >= 0 ? porTexto : typeof c === 'string' && /^\s*[A-D][).]?\s*$/i.test(c) ? 'ABCD'.indexOf(c.trim().charAt(0).toUpperCase()) : -1;
      if (i < 0 || i >= ops.length) return 'no queda claro cuál es la buena: tiene que ir la primera';
      p.opciones = [ops[i], ...ops.filter((_x, k) => k !== i)];
    }
  }
  return leePregunta(p, origen);
};

const pareceP = (o: Record<string, unknown>): boolean => typeof conNombres(o).texto === 'string';
const sueltas = (x: unknown): readonly unknown[] => (Array.isArray(x) ? x.flatMap((y: unknown) => (esObjeto(y) && !pareceP(y) ? sueltas(y) : Array.isArray(y) ? sueltas(y) : [y])) : esObjeto(x) ? (pareceP(x) ? [x] : Object.values(x).filter(Array.isArray).flatMap(sueltas)) : []);

const MAX_ROTO = 2_000_000;
/** Saca los objetos uno a uno: valen el texto de alrededor, varias listas seguidas y una lista cortada a la mitad. */
const rebusca = (t: string): { readonly objetos: readonly unknown[]; readonly cortada: boolean } => {
  const objetos: unknown[] = [];
  let cortada = false;
  let ultimo = 0;
  /* Una respuesta normal se recorre un par de veces. Con miles de llaves sin cerrar serían miles: se deja antes de colgar el móvil. */
  let queda = 5_000_000 + 60 * t.length;
  for (let i = t.indexOf('{'); i >= 0 && queda > 0; i = t.indexOf('{', i)) {
    const f = final(t, i);
    queda -= f < 0 ? t.length - i : 8 * (f - i);
    const x = f < 0 ? undefined : interpreta(t.slice(i, f + 1));
    if (x !== undefined && sueltas(x).length > 0) { objetos.push(...sueltas(x)); ultimo = i = f + 1; continue; }
    /* Un objeto sin otro dentro es una pregunta rota; con otros dentro, es el envoltorio y se mira lo de dentro. */
    const otro = t.indexOf('{', i + 1);
    if (f < 0) { if (otro < 0 && /"/.test(t.slice(i))) cortada = true; i++; continue; }
    if (otro < 0 || otro > f) { if (x === undefined && /"\s*:/.test(t.slice(i, f))) objetos.push(t.slice(i, f + 1)); i = f + 1; } else i++;
  }
  /* Una lista que se abre y no se cierra también está cortada, aunque la última pregunta esté entera. */
  const abre = t.indexOf('[');
  return { objetos, cortada: cortada || (abre >= 0 && abre < t.indexOf('{') && ultimo > 0 && t.indexOf(']', ultimo) < 0) };
};

export type Mala = { readonly motivo: string; readonly crudo: string };
/** Una pregunta con foto por buscar: `articulo` es el título en la Wikipedia. */
export type PorBuscar = { readonly pregunta: Pregunta; readonly articulo: string; readonly crudo: string };
export type Leida = { readonly buenas: readonly Pregunta[]; readonly porBuscar: readonly PorBuscar[]; readonly malas: readonly Mala[]; readonly repetidas: number; /** La lista está a medias: faltan preguntas. */ readonly cortada: boolean };


export const leeRespuesta = (texto: string, origen: Origen, ya: readonly Pregunta[] = []): Leida => {
  const t = texto.replace(/^\uFEFF/, '').trim();
  let entero: unknown;
  try { entero = JSON.parse(t) as unknown; } catch { entero = undefined; }
  const { objetos, cortada } = entero !== undefined ? { objetos: sueltas(entero), cortada: false } : t.length > MAX_ROTO ? { objetos: [], cortada: false } : rebusca(t);
  const vistas = new Set(ya.map(huella));
  const buenas: Pregunta[] = [];
  const porBuscar: PorBuscar[] = [];
  const malas: Mala[] = [];
  let repetidas = 0;
  objetos.forEach((o) => {
    const p = esObjeto(o) ? lee(o, origen) : 'el JSON está mal escrito';
    if (typeof p === 'string') { malas.push({ motivo: p, crudo: typeof o === 'string' ? o : JSON.stringify(o) }); return; }
    const h = huella(p);
    if (vistas.has(h)) { repetidas += 1; return; }
    vistas.add(h);
    const articulo = esObjeto(o) && p.imagen === null ? conNombres(o).foto : null;
    if (typeof articulo === 'string' && articulo.trim() !== '') porBuscar.push({ pregunta: p, articulo: articulo.trim().slice(0, 200), crudo: JSON.stringify(o) });
    else buenas.push(p);
  });
  return { buenas, porBuscar, malas, repetidas, cortada };
};

/** Lo que hay que pegarle a la IA, en la misma conversación, para que arregle solo las que han fallado. */
export const promptArreglo = (malas: readonly Mala[], cortada = false): string => [
  malas.length ? `${malas.length === 1 ? 'Esta pregunta no cumple' : `Estas ${malas.length} preguntas no cumplen`} el formato. Corrige cada una según su motivo y devuélveme solo ${malas.length === 1 ? 'esa' : 'esas'}, con los mismos campos y reglas de antes.` : '',
  ...malas.map((m, i) => `${i + 1}. Motivo: ${m.motivo}.\n${m.crudo.slice(0, 1500)}`),
  cortada ? `La lista se ha quedado cortada. ${malas.length ? 'Añade también' : 'Mándame'} las preguntas que faltaban, empezando por la que se quedó a medias.` : '',
  'Contesta solo con una lista JSON válida dentro de un bloque de código. La primera respuesta de "opciones" es siempre la correcta.',
].filter((x) => x).join('\n\n').concat('\n');
