import type { Ajustes, EstiloLectura, Orden, Pregunta, VeladaId } from './tipos.ts';

export const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
export const esOpcion = (x: unknown): x is { opcion: number } => esObjeto(x) && Number.isInteger(x.opcion) && Number(x.opcion) >= 0 && Number(x.opcion) < 4;

export const leeOrden = (x: unknown): Orden | null =>
  esObjeto(x) && typeof x.id === 'string' && x.id.length > 0 && x.id.length <= 40 && typeof x.tipo === 'string'
    ? { id: x.id, tipo: x.tipo, datos: x.datos, ...(typeof x.horaCliente === 'number' && Number.isFinite(x.horaCliente) ? { horaCliente: x.horaCliente } : {}) }
    : null;

const ESTILOS: readonly EstiloLectura[] = ['normal', 'rapido', 'ametralladora', 'lento', 'suspense', 'solo-pregunta', 'muda'];
const VELADAS: readonly VeladaId[] = ['corta', 'larga', 'todos', 'pulsador'];
const entre = (x: unknown, min: number, max: number, si: number): number => (typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : si);
const logico = (x: unknown, si: boolean): boolean => (typeof x === 'boolean' ? x : si);

/** Aplica solo los campos válidos; el resto se queda como estaba. */
export const mezclaAjustes = (a: Ajustes, x: unknown): Ajustes => {
  if (!esObjeto(x)) return a;
  const v = esObjeto(x.volumen) ? x.volumen : {};
  return {
    estilo: ESTILOS.find((e) => e === x.estilo) ?? a.estilo,
    velada: VELADAS.find((e) => e === x.velada) ?? a.velada,
    leeExplicacion: logico(x.leeExplicacion, a.leeExplicacion),
    restar: logico(x.restar, a.restar),
    peques: logico(x.peques, a.peques),
    automatico: logico(x.automatico, a.automatico),
    segundos: Math.round(entre(x.segundos, 8, 60, a.segundos)),
    volumen: { voz: entre(v.voz, 0, 1, a.volumen.voz), musica: entre(v.musica, 0, 1, a.volumen.musica), efectos: entre(v.efectos, 0, 1, a.volumen.efectos) },
  };
};

const VETADOS = ['puta', 'puto', 'mierda', 'gilipollas', 'cabron', 'polla', 'zorra', 'nazi', 'hitler', 'maricon', 'subnormal'];
const llano = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export const limpiaNombre = (x: unknown): string | null => {
  if (typeof x !== 'string') return null;
  const n = x.replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14).trim();
  return n.length > 0 && !VETADOS.some((v) => llano(n).replace(/[^a-z]/g, '').includes(v)) ? n : null;
};

const texto = (x: unknown, max: number): x is string => typeof x === 'string' && x.trim().length > 0 && x.length <= max;

export const leePreguntas = (x: unknown, origen: string): { readonly buenas: readonly Pregunta[]; readonly errores: readonly string[] } => {
  if (!Array.isArray(x)) return { buenas: [], errores: [`${origen}: tiene que ser una lista de preguntas`] };
  const buenas: Pregunta[] = [];
  const errores: string[] = [];
  x.forEach((p: unknown, i) => {
    const lista: readonly unknown[] = esObjeto(p) && Array.isArray(p.opciones) ? p.opciones : [];
    const [a, b, c, d] = lista;
    if (esObjeto(p) && texto(p.texto, 200) && lista.length === 4 && texto(a, 60) && texto(b, 60) && texto(c, 60) && texto(d, 60) && new Set(lista).size === 4)
      buenas.push({
        id: `${origen}:${p.texto}`,
        texto: p.texto,
        opciones: [a, b, c, d],
        explicacion: texto(p.explicacion, 300) ? p.explicacion : '',
        tema: texto(p.tema, 30) ? p.tema : 'General',
        dificultad: entre(p.dificultad, 1, 5, 2),
        edadMinima: entre(p.edadMinima, 0, 99, 0),
      });
    else errores.push(`${origen}, pregunta ${i + 1}: hace falta "texto" y 4 "opciones" distintas (la primera, la buena)`);
  });
  return { buenas, errores };
};
