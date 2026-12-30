/** Dirección de la carpeta en la que está publicado el juego. */
export const base = (): string => location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '');
export const enlaceDe = (url: string, codigo: string): string => `${url}movil.html#${codigo}`;
export const rotuloDe = (url: string): string => url.replace(/^https?:\/\//, '').replace(/\/$/, '');
