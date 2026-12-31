import type { ContextoPregunta, Id, Modo } from '../dominio/tipos.ts';
import { esObjeto, esOpcion } from '../dominio/validar.ts';
import { COMUN, cierre, contestaron, limite, recuento } from './base.ts';

/** Con esto empieza cada cual. Solo se arriesga lo que se gana en este juego: lo de los anteriores está a salvo. */
export const SALDO = 1000;
const FICHAS = [100, 300, 600, 1000] as const;
const MINIMA = FICHAS[0];

type Ronda = { readonly saldo: Readonly<Record<Id, number>> };
type Estado = { readonly ronda: Ronda; readonly apuestas: Readonly<Record<Id, number>>; readonly respuestas: Readonly<Record<Id, { readonly opcion: number }>> };
type Accion = { readonly tipo: 'apuesta'; readonly fichas: number } | { readonly tipo: 'opcion'; readonly opcion: number };

const de = (r: Ronda, quien: Id): number => r.saldo[quien] ?? SALDO;
/** Quien se queda sin nada puede seguir jugándose la mínima: no la tiene, así que no la pierde. */
const puede = (saldo: number): readonly number[] => FICHAS.filter((f) => f <= Math.max(saldo, MINIMA));
const cambio = (e: Estado, quien: Id, c: ContextoPregunta): number => {
  const r = e.respuestas[quien];
  /* Sin conexión no se pierde la apuesta: no ha podido contestar. */
  if (!r && !c.jugadores.includes(quien)) return 0;
  const fichas = e.apuestas[quien] ?? MINIMA;
  return r?.opcion === c.pregunta.correcta ? fichas : -Math.min(fichas, de(e.ronda, quien));
};
const quienes = (e: Estado, c: ContextoPregunta): readonly Id[] => [...new Set([...c.jugadores, ...Object.keys(e.respuestas), ...Object.keys(e.apuestas)])];
/** Se apuesta antes de que se abra la pregunta: entonces todavía no hay hora de apertura. */
const apostando = (c: ContextoPregunta): boolean => c.abierto === 0;

export const apuesta: Modo<Estado, Accion, Ronda> = {
  ...COMUN,
  id: 'apuesta',
  nombre: 'La apuesta',
  explicacion: 'Empiezas con 1.000 puntos. Ves el tema y te juegas los que quieras: si aciertas, los ganas; si no, los pierdes.',
  voz: 'La apuesta. Os doy mil puntos a cada uno. Veréis el tema, y tendréis que decidir cuánto os jugáis antes de conocer la pregunta.',
  leeOpciones: true,
  enLectura: false,
  previo: 10_000,
  regalo: SALDO,
  iniciaRonda: () => ({ saldo: {} }),
  inicia: (ronda) => ({ ronda, apuestas: {}, respuestas: {} }),
  lee: (a) => (esOpcion(a) ? { tipo: 'opcion', opcion: a.opcion } : esObjeto(a) && FICHAS.some((f) => f === a.apuesta) ? { tipo: 'apuesta', fichas: Number(a.apuesta) } : null),
  aplica: (e, a, quien, en, c) => {
    if (a.tipo === 'apuesta') return !apostando(c) || e.apuestas[quien] || !puede(de(e.ronda, quien)).includes(a.fichas) ? e : { ...e, apuestas: { ...e.apuestas, [quien]: a.fichas } };
    return apostando(c) || e.respuestas[quien] || en > limite(c) ? e : { ...e, respuestas: { ...e.respuestas, [quien]: { opcion: a.opcion } } };
  },
  anticipa: (e) => e,
  previoListo: (e, c) => contestaron(e.apuestas, c),
  vence: (e) => e,
  plazo: (_e, c) => cierre(c),
  cortaLectura: () => false,
  empezada: (e) => Object.keys(e.respuestas).length > 0,
  terminado: (e, c) => c.ahora >= cierre(c) || contestaron(e.respuestas, c),
  resultados: (e, c) => quienes(e, c).map((quien) => ({ quien, acierto: e.respuestas[quien]?.opcion === c.pregunta.correcta, motivo: 'apuesta' as const, gastado: 0, valor: cambio(e, quien, c) })),
  trasPregunta: (r, e, c) => ({ saldo: { ...r.saldo, ...Object.fromEntries(quienes(e, c).map((j) => [j, de(r, j) + cambio(e, j, c)])) } }),
  vista: (e, r, quien, revelado, c) => ({
    tipo: 'apuesta',
    fase: apostando(c) ? 'apuesta' : 'contesta',
    apostaron: Object.keys(e.apuestas),
    respondieron: Object.keys(e.respuestas),
    mia: quien === null ? null : (e.respuestas[quien]?.opcion ?? null),
    reparto: revelado ? recuento(e.respuestas, c) : null,
    /* Cuánto se juega cada cual es secreto hasta el final: si no, se copiaría. */
    mio: quien === null ? null : { saldo: de(r, quien), fichas: e.apuestas[quien] ?? (apostando(c) ? null : MINIMA), puede: puede(de(e.ronda, quien)) },
    lista: revelado ? quienes(e, c).map((j) => ({ quien: j, fichas: e.apuestas[j] ?? MINIMA, cambio: cambio(e, j, c), saldo: de(r, j) })) : null,
  }),
};
