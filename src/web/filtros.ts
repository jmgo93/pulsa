/** Los años entre los que se elige, y qué pasa al tocar cada uno. */
type Tramo = readonly [desde: number, hasta: number];
export const EPOCAS: readonly { readonly rotulo: string; readonly tramo: Tramo }[] = [
  { rotulo: 'Antes de 1900', tramo: [-5000, 1899] }, { rotulo: '1900-1949', tramo: [1900, 1949] },
  { rotulo: 'Años 50', tramo: [1950, 1959] }, { rotulo: 'Años 60', tramo: [1960, 1969] }, { rotulo: 'Años 70', tramo: [1970, 1979] }, { rotulo: 'Años 80', tramo: [1980, 1989] }, { rotulo: 'Años 90', tramo: [1990, 1999] },
  { rotulo: '2000-2009', tramo: [2000, 2009] }, { rotulo: '2010-2019', tramo: [2010, 2019] }, { rotulo: 'Desde 2020', tramo: [2020, 2100] },
];
export const dentroDe = (t: Tramo, epoca: Tramo | null): boolean => epoca !== null && t[0] >= epoca[0] && t[1] <= epoca[1];
/** Tocar otro tramo lo estira hasta él; tocar una punta la quita; tocar uno de en medio se queda solo con ese. */
export const tocaEpoca = (epoca: Tramo | null, t: Tramo): Tramo | null => {
  if (!epoca) return t;
  if (!dentroDe(t, epoca)) return [Math.min(epoca[0], t[0]), Math.max(epoca[1], t[1])];
  if (t[0] === epoca[0] && t[1] === epoca[1]) return null;
  const quedan = EPOCAS.map((e) => e.tramo).filter((x) => dentroDe(x, epoca) && x !== t);
  const primera = quedan[0];
  const ultima = quedan[quedan.length - 1];
  return primera && ultima && (t[0] === epoca[0] || t[1] === epoca[1]) ? [primera[0], ultima[1]] : t;
};
export const nombreEpoca = (e: Tramo): string => {
  const una = EPOCAS.find((x) => x.tramo[0] === e[0] && x.tramo[1] === e[1]);
  return una ? una.rotulo : e[0] <= -5000 ? `Hasta ${e[1]}` : e[1] >= 2100 ? `Desde ${e[0]}` : e[0] === e[1] ? String(e[0]) : `${e[0]}-${e[1]}`;
};
/** De «Todos», tocar un tema deja solo ese. Al quitar el último, vuelven todos. */
export const tocaTema = (temas: readonly string[], t: string): readonly string[] => (temas.includes(t) ? temas.filter((x) => x !== t) : [...temas, t]);
