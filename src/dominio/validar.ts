import type { Ajustes, EstiloLectura, Fuente, ModoId, Orden, Pregunta, VeladaId } from './tipos.ts';
import { ORDEN } from './veladas.ts';

export const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
export const esOpcion = (x: unknown): x is { opcion: number } => esObjeto(x) && Number.isInteger(x.opcion) && Number(x.opcion) >= 0 && Number(x.opcion) < 4;

export const leeOrden = (x: unknown): Orden | null =>
  esObjeto(x) && typeof x.id === 'string' && x.id.length > 0 && x.id.length <= 40 && typeof x.tipo === 'string'
    ? { id: x.id, tipo: x.tipo, datos: x.datos, ...(typeof x.horaCliente === 'number' && Number.isFinite(x.horaCliente) ? { horaCliente: x.horaCliente } : {}) }
    : null;

const ESTILOS: readonly EstiloLectura[] = ['normal', 'rapido', 'ametralladora', 'lento', 'suspense', 'solo-pregunta', 'muda'];
const VELADAS: readonly VeladaId[] = ['corta', 'media', 'larga', 'maraton', 'sorpresa', ...ORDEN, 'propia'];
const FUENTES: readonly Fuente[] = ['todas', 'propias', 'serie'];
export const esEstilo = (x: unknown): EstiloLectura | null => ESTILOS.find((e) => e === x) ?? null;
const entre = (x: unknown, min: number, max: number, si: number): number => (typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : si);
const logico = (x: unknown, si: boolean): boolean => (typeof x === 'boolean' ? x : si);
export const MAX_POR_JUEGO = 15;

/** Aplica solo los campos válidos; el resto se queda como estaba. */
export const mezclaAjustes = (a: Ajustes, x: unknown): Ajustes => {
  if (!esObjeto(x)) return a;
  const v = esObjeto(x.volumen) ? x.volumen : {};
  const n = esObjeto(x.propia) ? x.propia : {};
  const cuantas = (m: ModoId): number => Math.round(entre(n[m], 0, MAX_POR_JUEGO, a.propia[m]));
  const equipos = Math.round(entre(x.equipos, 0, 6, a.equipos));
  return {
    estilo: esEstilo(x.estilo) ?? a.estilo,
    velada: VELADAS.find((e) => e === x.velada) ?? a.velada,
    leeExplicacion: logico(x.leeExplicacion, a.leeExplicacion),
    restar: logico(x.restar, a.restar),
    peques: logico(x.peques, a.peques),
    automatico: logico(x.automatico, a.automatico),
    velocidad: logico(x.velocidad, a.velocidad),
    alcanza: logico(x.alcanza, a.alcanza),
    segundos: Math.round(entre(x.segundos, 8, 60, a.segundos)),
    equipos: equipos === 1 ? 0 : equipos,
    propia: Object.fromEntries(ORDEN.map((m) => [m, cuantas(m)])) as Record<ModoId, number>,
    fuente: FUENTES.find((f) => f === x.fuente) ?? a.fuente,
    temasFuera: Array.isArray(x.temasFuera) ? [...new Set(x.temasFuera.filter((t): t is string => typeof t === 'string' && t.length <= 30))].slice(0, 60) : a.temasFuera,
    volumen: { voz: entre(v.voz, 0, 1, a.volumen.voz), musica: entre(v.musica, 0, 1, a.volumen.musica), efectos: entre(v.efectos, 0, 1, a.volumen.efectos) },
  };
};

const VETADOS = ['puta', 'puto', 'mierda', 'gilipollas', 'cabron', 'polla', 'zorra', 'nazi', 'hitler', 'maricon', 'subnormal'];
/** Palabras y nombres corrientes que contienen alguna de las vetadas. */
const INOCENTES = /computad|computo|disputa|diputad|reputa|amputa|imputa|ignazi|apolla|repollad/g;
/** Sin tildes ni mayúsculas, para comparar. */
export const llano = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Los navegadores de antes de 2018 no saben qué es una letra en general: se les da la lista de los alfabetos más usados. */
const menos = (extra: string): RegExp => {
  try { return new RegExp(`[^\\p{L}\\p{N}${extra}]`, 'gu'); } catch { return new RegExp(`[^0-9A-Za-z\u00aa\u00ba\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u02af\u0370-\u1fff\u2c00-\u2dff\u3040-\ud7ff${extra}]`, 'g'); }
};
const NO_NOMBRE = menos(' ._-');
const NO_LETRA = menos('|');
const insultos = (t: string, lista: readonly string[]): boolean => { const l = llano(t).replace(/[^a-z]/g, '').replace(INOCENTES, ''); return lista.some((v) => l.includes(v)); };
/** En una respuesta inventada sí pueden salir un animal o un personaje de la historia. */
const FEAS = VETADOS.filter((v) => !['zorra', 'nazi', 'hitler'].includes(v));
export const esFea = (t: string): boolean => insultos(t, FEAS);
export const limpiaNombre = (x: unknown): string | null => {
  if (typeof x !== 'string') return null;
  const n = x.replace(NO_NOMBRE, '').replace(/\s+/g, ' ').trim().slice(0, 14).trim();
  return n.length > 0 && !insultos(n, VETADOS) ? n : null;
};

const texto = (x: unknown, max: number): x is string => typeof x === 'string' && x.trim().length > 0 && x.length <= max;
export const MAX_IMAGEN = 700_000;
/** Solo imágenes incrustadas: sin direcciones de fuera, el juego funciona sin internet y nadie rastrea a quien juega. */
const esImagen = (x: unknown): x is string => typeof x === 'string' && x.length <= MAX_IMAGEN && /^data:image\/(png|jpeg|webp|gif|svg\+xml)[;,]/.test(x);

export type Origen = { readonly nombre: string; readonly propia: boolean };

/** Una pregunta de fuera, o el motivo por el que no vale. */
export const leePregunta = (p: unknown, origen: Origen): Pregunta | string => {
  if (!esObjeto(p)) return 'no es una pregunta';
  if (!texto(p.texto, 200)) return 'falta el texto, o pasa de 200 letras';
  const numero = p.numero === undefined || p.numero === null ? null : p.numero;
  const opciones = Array.isArray(p.opciones) ? p.opciones.filter((o): o is string => texto(o, 60)).map((o) => o.trim()) : [];
  if (numero === null) {
    if (!Array.isArray(p.opciones) || p.opciones.length !== 4 || opciones.length !== 4) return 'hacen falta 4 respuestas de hasta 60 letras (la primera, la buena) o un número';
    if (new Set(opciones.map((o) => llano(o))).size !== 4) return 'hay respuestas repetidas';
  } else if (!Number.isInteger(numero) || Number(numero) < 0 || Number(numero) > 999_999_999_999) return 'el número tiene que ser entero y no negativo';
  if (p.imagen !== undefined && p.imagen !== null && p.imagen !== '' && !esImagen(p.imagen)) return 'la imagen no vale o pesa demasiado';
  const clave = numero === null ? opciones[0] : String(numero);
  return {
    id: `${origen.nombre}:${p.texto.trim()}|${clave ?? ''}`,
    texto: p.texto.trim(),
    opciones: numero === null ? opciones : [],
    numero: numero === null ? null : { valor: Number(numero), unidad: texto(p.unidad, 20) ? p.unidad.trim() : '' },
    imagen: esImagen(p.imagen) ? p.imagen : null,
    aclara: p.aclara === true && esImagen(p.imagen),
    explicacion: texto(p.explicacion, 300) ? p.explicacion.trim() : '',
    tema: texto(p.tema, 30) ? p.tema.trim() : 'General',
    dificultad: Math.round(entre(p.dificultad, 1, 5, 2)),
    edadMinima: entre(p.edadMinima, 0, 99, 0),
    propia: origen.propia,
  };
};

export const leePreguntas = (x: unknown, nombre: string, propia = false): { readonly buenas: readonly Pregunta[]; readonly errores: readonly string[] } => {
  if (!Array.isArray(x)) return { buenas: [], errores: [`${nombre}: tiene que ser una lista de preguntas`] };
  const buenas: Pregunta[] = [];
  const errores: string[] = [];
  const ya = new Set<string>();
  x.forEach((p: unknown, i) => {
    const q = leePregunta(p, { nombre, propia });
    if (typeof q === 'string') errores.push(`${nombre}, pregunta ${i + 1}: ${q}`);
    else if (ya.has(q.id)) errores.push(`${nombre}, pregunta ${i + 1}: está repetida`);
    else { ya.add(q.id); buenas.push(q); }
  });
  return { buenas, errores };
};

/** Lo que hace única a una pregunta, venga de donde venga. */
export const huella = (p: Pregunta): string => llano(p.id.slice(p.id.indexOf(':') + 1)).replace(NO_LETRA, '');
/** Lo que se escribe en el archivo: sin los campos vacíos, para que se pueda leer y retocar a mano. */
export const enLimpio = (p: Pregunta): object => ({
  texto: p.texto,
  ...(p.numero ? { numero: p.numero.valor, ...(p.numero.unidad ? { unidad: p.numero.unidad } : {}) } : { opciones: p.opciones }),
  tema: p.tema, dificultad: p.dificultad, ...(p.edadMinima ? { edadMinima: p.edadMinima } : {}), ...(p.explicacion ? { explicacion: p.explicacion } : {}), ...(p.imagen ? { imagen: p.imagen, ...(p.aclara ? { aclara: true } : {}) } : {}),
});
