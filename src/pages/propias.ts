/** Preguntas del editor en la versión web: se quedan en este navegador. */
export const GUARDADAS = 'pulsa.mis-preguntas';
export const leePropias = (): unknown => {
  try { return JSON.parse(localStorage.getItem(GUARDADAS) ?? '[]') as unknown; } catch { return []; }
};
