import type { LecturaViva } from '../dominio/tipos.ts';
import { trae } from '../web/trae.ts';
import { estira } from './estira.ts';

export type Musica = 'sala' | 'pensar' | 'pulsador' | 'lluvia' | 'escalera' | 'bomba' | 'podio' | null;
export type Efecto = 'acierto' | 'fallo' | 'pulso' | 'tiempo' | 'tic' | 'entra' | 'redoble' | 'sube' | 'estalla';
type VentanaAudio = Window & { webkitAudioContext?: typeof AudioContext };

export type Sonido = {
  readonly enciende: () => void;
  readonly suena: () => boolean;
  /** Lo que ha dicho la voz grabada, para comprobarlo en cada tele: frases, cuántas a otro ritmo y lo que más ha tardado en prepararse una. */
  readonly dicho: () => { readonly frases: number; readonly estiradas: number; readonly peorMs: number };
  readonly volumen: (v: { voz: number; musica: number; efectos: number }) => void;
  readonly musica: (m: Musica) => void;
  readonly efecto: (e: Efecto) => void;
  /** Cada persona saluda con su propia nota. */
  readonly saludo: (n: number) => void;
  readonly precarga: (ids: readonly string[], lista: () => void) => void;
  /** `ahora`: hora de juego. Reanuda a mitad de frase si hace falta. */
  readonly lee: (l: LecturaViva, ahora: () => number) => void;
  readonly calla: () => void;
};

type Tema = { readonly bpm: number; readonly bajo: readonly number[]; readonly voz: readonly number[]; readonly onda: OscillatorType; readonly bombo: readonly number[]; readonly caja: readonly number[] };
/* Sintonías propias, escritas en semicorcheas. -99 = silencio. Notas en semitonos sobre do. */
const _ = -99;
const TEMAS: Readonly<Record<Exclude<Musica, null>, Tema>> = {
  sala: { bpm: 104, onda: 'triangle', bajo: [0, _, _, _, 7, _, _, _, 0, _, _, _, 7, _, 5, _, 5, _, _, _, 0, _, _, _, 7, _, _, _, 11, _, 7, _],
    voz: [12, _, 16, _, 19, _, 16, 17, _, 16, _, 14, 12, _, _, _, 17, _, 21, _, 24, _, 21, 19, _, 17, _, 16, 14, _, 11, _], bombo: [0, 8, 16, 24], caja: [4, 12, 20, 28, 30] },
  pensar: { bpm: 112, onda: 'sine', bajo: [-3, _, _, -3, _, _, 4, _, -3, _, _, -3, _, _, 7, _, -7, _, _, -7, _, _, 0, _, -5, _, _, -5, _, _, 2, _],
    voz: [_, _, 21, _, _, 24, _, _, _, _, 21, _, _, 28, _, _, _, _, 21, _, _, 24, _, _, _, _, 19, _, _, 23, _, _], bombo: [0, 8, 16, 24], caja: [] },
  pulsador: { bpm: 126, onda: 'square', bajo: [-3, _, -3, _, -3, _, -3, 0, -3, _, -3, _, -3, _, -5, -4], voz: [_], bombo: [0, 4, 8, 12], caja: [] },
  lluvia: { bpm: 158, onda: 'triangle', bajo: [0, _, 0, _, 3, _, 5, _, 0, _, 0, _, 7, _, 5, 3], voz: [12, _, 15, 17, _, 19, _, 17, 12, _, 15, 17, _, 22, 19, _], bombo: [0, 4, 8, 12], caja: [4, 12] },
  bomba: { bpm: 100, onda: 'square', bajo: [-12, _, _, _, -12, _, _, _, -11, _, _, _, -12, _, _, _], voz: [_, _, _, _, _, _, 12, _, _, _, _, _, _, _, 13, _], bombo: [0, 8], caja: [] },
  escalera: { bpm: 84, onda: 'sine', bajo: [-5, _, _, _, -5, _, _, _, -5, _, _, _, -5, _, _, -4, -5, _, _, _, -5, _, _, _, -8, _, _, _, -8, _, _, -7],
    voz: [_, _, _, _, 19, _, _, _, _, _, _, _, 20, _, _, _, _, _, _, _, 19, _, _, _, _, _, _, _, 15, _, _, _], bombo: [0, 2, 16, 18], caja: [] },
  podio: { bpm: 120, onda: 'sawtooth', bajo: [0, _, 0, 0, 7, _, 7, _, 5, _, 5, 5, 7, _, 11, _], voz: [12, 12, 12, _, 16, _, 19, _, 17, 17, 17, _, 23, _, 24, _], bombo: [0, 4, 8, 12], caja: [4, 12, 14] },
};
const hz = (semitono: number): number => 261.63 * Math.pow(2, semitono / 12);

export type TraeVoz = (clip: string) => Promise<ArrayBuffer>;
export const vozServidor: TraeVoz = (id) => trae(`/voz/${id}`);

export const creaSonido = (traeVoz: TraeVoz): Sonido => {
  const Clase = window.AudioContext || (window as VentanaAudio).webkitAudioContext;
  const ctx = Clase ? new Clase() : null;
  /* Antes de Chrome 41 el audio no tiene estado ni se puede reanudar: suena siempre. */
  const enMarcha = (): boolean => ctx !== null && ((ctx.state as string | undefined) ?? 'running') === 'running';
  const canal = (v: number): GainNode | null => {
    if (!ctx) return null;
    const g = ctx.createGain();
    g.gain.value = v;
    g.connect(ctx.destination);
    return g;
  };
  const cVoz = canal(1);
  const cMusica = canal(0.5);
  const cEfectos = canal(0.8);
  const baja = ctx && cMusica ? ctx.createGain() : null;
  if (baja && cMusica) baja.connect(cMusica);

  const audios: Record<string, AudioBuffer> = {};
  const fuentes: Record<string, AudioBufferSourceNode> = {};
  const temporizadores: number[] = [];
  let hablando = '';
  let tema: Musica = null;
  let paso = 0;
  let proximo = 0;

  const nota = (destino: AudioNode | null, f: number, en: number, dura: number, fuerza: number, onda: OscillatorType, hasta = f): void => {
    if (!ctx || !destino) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = onda;
    o.frequency.setValueAtTime(f, en);
    if (hasta !== f) o.frequency.exponentialRampToValueAtTime(hasta, en + dura);
    g.gain.setValueAtTime(0.0001, en);
    g.gain.linearRampToValueAtTime(fuerza, en + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, en + dura);
    o.connect(g);
    g.connect(destino);
    o.start(en);
    o.stop(en + dura + 0.02);
  };
  const ruido = (destino: AudioNode | null, en: number, dura: number, fuerza: number, corte: number): void => {
    if (!ctx || !destino) return;
    const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dura), ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
    const s = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    f.type = 'highpass';
    f.frequency.value = corte;
    g.gain.value = fuerza;
    s.buffer = b;
    s.connect(f);
    f.connect(g);
    g.connect(destino);
    s.start(en);
  };

  setInterval(() => {
    if (!ctx || !tema || !enMarcha()) return;
    const t = TEMAS[tema];
    const semi = 60 / t.bpm / 4;
    if (proximo < ctx.currentTime) proximo = ctx.currentTime + 0.05;
    while (proximo < ctx.currentTime + 0.35) {
      const b = t.bajo[paso % t.bajo.length] ?? _;
      const v = t.voz[paso % t.voz.length] ?? _;
      if (b !== _) nota(baja, hz(b - 24), proximo, semi * 1.9, 0.34, 'triangle');
      if (v !== _) nota(baja, hz(v), proximo, semi * 2.2, t.onda === 'sawtooth' || t.onda === 'square' ? 0.06 : 0.16, t.onda);
      if (t.bombo.indexOf(paso % 32) >= 0 || t.bombo.indexOf(paso % 16) >= 0) nota(baja, 120, proximo, 0.16, 0.4, 'sine', 45);
      if (t.caja.indexOf(paso % 32) >= 0) ruido(baja, proximo, 0.09, 0.12, 2500);
      else if (paso % 2 === 0) ruido(baja, proximo, 0.03, 0.045, 7000);
      paso += 1;
      proximo += semi;
    }
  }, 90);

  const vozNavegador = (): SpeechSynthesisVoice | null => {
    if (!('speechSynthesis' in window)) return null;
    const vs = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().indexOf('es') === 0);
    return vs.filter((v) => /es.es/i.test(v.lang))[0] ?? vs[0] ?? null;
  };

  const calla = (): void => {
    hablando = '';
    temporizadores.splice(0).forEach((t) => clearTimeout(t));
    Object.keys(fuentes).forEach((k) => {
      try { fuentes[k]?.stop(); } catch { /* aún no había empezado */ }
      delete fuentes[k];
    });
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    if (ctx && baja) { baja.gain.cancelScheduledValues(ctx.currentTime); baja.gain.setTargetAtTime(1, ctx.currentTime, 0.25); }
  };

  const prepara = (id: string): Promise<void> => {
    if (!ctx || audios[id]) return Promise.resolve();
    return traeVoz(id)
      .then((b) => new Promise<void>((si, no) => {
        /* Según la versión, avisa por aquí, por la promesa que devuelve o por las dos. */
        const p = ctx.decodeAudioData(b, (a) => { audios[id] = a; si(); }, () => no(new Error('formato'))) as Promise<unknown> | undefined;
        if (p) p.catch(() => no(new Error('formato')));
      }));
  };

  /** La misma grabación, más deprisa o más despacio. Se guarda: al repetir la pregunta ya está hecha. */
  const estiradas: Record<string, AudioBuffer> = {};
  const dicho = { frases: 0, estiradas: 0, peorMs: 0 };
  const aRitmo = (id: string, b: AudioBuffer, velocidad: number): AudioBuffer => {
    const ya = estiradas[id];
    if (ya || !ctx) return ya ?? b;
    const antes = Date.now();
    const y = estira(b.getChannelData(0), velocidad, b.sampleRate);
    dicho.estiradas += 1;
    dicho.peorMs = Math.max(dicho.peorMs, Date.now() - antes);
    const nueva = ctx.createBuffer(1, Math.max(1, y.length), b.sampleRate);
    nueva.getChannelData(0).set(y);
    return (estiradas[id] = nueva);
  };

  const ANTELACION_MS = 1500;
  const ESTILO_VOZ = { lento: 0.82, normal: 1, rapido: 1.3, ametralladora: 1.6 } as const;
  const lee = (l: LecturaViva, ahora: () => number): void => {
    calla();
    hablando = l.clave;
    if (!ctx || !cVoz) return;
    const suena = l.piezas.some((p) => p.en + p.ms > ahora());
    if (suena && baja) baja.gain.setTargetAtTime(0.22, ctx.currentTime, 0.12);
    /** Sin grabación, o si no se puede abrir, lo lee la voz del navegador. */
    const habla = (p: LecturaViva['piezas'][number]): void => {
      const voz = vozNavegador();
      if (!voz || cVoz.gain.value === 0) return;
      temporizadores.push(window.setTimeout(() => {
        const u = new SpeechSynthesisUtterance(p.texto);
        u.voice = voz;
        u.lang = voz.lang;
        u.rate = ESTILO_VOZ[l.ritmo];
        u.volume = Math.min(1, cVoz.gain.value);
        speechSynthesis.speak(u);
      }, Math.max(0, p.en - ahora())));
    };
    l.piezas.forEach((p, i) => {
      if (p.en + p.ms <= ahora()) return;
      const clip = p.clip;
      if (clip) {
        const pon = (): void => {
          const original = audios[clip];
          if (hablando !== l.clave || !original) return;
          const b = p.estira ? aRitmo(clip, original, p.estira) : original;
          const retraso = (p.en - ahora()) / 1000;
          const salto = Math.max(0, -retraso);
          if (salto >= b.duration) return;
          const s = ctx.createBufferSource();
          s.buffer = b;
          s.connect(cVoz);
          s.start(ctx.currentTime + Math.max(0, retraso), salto);
          dicho.frases += 1;
          fuentes[`${l.clave}${i}`] = s;
        };
        prepara(clip).then(() => {
          /* Cambiar el ritmo cuesta trabajo: cada frase, poco antes de que le toque, y no todas de golpe. */
          const falta = p.estira && !estiradas[clip] ? p.en - ahora() - ANTELACION_MS : 0;
          if (falta > 0) temporizadores.push(window.setTimeout(pon, falta)); else pon();
        }, () => { if (hablando === l.clave && p.en + p.ms > ahora()) habla(p); });
        return;
      }
      habla(p);
    });
    temporizadores.push(window.setTimeout(() => { if (baja) baja.gain.setTargetAtTime(1, ctx.currentTime, 0.4); }, Math.max(0, l.fin - ahora())));
  };

  const efecto = (e: Efecto): void => {
    if (!ctx || !enMarcha()) return;
    const t = ctx.currentTime;
    const toca = (ns: readonly number[], cada: number, dura: number, f: number, onda: OscillatorType): void => ns.forEach((n, i) => nota(cEfectos, hz(n), t + i * cada, dura, f, onda));
    switch (e) {
      case 'acierto': return toca([12, 16, 19, 24], 0.09, 0.5, 0.25, 'triangle');
      case 'fallo': return toca([3, 0, -4], 0.16, 0.45, 0.22, 'triangle');
      case 'pulso': nota(cEfectos, 880, t, 0.5, 0.35, 'square', 420); return ruido(cEfectos, t, 0.12, 0.3, 1200);
      case 'tiempo': return toca([7, 7, 0], 0.13, 0.4, 0.25, 'square');
      case 'tic': return nota(cEfectos, 1250, t, 0.06, 0.25, 'square');
      case 'entra': return toca([12, 19], 0.08, 0.3, 0.2, 'triangle');
      case 'sube': return toca([0, 4, 7, 12, 16], 0.05, 0.22, 0.14, 'triangle');
      case 'estalla': nota(cEfectos, 160, t, 1.1, 0.6, 'sawtooth', 28); ruido(cEfectos, t, 0.9, 0.7, 60); return ruido(cEfectos, t + 0.12, 1.4, 0.35, 400);
      case 'redoble': for (let i = 0; i < 14; i++) ruido(cEfectos, t + i * 0.065, 0.07, 0.08 + i * 0.012, 900);
    }
  };

  if ('speechSynthesis' in window) speechSynthesis.getVoices();
  return {
    enciende: () => { if (ctx && !enMarcha()) void ctx.resume(); },
    suena: enMarcha,
    dicho: () => dicho,
    volumen: (v) => { if (cVoz) cVoz.gain.value = v.voz; if (cMusica) cMusica.gain.value = v.musica * 0.8; if (cEfectos) cEfectos.gain.value = v.efectos; },
    musica: (m) => { if (m !== tema) { tema = m; paso = 0; proximo = 0; } },
    efecto,
    saludo: (n) => { if (ctx && enMarcha()) [0, 5].forEach((d, i) => nota(cEfectos, hz([0, 2, 4, 7, 9, 12, 14, 16][Math.max(0, n) % 8] as number + 5 + d), ctx.currentTime + i * 0.09, 0.22, 0.16, 'triangle')); },
    precarga: (ids, lista) => {
      Object.keys(audios).forEach((k) => { if (ids.indexOf(k) < 0) { delete audios[k]; delete estiradas[k]; } });
      void Promise.all(ids.map((i) => prepara(i).catch(() => undefined))).then(lista);
    },
    lee,
    calla,
  };
};
