import type { ContextoPregunta, Id, Modo } from '../dominio/tipos.ts';
import { esOpcion, esObjeto } from '../dominio/validar.ts';
import { COMUN } from './base.ts';

type Pulso = { readonly quien: Id; readonly en: number };
type Estado = {
  readonly pulsos: readonly Pulso[];
  readonly ventanaHasta: number | null;
  readonly turno: { readonly quien: Id; readonly hasta: number } | null;
  readonly intentos: readonly { readonly quien: Id; readonly opcion: number | null }[];
  readonly espera: Readonly<Record<Id, number>>;
  readonly reabierto: number;
  readonly orden: readonly { readonly quien: Id; readonly ms: number }[];
  readonly sorteo: boolean;
  readonly ganador: Id | null;
};
type Accion = { readonly tipo: 'pulso' } | { readonly tipo: 'respuesta'; readonly opcion: number };

const TURNO_MS = 7000;
const CASTIGO_MS = 1000;
const EMPATE_MS = 10;
const REBOTE_MS = 10_000;
/** Con tres fallos solo queda la buena: no tiene gracia seguir. */
const MAX_INTENTOS = 3;

/** Quien falla deja fuera a todo su equipo: si no, el más numeroso tendría más intentos. */
const fuera = (e: Estado, c: ContextoPregunta): readonly Id[] => {
  const fallaron = e.intentos.map((i) => i.quien);
  const { equipos } = c;
  return equipos === null ? fallaron : [...fallaron, ...c.jugadores.filter((j) => !fallaron.includes(j) && fallaron.some((f) => equipos[f] === equipos[j]))];
};
const cierre = (e: Estado, c: ContextoPregunta): number => Math.max(c.abierto + c.segundos * 1000, e.intentos.length ? e.reabierto + REBOTE_MS : 0);

const daTurno = (e: Estado, c: ContextoPregunta): Estado => {
  const enOrden = [...e.pulsos].sort((a, b) => a.en - b.en);
  const primero = enOrden[0];
  if (!primero) return { ...e, ventanaHasta: null };
  const empatados = enOrden.filter((p) => p.en - primero.en < EMPATE_MS);
  const gana = empatados[c.azar(empatados.length)] ?? primero;
  return {
    ...e,
    pulsos: [],
    ventanaHasta: null,
    turno: { quien: gana.quien, hasta: c.ahora + TURNO_MS },
    orden: enOrden.map((p) => ({ quien: p.quien, ms: Math.max(0, Math.round(p.en - gana.en)) })).sort((a, b) => (a.quien === gana.quien ? -1 : b.quien === gana.quien ? 1 : a.ms - b.ms)),
    sorteo: empatados.length > 1,
  };
};

const falla = (e: Estado, opcion: number | null, c: ContextoPregunta): Estado =>
  e.turno === null ? e : { ...e, intentos: [...e.intentos, { quien: e.turno.quien, opcion }], turno: null, reabierto: c.ahora };

export const pulsador: Modo<Estado, Accion> = {
  ...COMUN,
  id: 'pulsador',
  nombre: 'Pulsador',
  explicacion: 'Pulsa en cuanto lo sepas, aunque la voz no haya terminado. Si fallas, hay rebote.',
  voz: 'Pulsador. Pulsad en cuanto lo sepáis, aunque yo no haya terminado de leer. Si alguien falla, hay rebote.',
  leeOpciones: false,
  enLectura: true,
  inicia: () => ({ pulsos: [], ventanaHasta: null, turno: null, intentos: [], espera: {}, reabierto: 0, orden: [], sorteo: false, ganador: null }),
  lee: (a) => (esObjeto(a) && a.pulso === true ? { tipo: 'pulso' } : esOpcion(a) ? { tipo: 'respuesta', opcion: a.opcion } : null),
  aplica: (e, a, quien, en, c) => {
    if (e.ganador !== null) return e;
    if (a.tipo === 'respuesta') {
      if (e.turno?.quien !== quien || e.intentos.some((i) => i.opcion === a.opcion)) return e;
      return a.opcion === c.pregunta.correcta
        ? { ...e, ganador: quien, turno: null, intentos: [...e.intentos, { quien, opcion: a.opcion }] }
        : falla(e, a.opcion, c);
    }
    const momento = Math.max(en, e.reabierto);
    const vetado = e.turno !== null || fuera(e, c).includes(quien) || e.pulsos.some((p) => p.quien === quien) || momento < (e.espera[quien] ?? 0);
    return vetado ? e : { ...e, pulsos: [...e.pulsos, { quien, en: momento }], ventanaHasta: e.ventanaHasta ?? c.ahora + c.ventanaMs };
  },
  anticipa: (e, quien, c) => ({ ...e, espera: { ...e.espera, [quien]: Math.max(c.ahora, c.abierto) + CASTIGO_MS } }),
  vence: (e, c) =>
    e.ventanaHasta !== null && c.ahora >= e.ventanaHasta ? daTurno(e, c) : e.turno !== null && c.ahora >= e.turno.hasta ? falla(e, null, c) : e,
  plazo: (e, c) => e.ventanaHasta ?? e.turno?.hasta ?? cierre(e, c),
  cortaLectura: (e) => e.pulsos.length > 0 || e.turno !== null,
  empezada: (e) => e.pulsos.length > 0 || e.turno !== null || e.intentos.length > 0,
  terminado: (e, c) =>
    e.ganador !== null ||
    e.intentos.length >= MAX_INTENTOS ||
    (e.turno === null && e.ventanaHasta === null && ((c.jugadores.length > 0 && c.jugadores.every((j) => fuera(e, c).includes(j))) || c.ahora >= cierre(e, c))),
  resultados: (e) =>
    e.intentos.map((i, n) => ({ quien: i.quien, acierto: i.quien === e.ganador, motivo: n > 0 ? ('rebote' as const) : ('pulsador' as const), gastado: 0 })),
  vista: (e, _r, quien, _revelado, c) => ({
    tipo: 'pulsador',
    turno: e.turno?.quien ?? null,
    turnoHasta: e.turno?.hasta ?? null,
    fuera: fuera(e, c).filter((j) => j !== e.ganador && (e.ganador === null || c.equipos === null || c.equipos[j] !== c.equipos[e.ganador])),
    descartadas: e.intentos.filter((i) => i.quien !== e.ganador && i.opcion !== null).map((i) => i.opcion ?? -1),
    esperaHasta: quien === null ? null : (e.espera[quien] ?? null),
    miPulso:
      quien === null
        ? null
        : e.turno?.quien === quien || e.ganador === quien
          ? 'ganado'
          : e.pulsos.some((p) => p.quien === quien)
            ? 'enviado'
            : e.turno !== null && e.orden.some((o) => o.quien === quien)
              ? 'perdido'
              : null,
    diferencias: e.turno !== null || e.ganador !== null ? e.orden : [],
    sorteo: e.sorteo,
    rebote: e.intentos.length > 0 && e.ganador === null,
    ganador: e.ganador,
  }),
};
