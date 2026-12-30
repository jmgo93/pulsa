import type { Apunte, Id, Racha, Resultado } from './tipos.ts';

export const P = 1000;
const RACHA = 100;
const RACHA_MAX = 500;
const PULSADOR = 500;
const RESTA = -250;

export const RACHA_CERO: Racha = { actual: 0, mejor: 0, aciertos: 0, pulsos: 0 };
export const porVelocidad = (gastado: number): number => Math.round(P * (1 - gastado / 2));
export const porRacha = (seguidos: number): number => Math.min(RACHA_MAX, Math.max(0, seguidos - 1) * RACHA);

export const total = (libro: readonly Apunte[], quien: Id): number => libro.reduce((s, a) => (a.para === quien ? s + a.puntos : s), 0);

/** El libro solo crece: corregir es apuntar lo contrario. */
export const apunta = (libro: readonly Apunte[], nuevos: readonly Omit<Apunte, 'n'>[]): readonly Apunte[] => [
  ...libro,
  ...nuevos.filter((a) => a.puntos !== 0).map((a, i) => ({ ...a, n: libro.length + i + 1 })),
];

export const anulaPregunta = (libro: readonly Apunte[], pregunta: number): readonly Apunte[] => {
  const yaAnulados = new Set(libro.map((a) => a.anula));
  return apunta(
    libro,
    libro.filter((a) => a.pregunta === pregunta && a.motivo !== 'anulacion' && !yaAnulados.has(a.n)).map((a) => ({ pregunta, para: a.para, puntos: -a.puntos, motivo: 'anulacion' as const, anula: a.n })),
  );
};

export type Balance = { readonly apuntes: readonly Omit<Apunte, 'n'>[]; readonly rachas: Readonly<Record<Id, Racha>> };

export const reparte = (resultados: readonly Resultado[], presentes: readonly Id[], previas: Readonly<Record<Id, Racha>>, pregunta: number, porTiempo: boolean, restar: boolean): Balance => {
  const rachas: Record<Id, Racha> = { ...previas };
  const apuntes: Omit<Apunte, 'n'>[] = [];
  for (const r of resultados) {
    const antes = rachas[r.quien] ?? RACHA_CERO;
    const actual = r.motivo === 'velocidad' ? (r.acierto ? antes.actual + 1 : 0) : antes.actual;
    rachas[r.quien] = { actual, mejor: Math.max(antes.mejor, actual), aciertos: antes.aciertos + (r.acierto ? 1 : 0), pulsos: antes.pulsos + (r.motivo !== 'velocidad' && r.acierto ? 1 : 0) };
    const base = { pregunta, para: r.quien };
    if (r.motivo === 'velocidad') {
      if (r.acierto) apuntes.push({ ...base, puntos: porVelocidad(r.gastado), motivo: 'acierto' }, { ...base, puntos: porRacha(actual), motivo: 'racha' });
    } else if (r.acierto) apuntes.push({ ...base, puntos: r.motivo === 'rebote' ? PULSADOR / 2 : PULSADOR, motivo: r.motivo === 'rebote' ? 'rebote' : 'acierto' });
    else if (restar) apuntes.push({ ...base, puntos: RESTA, motivo: 'fallo' });
  }
  if (porTiempo)
    for (const j of presentes) if (!resultados.some((r) => r.quien === j)) rachas[j] = { ...(rachas[j] ?? RACHA_CERO), actual: 0 };
  return { apuntes, rachas };
};
