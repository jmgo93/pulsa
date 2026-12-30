/**
 * Evita el salvapantallas y el apagado. Empieza al cargar la página, sin esperar a ningún toque:
 *  1. Un vídeo que ocupa el 100 % de la imagen y no para. Es lo que miran las teles (LG solo exceptúa el vídeo a pantalla completa).
 *  2. Bloqueo oficial (Wake Lock), donde exista: https o `localhost`.
 *  3. En aplicaciones Samsung, su propia orden para desactivar el salvapantallas.
 * Se repasa cada pocos segundos y cuenta también si el vídeo AVANZA, no solo si dice estar en marcha.
 */
type Cerrojo = { released: boolean };
type ConCerrojo = Navigator & { wakeLock?: { request: (t: 'screen') => Promise<Cerrojo> }; mediaSession?: { playbackState: string } };
type Samsung = Window & { webapis?: { appcommon?: { setScreenSaver: (n: number, si: () => void, no: () => void) => void; AppCommonScreenSaverState?: { SCREEN_SAVER_OFF: number } } } };

export type EstadoVigia = { readonly cerrojo: boolean; readonly video: boolean; readonly desde: number };
export type Vigia = { readonly arranca: () => void; readonly estado: () => EstadoVigia };

export const vigia = (video: HTMLVideoElement): Vigia => {
  let activo = false;
  let tocado = false;
  let cerrojo: Cerrojo | null = null;
  let pedido = -1e9;
  let posicion = -1;
  let parado = 0;
  let avanza = false;
  let desde = 0;

  const pide = (): void => {
    const w = (navigator as ConCerrojo).wakeLock;
    /* En algunas LG la petición se queda colgada para siempre: se reintenta cada medio minuto. */
    if (!w || document.hidden || (cerrojo && !cerrojo.released) || performance.now() - pedido < 30_000) return;
    pedido = performance.now();
    w.request('screen').then((c) => { cerrojo = c; }, () => { pedido = performance.now() - 25_000; });
  };
  const samsung = (): void => {
    try {
      const a = (window as Samsung).webapis?.appcommon;
      if (a) a.setScreenSaver(a.AppCommonScreenSaverState?.SCREEN_SAVER_OFF ?? 0, () => undefined, () => undefined);
    } catch { /* solo existe en aplicaciones instaladas */ }
  };
  const reproduce = (): void => {
    if (!video.paused || document.hidden) return;
    const p = video.play() as Promise<void> | undefined;
    if (p) p.then(() => {
      const s = (navigator as ConCerrojo).mediaSession;
      if (s) s.playbackState = 'playing';
    }, () => {
      if (video.muted) return;
      video.muted = true;
      reproduce();
    });
  };
  const repasa = (): void => {
    if (!activo) return;
    avanza = !video.paused && video.currentTime !== posicion;
    posicion = video.currentTime;
    if (avanza) { parado = 0; if (!desde) desde = Date.now(); }
    else if (!document.hidden) {
      parado += 1;
      /* Tres repasos sin avanzar: el reproductor se ha quedado colgado. */
      if (parado % 3 === 0 && !video.paused) { video.load(); }
    }
    pide();
    reproduce();
  };
  const toque = (): void => {
    if (!activo) return;
    if (!tocado) { tocado = true; samsung(); }
    if (video.muted) video.muted = false;
    reproduce();
    pide();
  };

  setInterval(repasa, 4000);
  document.addEventListener('visibilitychange', () => { pedido = -1e9; repasa(); });
  document.addEventListener('pointerdown', toque);
  document.addEventListener('keydown', toque);
  video.addEventListener('pause', () => setTimeout(reproduce, 300));
  video.addEventListener('ended', () => { video.currentTime = 0; reproduce(); });

  return {
    arranca: () => { if (activo) return; activo = true; samsung(); pide(); reproduce(); setTimeout(repasa, 800); },
    estado: () => ({ cerrojo: cerrojo !== null && !cerrojo.released, video: !video.paused && (avanza || desde === 0), desde }),
  };
};
