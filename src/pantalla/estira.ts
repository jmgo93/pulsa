/**
 * Cambia la velocidad de una voz sin cambiar su tono (WSOLA): corta la grabación en ventanas y las vuelve a pegar más juntas o más separadas,
 * buscando en cada pegado el punto donde las dos ondas mejor encajan.
 */
export const estira = (x: Float32Array, velocidad: number, hz: number): Float32Array => {
  const medio = Math.round(hz * 0.02);
  const busca = Math.round(hz * 0.01);
  /* Pasos de la búsqueda: comparar, saltar y afinar. A 44.100 muestras por segundo son 8, 11 y 3. */
  const cada = Math.max(1, Math.round(hz / 5500));
  const salto = Math.max(2, Math.round(hz / 4000));
  const fino = Math.max(1, Math.round(hz / 15000));
  const n = Math.floor(x.length / velocidad);
  const y = new Float32Array(n + 2 * medio);
  const peso = new Float32Array(2 * medio);
  for (let i = 0; i < peso.length; i++) peso[i] = 0.5 - 0.5 * Math.cos((Math.PI * (i + 0.5)) / medio);
  const en = (i: number): number => (i >= 0 && i < x.length ? (x[i] as number) : 0);
  let antes = -medio;
  for (let k = 0; k * medio < n + medio; k++) {
    const ideal = Math.round((k * medio - medio) * velocidad);
    const sigue = antes + medio;
    let mejor = ideal;
    let max = -Infinity;
    /* Con unas pocas muestras basta para comparar. Primero a saltos y luego fino alrededor del mejor: una tele antigua tiene poca fuerza. */
    const prueba = (en0: number): void => {
      let c = 0;
      const desde = Math.max(0, -en0, -sigue);
      const hasta = Math.min(medio, x.length - en0, x.length - sigue);
      for (let i = desde; i < hasta; i += cada) c += (x[en0 + i] as number) * (x[sigue + i] as number);
      if (c > max) { max = c; mejor = en0; }
    };
    /* Al principio no hay nada con lo que encajar. */
    if (k > 0) {
      for (let d = -busca; d <= busca; d += salto) prueba(ideal + d);
      const cerca = mejor;
      for (let d = -salto + fino; d < salto; d += fino) if (d !== 0) prueba(cerca + d);
    }
    const donde = k * medio - medio;
    for (let i = 0; i < 2 * medio; i++) { const j = donde + i; if (j >= 0 && j < y.length) y[j] = (y[j] as number) + en(mejor + i) * (peso[i] as number); }
    antes = mejor;
  }
  return y.subarray(0, n);
};
