import type { ContextoPregunta, Id, Modo, Pregunta, Resultado } from '../dominio/tipos.ts';
import { esFea, esObjeto, llano } from '../dominio/validar.ts';
import { baraja } from '../dominio/veladas.ts';
import { COMUN, cierre, contestaron, limite } from './base.ts';

type Rechazo = 'verdad' | 'fea';
type Entrada = { readonly texto: string; readonly autores: readonly Id[]; readonly verdad: boolean };
type Estado = {
  readonly fase: 'escribe' | 'vota';
  readonly textos: Readonly<Record<Id, string>>;
  /** Quien escribe la respuesta buena sin querer, o algo que no debe salir en la tele: se le pide otra. */
  readonly rechazos: Readonly<Record<Id, Rechazo>>;
  readonly lista: readonly Entrada[];
  readonly votos: Readonly<Record<Id, number>>;
  readonly desde: number;
  /** Lo que duraba escribir al empezar a votar: lo que se alargue después es para votar. */
  readonly segundos: number;
};
type Accion = { readonly tipo: 'trola'; readonly texto: string } | { readonly tipo: 'voto'; readonly voto: number };

export const MAX_TROLA = 30;
const VOTA_MS = 25_000;
const MINIMO = 4;
/** Lo que cabe en la tele. Con más gente, se sortea qué trolas salen. */
const MAXIMO = 8;
/** «¿Cuál de estos…?» no se entiende sin ver las opciones. */
const SIN_OPCIONES_NO = /\b(de est[oa]s|estos|estas|siguientes?|cual de|verdader[oa]s?|fals[oa]s?|no es|no son|no tiene|no fue|no esta)\b/;

const aseado = (s: string): string => { const t = s.replace(/\s+/g, ' ').trim().replace(/[.\s]+$/, ''); return t.charAt(0).toUpperCase() + t.slice(1); };
/** Dos respuestas son la misma aunque cambien las tildes, las mayúsculas, los signos o el artículo. */
export const misma = (s: string): string => llano(s).replace(/[^0-9a-z\u0370-\uffff ]/g, '').trim().replace(/^(en |de |a |con )?(el |la |los |las |un |una |unos |unas )?/, '').replace(/ /g, '');

/** Junta las repetidas, añade la verdad y, si faltan, las falsas de la propia pregunta. */
const pasa = (e: Estado, c: ContextoPregunta): Estado => {
  const verdad = c.pregunta.opciones[c.pregunta.correcta] ?? '';
  const grupos: Entrada[] = [];
  Object.entries(e.textos).forEach(([quien, texto]) => {
    const i = grupos.findIndex((g) => misma(g.texto) === misma(texto));
    const g = grupos[i];
    if (g) grupos[i] = { ...g, autores: [...g.autores, quien] };
    else grupos.push({ texto, autores: [quien], verdad: false });
  });
  const salen = baraja(grupos, c.azar).slice(0, MAXIMO - 1);
  const relleno = baraja(c.pregunta.opciones.filter((o, i) => i !== c.pregunta.correcta && !salen.some((g) => misma(g.texto) === misma(o))), c.azar).slice(0, Math.max(0, MINIMO - 1 - salen.length));
  return { ...e, fase: 'vota', desde: c.ahora, segundos: c.segundos, lista: baraja([...salen, ...relleno.map((o) => ({ texto: aseado(o), autores: [], verdad: false })), { texto: aseado(verdad), autores: [], verdad: true }], c.azar) };
};
const finVoto = (e: Estado, c: ContextoPregunta): number => e.desde + VOTA_MS + (c.segundos - e.segundos) * 1000;
const engana = (e: Estado, i: number): number => Object.values(e.votos).filter((v) => v === i).length;

/** Cada cual inventa una respuesta falsa y luego hay que dar con la buena. */
export const trola: Modo<Estado, Accion> = {
  ...COMUN,
  id: 'trola',
  trozo: 1,
  nombre: 'La trola',
  explicacion: 'Inventa una respuesta falsa que parezca buena. Luego, encuentra la verdad: ganas si aciertas y si alguien pica con la tuya.',
  voz: 'La trola. Cada uno inventa una respuesta falsa que parezca de verdad. Después, a encontrar la buena. Ganáis puntos si acertáis, y también si alguien pica con la vuestra.',
  leeOpciones: false,
  enLectura: false,
  sirve: (p: Pregunta) => p.numero === null && (p.opciones[0] ?? '').length <= MAX_TROLA && !SIN_OPCIONES_NO.test(llano(p.texto)),
  segundos: (base) => Math.max(45, base * 3),
  inicia: () => ({ fase: 'escribe', textos: {}, rechazos: {}, lista: [], votos: {}, desde: 0, segundos: 0 }),
  lee: (a) => {
    if (!esObjeto(a)) return null;
    if (Number.isInteger(a.voto)) return { tipo: 'voto', voto: Number(a.voto) };
    const texto = typeof a.trola === 'string' ? aseado(a.trola.slice(0, 200).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff]/g, ' ')).slice(0, MAX_TROLA).trim() : '';
    return misma(texto) ? { tipo: 'trola', texto } : null;
  },
  aplica: (e, a, quien, en, c) => {
    if (a.tipo === 'voto') return e.fase !== 'vota' || e.votos[quien] !== undefined || en > finVoto(e, c) || !e.lista[a.voto] || e.lista[a.voto]?.autores.includes(quien) ? e : { ...e, votos: { ...e.votos, [quien]: a.voto } };
    if (e.fase !== 'escribe' || e.textos[quien] !== undefined || en > limite(c)) return e;
    const no: Rechazo | null = misma(a.texto) === misma(c.pregunta.opciones[c.pregunta.correcta] ?? '') ? 'verdad' : esFea(a.texto) ? 'fea' : null;
    if (no) return { ...e, rechazos: { ...e.rechazos, [quien]: no } };
    const n = { ...e, textos: { ...e.textos, [quien]: a.texto } };
    return contestaron(n.textos, c) ? pasa(n, c) : n;
  },
  anticipa: (e) => e,
  vence: (e, c) => (e.fase === 'escribe' && c.ahora >= cierre(c) ? pasa(e, c) : e),
  plazo: (e, c) => (e.fase === 'escribe' ? cierre(c) : finVoto(e, c) + 200),
  cortaLectura: () => false,
  empezada: (e) => Object.keys(e.textos).length > 0 || e.fase === 'vota',
  terminado: (e, c) => e.fase === 'vota' && (c.ahora >= finVoto(e, c) + 200 || contestaron(e.votos, c)),
  resultados: (e) => [
    ...Object.entries(e.votos).map(([quien, v]): Resultado => ({ quien, acierto: e.lista[v]?.verdad ?? false, motivo: 'verdad', gastado: 0 })),
    ...e.lista.flatMap((x, i) => (engana(e, i) > 0 ? x.autores.map((quien): Resultado => ({ quien, acierto: false, motivo: 'engano', gastado: 0, valor: engana(e, i) })) : [])),
  ],
  vista: (e, _r, quien, revelado, c) => ({
    tipo: 'trola',
    fase: e.fase,
    hasta: e.fase === 'escribe' ? limite(c) : finVoto(e, c),
    dura: e.fase === 'escribe' ? c.segundos : VOTA_MS / 1000,
    respondieron: Object.keys(e.fase === 'escribe' ? e.textos : e.votos),
    textos: e.fase === 'vota' ? e.lista.map((x) => x.texto) : null,
    mio: quien === null ? null : { texto: e.textos[quien] ?? null, rechazo: e.rechazos[quien] ?? null, propia: e.fase === 'vota' ? e.lista.findIndex((x) => x.autores.includes(quien)) : -1, voto: e.votos[quien] ?? null },
    quien: revelado ? e.lista.map((x, i) => ({ autores: x.autores, votos: Object.keys(e.votos).filter((j) => e.votos[j] === i), verdad: x.verdad })) : null,
  }),
};
