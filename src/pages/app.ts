/** Lo que convierte la web en una app: funciona sin conexión lo que no necesita la tele (portada, preguntas y asistente). */
export const registraApp = (): void => {
  if ('serviceWorker' in navigator) window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => undefined); });
};
