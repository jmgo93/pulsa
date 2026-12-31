import type { Apunte, Id, Racha, Resultado } from './tipos.ts';

export const P = 1000;
const RACHA = 100;
const RACHA_MAX = 500;
const PULSADOR = 500;
const RESTA = -250;
/** Lluvia rápida: cada acierto. Fallar cuesta la mitad si la sala ha elegido restar. */
const FIJO = 200;
/** Acertar desde la grada mientras otros siguen en la escalera. */
const GRADA = 200;
/** El premio de la escalera es de adorno: al marcador pasa convertido, para no aplastar al resto de juegos. */
export const NIVEL = 1000;
const CERCANIA = [1000, 600, 300] as const;
const EXACTA = 500;
/** Último en pie: cada acierto con vida, y cada vida que queda al acabar. */
const VIDA = 300;
const EN_PIE = 500;
/** Lo que ganan quienes se libran de cada bomba. */
const LIBRE = 300;
/** La trola: dar con la verdad, y cada persona que pica con la tuya. */
const VERDAD = 1000;
export const ENGANO = 500;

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

export const idEquipo = (n: number): Id => `#${n}`;

type Suelto = Omit<Apunte, 'n'>;
export type Balance = { readonly apuntes: readonly Suelto[]; readonly rachas: Readonly<Record<Id, Racha>> };
export type Reglas = {
  /** Cuenta la rapidez y se corta la racha de quien no contesta. */
  readonly porTiempo: boolean;
  readonly velocidad: boolean;
  readonly restar: boolean;
};

const apuntesDe = (r: Resultado, seguidos: number, pregunta: number, reglas: Reglas): readonly Suelto[] => {
  const base = { pregunta, para: r.quien };
  switch (r.motivo) {
    case 'velocidad':
      return r.acierto ? [{ ...base, puntos: reglas.velocidad ? porVelocidad(r.gastado) : P, motivo: 'acierto' }, { ...base, puntos: porRacha(seguidos), motivo: 'racha' }] : [];
    case 'fijo':
      return r.acierto ? [{ ...base, puntos: FIJO, motivo: 'acierto' }] : reglas.restar ? [{ ...base, puntos: -FIJO / 2, motivo: 'fallo' }] : [];
    case 'grada':
      return r.acierto ? [{ ...base, puntos: GRADA, motivo: 'acierto' }] : [];
    case 'nivel':
      return [{ ...base, puntos: (r.valor ?? 0) * NIVEL, motivo: 'nivel' }];
    case 'cercania':
      return [{ ...base, puntos: CERCANIA[(r.valor ?? 0) - 1] ?? 0, motivo: 'cercania' }, { ...base, puntos: r.acierto ? EXACTA : 0, motivo: 'acierto' }];
    case 'vida':
      return r.acierto ? [{ ...base, puntos: VIDA, motivo: 'vida' }] : [];
    case 'pie':
      return [{ ...base, puntos: (r.valor ?? 0) * EN_PIE, motivo: 'vida' }];
    case 'apuesta':
      return [{ ...base, puntos: r.valor ?? 0, motivo: 'apuesta' }];
    case 'bomba':
      return r.valor ? [{ ...base, puntos: LIBRE, motivo: 'bomba' }] : reglas.restar ? [{ ...base, puntos: -LIBRE, motivo: 'fallo' }] : [];
    case 'verdad':
      return r.acierto ? [{ ...base, puntos: VERDAD, motivo: 'verdad' }] : [];
    case 'engano':
      return [{ ...base, puntos: (r.valor ?? 0) * ENGANO, motivo: 'engano' }];
    case 'rebote':
    case 'pulsador':
      return r.acierto ? [r.motivo === 'rebote' ? { ...base, puntos: PULSADOR / 2, motivo: 'rebote' } : { ...base, puntos: PULSADOR, motivo: 'acierto' }] : reglas.restar ? [{ ...base, puntos: RESTA, motivo: 'fallo' }] : [];
  }
};

export const reparte = (resultados: readonly Resultado[], presentes: readonly Id[], previas: Readonly<Record<Id, Racha>>, pregunta: number, reglas: Reglas): Balance => {
  const rachas: Record<Id, Racha> = { ...previas };
  const apuntes: Suelto[] = [];
  for (const r of resultados) {
    const antes = rachas[r.quien] ?? RACHA_CERO;
    const actual = r.motivo === 'velocidad' ? (r.acierto ? antes.actual + 1 : 0) : antes.actual;
    const porPulso = (r.motivo === 'pulsador' || r.motivo === 'rebote') && r.acierto;
    rachas[r.quien] = { actual, mejor: Math.max(antes.mejor, actual), aciertos: antes.aciertos + (r.acierto ? 1 : 0), pulsos: antes.pulsos + (porPulso ? 1 : 0) };
    apuntes.push(...apuntesDe(r, actual, pregunta, reglas));
  }
  if (reglas.porTiempo)
    for (const j of presentes) if (!resultados.some((r) => r.quien === j)) rachas[j] = { ...(rachas[j] ?? RACHA_CERO), actual: 0 };
  return { apuntes, rachas };
};

/**
 * Lo que gana cada equipo: la media de quienes estaban, para no premiar al más numeroso.
 * En el pulsador contesta una sola persona por todos, así que cuenta entero.
 */
export const deEquipos = (apuntes: readonly Suelto[], equipos: Readonly<Record<Id, number>>, presentes: readonly Id[], pregunta: number, entero: boolean): readonly Suelto[] =>
  [...new Set(presentes.map((j) => equipos[j] ?? 0))].map((n) => {
    const miembros = Math.max(1, presentes.filter((j) => (equipos[j] ?? 0) === n).length);
    const suma = apuntes.filter((a) => (equipos[a.para] ?? -1) === n).reduce((s, a) => s + a.puntos, 0);
    return { pregunta, para: idEquipo(n), puntos: Math.round(suma / (entero ? 1 : miembros)), motivo: 'equipo' as const };
  });
