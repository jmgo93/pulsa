import { modos } from '../modos/indice.ts';
import type { ModoOpaco } from '../modos/indice.ts';
import { FRASES, estilo, guion } from './lectura.ts';
import type { Trozo } from './lectura.ts';
import { anulaPregunta, apunta, reparte, total } from './puntos.ts';
import type { Ajustes, ContextoPregunta, Entorno, Fase, Id, Jugador, ModoId, MotivoPausa, Mundo, Pregunta, PreguntaViva, Sala, VeladaId } from './tipos.ts';

export const MAX_JUGADORES = 40;
const PREPARAR_MIN_MS = 1800;
const PREPARAR_MAX_MS = 8000;

export const VELADAS: Readonly<Record<VeladaId, readonly { readonly modo: ModoId; readonly n: number }[]>> = {
  corta: [{ modo: 'todos', n: 6 }, { modo: 'pulsador', n: 4 }],
  larga: [{ modo: 'todos', n: 8 }, { modo: 'pulsador', n: 6 }, { modo: 'todos', n: 6 }],
  todos: [{ modo: 'todos', n: 10 }],
  pulsador: [{ modo: 'pulsador', n: 10 }],
};

export const AJUSTES: Ajustes = {
  estilo: 'normal', leeExplicacion: true, volumen: { voz: 1, musica: 0.5, efectos: 0.8 }, restar: false, peques: false, automatico: true, segundos: 15, velada: 'corta',
};

export const salaNueva = (codigo: string): Sala => ({
  codigo, jugadores: [], anfitrion: null, ajustes: AJUSTES, fase: 'sala', desde: 0, hasta: null, rondas: [], ronda: 0, indice: 0, estadoModo: null, abierto: 0,
  lectura: null, clips: {}, libro: [], rachas: {}, rachasAntes: {}, puestosAntes: {}, pausa: null, pausado: 0, vistas: [], aviso: null,
});

/** La hora de juego se congela en pausa: por eso ningún plazo hay que corregirlo al seguir. */
export const horaJuego = (s: Sala, ahora: number): number => (s.pausa?.en ?? ahora) - s.pausado;

export const preguntaActual = (s: Sala): PreguntaViva | null => s.rondas[s.ronda]?.preguntas[s.indice] ?? null;
export const modoActual = (s: Sala): ModoOpaco | null => {
  const r = s.rondas[s.ronda];
  return r ? modos[r.modo] : null;
};
export const numeroPregunta = (s: Sala): number => s.rondas.slice(0, s.ronda).reduce((n, r) => n + r.preguntas.length, 0) + s.indice;
export const totalPreguntas = (s: Sala): number => s.rondas.reduce((n, r) => n + r.preguntas.length, 0);
export const compiten = (s: Sala): readonly Jugador[] => s.jugadores.filter((j) => !j.presenta);
const presentes = (s: Sala): readonly Id[] => compiten(s).filter((j) => j.conectado).map((j) => j.id);

export const puestos = (s: Sala): Readonly<Record<Id, number>> => {
  const t = compiten(s).map((j) => ({ id: j.id, p: total(s.libro, j.id) }));
  return Object.fromEntries(t.map((x) => [x.id, 1 + t.filter((y) => y.p > x.p).length]));
};

export const contexto = (s: Sala, ent: Entorno): ContextoPregunta | null => {
  const pregunta = preguntaActual(s);
  return pregunta && { pregunta, ahora: horaJuego(s, ent.mundo.ahora), abierto: s.abierto, segundos: s.ajustes.segundos, jugadores: presentes(s), ventanaMs: ent.ventanaMs, azar: ent.mundo.azar };
};

const baraja = <T>(xs: readonly T[], azar: Mundo['azar']): readonly T[] => {
  const r = [...xs];
  for (let i = r.length - 1; i > 0; i--) {
    const j = azar(i + 1);
    [r[i], r[j]] = [r[j] as T, r[i] as T];
  }
  return r;
};

const aviva = (p: Pregunta, azar: Mundo['azar']): PreguntaViva => {
  const opciones = baraja(p.opciones, azar);
  return { id: p.id, texto: p.texto, opciones, correcta: opciones.indexOf(p.opciones[0]), explicacion: p.explicacion, tema: p.tema };
};

/** Primero lo no visto; si no llega, lo que hace más tiempo que salió. Después, de fácil a difícil y sin repetir tema seguido. */
const elige = (banco: readonly Pregunta[], vistas: readonly Id[], n: number, azar: Mundo['azar']): readonly Pregunta[] => {
  const nuevas = baraja(banco.filter((p) => !vistas.includes(p.id)), azar);
  const viejas = vistas.flatMap((v) => banco.filter((p) => p.id === v));
  const quedan = [...nuevas, ...viejas].slice(0, n).sort((a, b) => a.dificultad - b.dificultad);
  const orden: Pregunta[] = [];
  while (quedan.length > 0) {
    const i = quedan.findIndex((p) => p.tema !== orden[orden.length - 1]?.tema);
    orden.push(...quedan.splice(Math.max(0, i), 1));
  }
  return orden;
};

const a = (s: Sala, fase: Fase, ahora: number, dura: number | null): Sala => ({ ...s, fase, desde: ahora, hasta: dura === null ? null : ahora + dura, aviso: null });

const habla = (s: Sala, trozos: readonly Trozo[], inicio: number, ent: Entorno, suma = false): Sala => {
  const g = guion(trozos, inicio, s.ajustes.estilo, ent.fonoteca, ent.mundo.id, s.clips);
  return { ...s, lectura: g.lectura, clips: suma ? { ...s.clips, ...g.clips } : g.clips };
};

const presenta = (s: Sala, t: number, ent: Entorno): Sala => {
  const m = modoActual(s);
  if (!m) return s;
  const h = habla(s, [{ papel: 'frase', texto: m.voz }], t + 900, ent);
  return a(h, 'presentacion', t, Math.max(6000, (h.lectura?.fin ?? t) - t + 800));
};

const guionPregunta = (s: Sala, inicio: number, ent: Entorno): Sala => {
  const p = preguntaActual(s);
  const m = modoActual(s);
  if (!p || !m) return s;
  const e = estilo(s.ajustes.estilo);
  return habla(
    s,
    [
      { papel: 'pregunta', texto: p.texto, pausa: e.pausa + 250 },
      ...(m.leeOpciones && e.opciones ? p.opciones.map((texto, indice): Trozo => ({ papel: 'opcion', indice, texto })) : []),
    ],
    inicio,
    ent,
  );
};

const prepara = (s: Sala, t: number, ent: Entorno): Sala => {
  const ultima = numeroPregunta(s) === totalPreguntas(s) - 1 && totalPreguntas(s) > 1;
  const h = guionPregunta({ ...s, estadoModo: modoActual(s)?.inicia() ?? null, abierto: 0, clips: {} }, t, ent);
  const conFrase = ultima ? habla(h, [{ papel: 'frase', texto: FRASES.ultima }], t + 200, ent, true) : { ...h, lectura: null };
  /* Los clips de la pregunta viajan ya para precargarse; la pantalla avisa con `lista`. */
  return a(conFrase, 'preparar', t, PREPARAR_MAX_MS);
};

const lee = (s: Sala, t: number, ent: Entorno): Sala => {
  const h = guionPregunta(s, t + 500, ent);
  /* En los modos de pulsador vale desde que se ve la pregunta: si el botón está activo, pulsar no puede ser «demasiado pronto». */
  return a({ ...h, abierto: modoActual(s)?.enLectura ? t : t + 500 }, 'leer', t, (h.lectura?.fin ?? t) - t);
};

const abre = (s: Sala, t: number, corta: boolean): Sala => a({ ...s, abierto: corta ? s.abierto : t, lectura: null, clips: {} }, 'abrir', t, 0);

const revela = (s: Sala, t: number, ent: Entorno): Sala => {
  const p = preguntaActual(s);
  const c = contexto(s, ent);
  const m = modoActual(s);
  if (!p || !c || !m) return s;
  const b = reparte(m.resultados(s.estadoModo, c), c.jugadores, s.rachas, numeroPregunta(s), !m.enLectura, s.ajustes.restar);
  const anotada: Sala = { ...s, puestosAntes: s.libro.length ? puestos(s) : {}, rachasAntes: s.rachas, rachas: b.rachas, libro: apunta(s.libro, b.apuntes) };
  const h = habla(
    anotada,
    [
      { papel: 'frase', texto: FRASES.correcta, pausa: s.ajustes.estilo === 'suspense' ? 1200 : 120 },
      { papel: 'solucion', texto: p.opciones[p.correcta] ?? '', pausa: 500 },
      ...(s.ajustes.leeExplicacion && p.explicacion ? [{ papel: 'explicacion' as const, texto: p.explicacion }] : []),
    ],
    t + 500,
    ent,
  );
  return a(h, 'revelar', t, Math.max(5500, (h.lectura?.fin ?? t) - t + 1200));
};

const siguientePregunta = (s: Sala, t: number, ent: Entorno): Sala => {
  const r = s.rondas[s.ronda];
  if (r && s.indice + 1 < r.preguntas.length) return prepara({ ...s, indice: s.indice + 1 }, t, ent);
  if (s.ronda + 1 < s.rondas.length) return presenta({ ...s, ronda: s.ronda + 1, indice: 0 }, t, ent);
  return podio(s, t, ent);
};

const podio = (s: Sala, t: number, ent: Entorno): Sala => a(habla(s, [{ papel: 'frase', texto: FRASES.podio }], t + 300, ent), 'podio', t, null);

/** Revisa si la pregunta debe cortar la lectura, cerrarse o cambiar de plazo. */
const asienta = (s: Sala, ent: Entorno): Sala => {
  const m = modoActual(s);
  const c = contexto(s, ent);
  if (!m || !c || (s.fase !== 'leer' && s.fase !== 'abrir')) return s;
  if (s.fase === 'leer') return m.cortaLectura(s.estadoModo) ? asienta(abre(s, c.ahora, true), ent) : s;
  return m.terminado(s.estadoModo, c) ? a(s, 'cerrar', c.ahora, estilo(s.ajustes.estilo).dramaMs) : { ...s, hasta: m.plazo(s.estadoModo, c) };
};

/** Un paso cuando vence el plazo. `forzado`: el presentador pide seguir ya. */
const paso = (s: Sala, ent: Entorno, forzado: boolean): Sala => {
  const t = horaJuego(s, ent.mundo.ahora);
  const m = modoActual(s);
  const c = contexto(s, ent);
  switch (s.fase) {
    case 'sala':
    case 'podio':
      return { ...s, hasta: null };
    case 'presentacion':
      return prepara(s, t, ent);
    case 'preparar':
      return lee(s, t, ent);
    case 'leer':
      return asienta(abre(s, t, false), ent);
    case 'abrir':
      if (!m || !c) return s;
      return forzado ? a(s, 'cerrar', t, estilo(s.ajustes.estilo).dramaMs) : asienta({ ...s, estadoModo: m.vence(s.estadoModo, c) }, ent);
    case 'cerrar':
      return revela(s, t, ent);
    case 'revelar':
      return a({ ...s, lectura: null, clips: {} }, 'puntos', t, 5500);
    case 'puntos':
      return siguientePregunta(s, t, ent);
  }
};

const FASES_MANUALES: readonly Fase[] = ['revelar', 'puntos'];
const espera = (s: Sala): boolean => !s.ajustes.automatico && FASES_MANUALES.includes(s.fase);

export const avanza = (s: Sala, ent: Entorno): Sala => {
  let x = s;
  for (let i = 0; i < 20 && x.pausa === null && x.hasta !== null && !espera(x) && horaJuego(x, ent.mundo.ahora) >= x.hasta; i++) x = paso(x, ent, false);
  return x;
};
/** Milisegundos hasta el próximo cambio, o null si nada corre. */
export const falta = (s: Sala, ahora: number): number | null => (s.pausa !== null || s.hasta === null || espera(s) ? null : Math.max(0, s.hasta - horaJuego(s, ahora)));

export const siguiente = (s: Sala, ent: Entorno): Sala => (s.pausa ? s : paso(s, ent, true));

export const pantallaLista = (s: Sala, clave: number, ent: Entorno): Sala => {
  if (s.fase !== 'preparar' || clave !== numeroPregunta(s) || s.hasta === null) return s;
  const min = Math.max(s.desde + PREPARAR_MIN_MS, s.lectura?.fin ?? 0);
  return avanza({ ...s, hasta: Math.min(s.hasta, min) }, ent);
};

export const empieza = (s: Sala, ent: Entorno): Sala => {
  if ((s.fase !== 'sala' && s.fase !== 'podio') || presentes(s).length === 0) return s;
  const plan = VELADAS[s.ajustes.velada];
  const apto = ent.banco.filter((p) => !s.ajustes.peques || p.edadMinima <= 8);
  const elegidas = elige(apto, s.vistas, plan.reduce((n, r) => n + r.n, 0), ent.mundo.azar);
  if (elegidas.length === 0) return { ...s, aviso: 'No hay preguntas para jugar.' };
  let desde = 0;
  const rondas = plan
    .map((r) => ({ modo: r.modo, preguntas: elegidas.slice(desde, (desde += r.n)).map((p) => aviva(p, ent.mundo.azar)) }))
    .filter((r) => r.preguntas.length > 0);
  const ids = elegidas.map((p) => p.id);
  return presenta(
    { ...s, rondas, ronda: 0, indice: 0, libro: [], rachas: {}, rachasAntes: {}, puestosAntes: {}, vistas: [...s.vistas.filter((v) => !ids.includes(v)), ...ids], pausa: null, pausado: 0 },
    ent.mundo.ahora,
    ent,
  );
};

export const actua = (s: Sala, quien: Id, accion: unknown, en: number, ent: Entorno): Sala => {
  const m = modoActual(s);
  const c = contexto(s, ent);
  const j = s.jugadores.find((x) => x.id === quien);
  if (!m || !c || !j || j.presenta || s.pausa) return s;
  const leida = m.lee(accion);
  if (leida === null) return s;
  if (s.fase === 'preparar') return m.enLectura ? { ...s, estadoModo: m.anticipa(s.estadoModo, quien, c) } : s;
  if (s.fase !== 'abrir' && !(s.fase === 'leer' && m.enLectura)) return s;
  const hora = en - s.pausado;
  if (s.fase === 'leer' && hora < s.abierto) return { ...s, estadoModo: m.anticipa(s.estadoModo, quien, c) };
  return asienta({ ...s, estadoModo: m.aplica(s.estadoModo, leida, quien, hora, c) }, ent);
};

export const pausa = (s: Sala, motivo: MotivoPausa, ahora: number): Sala => (s.pausa || s.fase === 'sala' || s.fase === 'podio' ? s : { ...s, pausa: { en: ahora, motivo } });
export const sigue = (s: Sala, ahora: number): Sala => (s.pausa ? { ...s, pausado: s.pausado + (ahora - s.pausa.en), pausa: null } : s);

export const repite = (s: Sala, ent: Entorno): Sala => {
  const m = modoActual(s);
  const c = contexto(s, ent);
  if (s.pausa || !m || !c || (s.fase !== 'leer' && s.fase !== 'abrir')) return { ...s, aviso: 'Solo se puede repetir mientras se responde.' };
  const v = m.vista(s.estadoModo, null, false, c);
  const empezada = v.tipo === 'todos' ? v.respondieron.length > 0 : v.turno !== null || v.rebote || m.cortaLectura(s.estadoModo);
  return empezada ? { ...s, aviso: 'Ya hay respuestas: no se puede repetir.' } : lee(s, c.ahora, ent);
};

/** Quita la pregunta: si ya había dado puntos, los devuelve con apuntes contrarios. */
export const anula = (s: Sala, ent: Entorno): Sala => {
  if (s.pausa || ['sala', 'podio', 'presentacion'].includes(s.fase)) return s;
  const puntuada = s.fase === 'revelar' || s.fase === 'puntos';
  return siguientePregunta(puntuada ? { ...s, libro: anulaPregunta(s.libro, numeroPregunta(s)), rachas: s.rachasAntes } : s, horaJuego(s, ent.mundo.ahora), ent);
};

export const termina = (s: Sala, ent: Entorno): Sala => (s.fase === 'sala' || s.fase === 'podio' ? s : podio(sigue(s, ent.mundo.ahora), horaJuego(sigue(s, ent.mundo.ahora), ent.mundo.ahora), ent));
export const aSala = (s: Sala): Sala => (s.fase === 'podio' ? { ...a({ ...s, lectura: null, clips: {}, rondas: [], libro: [], rachas: {} }, 'sala', 0, null) } : s);

export const suma = (s: Sala, para: Id, puntos: number): Sala =>
  s.fase === 'sala' || !compiten(s).some((j) => j.id === para) ? s : { ...s, libro: apunta(s.libro, [{ pregunta: null, para, puntos, motivo: 'manual' }]) };

export const entra = (s: Sala, j: Omit<Jugador, 'conectado' | 'presenta'>): Sala | null =>
  s.jugadores.length >= MAX_JUGADORES ? null : { ...s, jugadores: [...s.jugadores, { ...j, conectado: true, presenta: false }], anfitrion: s.anfitrion ?? j.id };

export const conecta = (s: Sala, id: Id, conectado: boolean): Sala => ({ ...s, jugadores: s.jugadores.map((j) => (j.id === id ? { ...j, conectado } : j)) });
export const sale = (s: Sala, id: Id): Sala => {
  const jugadores = s.jugadores.filter((j) => j.id !== id);
  return { ...s, jugadores, anfitrion: s.anfitrion === id ? (jugadores.find((j) => j.conectado)?.id ?? jugadores[0]?.id ?? null) : s.anfitrion };
};
/** Si quien manda se ha ido, hereda el mando otra persona conectada. */
export const hereda = (s: Sala): Sala => {
  const otro = s.jugadores.find((j) => j.conectado);
  return s.jugadores.some((j) => j.id === s.anfitrion && j.conectado) || !otro ? s : { ...s, anfitrion: otro.id };
};
/** Presentar da acceso a la solución, así que durante la partida no se puede volver a competir. */
export const presentador = (s: Sala, id: Id, presenta: boolean): Sala =>
  !presenta && s.fase !== 'sala' && s.fase !== 'podio' ? { ...s, aviso: 'Podrás volver a jugar cuando acabe la partida.' } : { ...s, jugadores: s.jugadores.map((j) => (j.id === id ? { ...j, presenta } : j)) };
export { asienta };
