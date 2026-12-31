import type { ContextoPregunta, Id, Modo } from '../dominio/tipos.ts';
import { esObjeto } from '../dominio/validar.ts';
import { COMUN, cierre, contestaron, limite } from './base.ts';

type Estado = { readonly respuestas: Readonly<Record<Id, { readonly valor: number }>> };
type Accion = { readonly valor: number };
const MAXIMO = 999_999_999_999;

/** Con poca gente hay menos premios: si no, quedar en último lugar también puntuaría. */
export const premiados = (jugadores: number): number => Math.min(3, Math.max(1, Math.ceil(jugadores / 2)));

const ordena = (e: Estado, c: ContextoPregunta): readonly { readonly quien: Id; readonly valor: number; readonly puesto: number; readonly exacta: boolean }[] => {
  const buena = c.pregunta.numero?.valor ?? 0;
  const lejos = Object.entries(e.respuestas).map(([quien, r]) => ({ quien, valor: r.valor, d: Math.abs(r.valor - buena) })).sort((a, b) => a.d - b.d);
  const tope = premiados(Math.max(c.jugadores.length, lejos.length));
  return lejos.map((x) => {
    const puesto = 1 + lejos.filter((y) => y.d < x.d).length;
    return { quien: x.quien, valor: x.valor, puesto: puesto <= tope ? puesto : 0, exacta: x.d === 0 };
  });
};

export const cifras: Modo<Estado, Accion> = {
  ...COMUN,
  id: 'cifras',
  trozo: 1,
  nombre: 'Aproxímate',
  explicacion: 'La respuesta es un número. Escribe el tuyo: puntúan quienes más se acerquen.',
  voz: 'Aproxímate. La respuesta es un número. Puntúan quienes más se acerquen, y clavarlo tiene premio.',
  leeOpciones: false,
  enLectura: false,
  sirve: (p) => p.numero !== null,
  segundos: (base) => Math.max(25, base),
  inicia: () => ({ respuestas: {} }),
  lee: (a) => (esObjeto(a) && Number.isInteger(a.valor) && Number(a.valor) >= 0 && Number(a.valor) <= MAXIMO ? { valor: Number(a.valor) } : null),
  aplica: (e, a, quien, en, c) => (e.respuestas[quien] || en > limite(c) ? e : { respuestas: { ...e.respuestas, [quien]: { valor: a.valor } } }),
  anticipa: (e) => e,
  vence: (e) => e,
  plazo: (_e, c) => cierre(c),
  cortaLectura: () => false,
  empezada: (e) => Object.keys(e.respuestas).length > 0,
  terminado: (e, c) => c.ahora >= cierre(c) || contestaron(e.respuestas, c),
  resultados: (e, c) => ordena(e, c).map((x) => ({ quien: x.quien, acierto: x.exacta, motivo: 'cercania' as const, gastado: 0, valor: x.puesto })),
  vista: (e, _r, quien, revelado, c) => ({
    tipo: 'cifras',
    respondieron: Object.keys(e.respuestas),
    mia: quien === null ? null : (e.respuestas[quien]?.valor ?? null),
    lista: revelado ? ordena(e, c) : null,
  }),
};
