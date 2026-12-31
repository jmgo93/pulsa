import { modos } from '../modos/indice.ts';
import type { ModoOpaco } from '../modos/indice.ts';
import { FRASES, cambiamos, estilo, guion } from './lectura.ts';
import type { Trozo } from './lectura.ts';
import { anulaPregunta, apunta, deEquipos, idEquipo, reparte, total } from './puntos.ts';
import type { Ajustes, ContextoPregunta, Entorno, EstiloLectura, Fase, Id, Jugador, ModoId, MotivoPausa, Mundo, Pregunta, PreguntaViva, Ronda, Sala } from './tipos.ts';
import { esLejana, huella } from './validar.ts';
import { NINGUNO, aptas, baraja, eligePreguntas, planDe, saltea } from './veladas.ts';

export const MAX_JUGADORES = 40;
const PREPARAR_MIN_MS = 1800;
const PREPARAR_RAFAGA_MS = 250;
const PREPARAR_MAX_MS = 8000;
const CERRAR_RAFAGA_MS = 150;
/** Lo ya preguntado que se recuerda. Da para muchas noches, y no llena la memoria del navegador. */
const MAX_VISTAS = 2500;

export const AJUSTES: Ajustes = {
  estilo: 'normal', leeExplicacion: true, volumen: { voz: 1, musica: 0.5, efectos: 0.8 }, restar: false, peques: false, automatico: true, segundos: 15, velocidad: true, alcanza: true, equipos: 0,
  velada: 'corta', propia: { ...NINGUNO, todos: 5, cifras: 2, pulsador: 3, lluvia: 10 }, fuente: 'todas', temas: [], epoca: null, nivel: 'mezcla', fotos: 'si', mezcla: false, musica: { fuente: 'juego', enlace: '' },
};

export const salaNueva = (codigo: string): Sala => ({
  codigo, jugadores: [], anfitrion: null, ajustes: AJUSTES, fase: 'sala', desde: 0, hasta: null, rondas: [], ronda: 0, indice: 0, estadoModo: null, estadoRonda: null, estadoRondaAntes: null, guardados: {}, fotosMal: 0, fotoVista: false, abierto: 0, extra: 0, prestado: null,
  lectura: null, clips: {}, libro: [], rachas: {}, rachasAntes: {}, puestosAntes: {}, pausa: null, pausado: 0, vistas: [], cargadas: [], aviso: null,
});
/** Una partida guardada por una versión anterior puede no traer todos los campos. */
export const restaura = (x: Partial<Sala>): Sala => {
  const base = salaNueva('');
  const s = { ...base, ...x, ajustes: { ...base.ajustes, ...x.ajustes, propia: { ...base.ajustes.propia, ...x.ajustes?.propia } } };
  /* Lo que trae cada cosa manda sobre lo que se le supone. */
  return { ...s, jugadores: s.jugadores.map((j) => ({ ...j, equipo: j.equipo ?? 0 })), cargadas: s.cargadas.map((p) => ({ ...{ credito: '', epoca: null, sobre: '' }, ...p })) };
};

/** La hora de juego se congela en pausa: por eso ningún plazo hay que corregirlo al seguir. */
export const horaJuego = (s: Sala, ahora: number): number => (s.pausa?.en ?? ahora) - s.pausado;

export const rondaActual = (s: Sala): Ronda | null => s.rondas[s.ronda] ?? null;
export const preguntaActual = (s: Sala): PreguntaViva | null => rondaActual(s)?.preguntas[s.indice] ?? null;
export const modoActual = (s: Sala): ModoOpaco | null => {
  const r = rondaActual(s);
  return r ? modos[r.modo] : null;
};
/** Número único de pregunta en toda la partida: es la clave del libro de puntos. */
export const numeroPregunta = (s: Sala): number => s.rondas.slice(0, s.ronda).reduce((n, r) => n + r.preguntas.length, 0) + s.indice;
export const totalPreguntas = (s: Sala): number => s.rondas.reduce((n, r) => n + r.preguntas.length, 0);
export const compiten = (s: Sala): readonly Jugador[] => s.jugadores.filter((j) => !j.presenta);
const presentes = (s: Sala): readonly Id[] => {
  const oro = rondaActual(s)?.oro;
  return compiten(s).filter((j) => j.conectado && (!oro || oro.includes(j.id))).map((j) => j.id);
};
export const segundosDe = (s: Sala): number => Math.max(3, (modoActual(s)?.segundos(s.ajustes.segundos) ?? s.ajustes.segundos) + s.extra);
const equiposDe = (s: Sala): Readonly<Record<Id, number>> | null => (s.ajustes.equipos ? Object.fromEntries(s.jugadores.map((j) => [j.id, j.equipo])) : null);

/** Puesto de cada uno. Empatar es compartir puesto. */
const clasifica = (s: Sala, ids: readonly Id[]): Readonly<Record<Id, number>> => {
  const t = ids.map((id) => ({ id, p: total(s.libro, id) }));
  return Object.fromEntries(t.map((x) => [x.id, 1 + t.filter((y) => y.p > x.p).length]));
};
export const equiposVivos = (s: Sala): readonly number[] => (s.ajustes.equipos ? Array.from({ length: s.ajustes.equipos }, (_, i) => i).filter((n) => compiten(s).some((j) => j.equipo === n)) : []);
export const puestos = (s: Sala): Readonly<Record<Id, number>> => ({ ...clasifica(s, compiten(s).map((j) => j.id)), ...clasifica(s, equiposVivos(s).map(idEquipo)) });

export const contexto = (s: Sala, ent: Entorno): ContextoPregunta | null => {
  const pregunta = preguntaActual(s);
  return pregunta && { pregunta, ahora: horaJuego(s, ent.mundo.ahora), abierto: s.abierto, segundos: segundosDe(s), jugadores: presentes(s), equipos: equiposDe(s), ventanaMs: ent.ventanaMs, azar: ent.mundo.azar };
};

const aviva = (p: Pregunta, mundo: Mundo): PreguntaViva => {
  const opciones = baraja(p.opciones, mundo.azar);
  return { id: p.id, texto: p.texto, opciones, correcta: p.numero ? -1 : opciones.indexOf(p.opciones[0] ?? ''), numero: p.numero, imagen: p.imagen ? mundo.id() : null, lejos: esLejana(p.imagen), credito: p.credito, aclara: p.aclara, explicacion: p.explicacion, tema: p.tema };
};

const a = (s: Sala, fase: Fase, ahora: number, dura: number | null): Sala => ({ ...s, fase, desde: ahora, hasta: dura === null ? null : ahora + dura, aviso: null });

/** Manda lo más concreto: la ráfaga, luego lo prestado por el presentador y, si no, lo de la sala. */
const estiloDe = (s: Sala): EstiloLectura => {
  const e = s.prestado?.estilo ?? s.ajustes.estilo;
  return modoActual(s)?.rafaga && e !== 'muda' ? 'ametralladora' : e;
};

const habla = (s: Sala, trozos: readonly Trozo[], inicio: number, ent: Entorno, suma = false): Sala => {
  const g = guion(trozos, inicio, estiloDe(s), ent.fonoteca, ent.mundo.id, s.clips);
  return { ...s, lectura: g.lectura, clips: suma ? { ...s.clips, ...g.clips } : g.clips };
};

/** Un trozo de un juego que ya ha salido en esta partida: se sigue donde se dejó y no se vuelve a explicar. */
export const otraVez = (s: Sala): boolean => { const r = rondaActual(s); return r?.trozoDe !== undefined && s.rondas.slice(0, s.ronda).some((x) => x.modo === r.modo); };

const presenta = (s: Sala, t: number, ent: Entorno): Sala => {
  const r = rondaActual(s);
  const m = modoActual(s);
  if (!m || !r) return s;
  const vuelve = otraVez(s);
  /* La regla se explica sin prisa, aunque el juego sea a toda velocidad. */
  const g = guion([{ papel: 'frase', texto: r.oro ? FRASES.oro : vuelve ? cambiamos(m.nombre) : m.voz }], t + (vuelve ? 400 : 900), s.ajustes.estilo, ent.fonoteca, ent.mundo.id, {});
  const regalo = r.oro || vuelve || !m.regalo ? [] : [...compiten(s).map((j) => j.id), ...equiposVivos(s).map(idEquipo)].map((para) => ({ pregunta: null, para, puntos: m.regalo, motivo: 'apuesta' as const }));
  const lista: Sala = { ...s, libro: apunta(s.libro, regalo), estadoRonda: vuelve && m.recuerda ? (s.guardados[r.modo] ?? null) : m.iniciaRonda(m.recuerda ? (r.trozoDe ?? r.preguntas.length) : r.preguntas.length, ent.mundo.azar), estadoRondaAntes: null, lectura: g.lectura, clips: g.clips };
  return a(lista, 'presentacion', t, Math.max(vuelve ? 3000 : 6000, g.lectura.fin - t + (vuelve ? 500 : 800)));
};

const guionPregunta = (s: Sala, inicio: number, ent: Entorno): Sala => {
  const p = preguntaActual(s);
  const m = modoActual(s);
  if (!p || !m) return s;
  const e = estilo(estiloDe(s));
  return habla(
    s,
    [
      { papel: 'pregunta', texto: p.texto, pausa: m.rafaga ? 0 : e.pausa + 250 },
      ...(m.leeOpciones && e.opciones ? p.opciones.map((texto, indice): Trozo => ({ papel: 'opcion', indice, texto })) : []),
    ],
    inicio,
    ent,
  );
};

const encadenada = (s: Sala): boolean => (modoActual(s)?.rafaga ?? false) && s.indice > 0;

const prepara = (s: Sala, t: number, ent: Entorno): Sala => {
  const ultima = numeroPregunta(s) === totalPreguntas(s) - 1 && totalPreguntas(s) > 1 && !encadenada(s) && !rondaActual(s)?.oro;
  const prestado = s.prestado && s.prestado.quedan > 0 ? { ...s.prestado, quedan: s.prestado.quedan - 1 } : null;
  const h = guionPregunta({ ...s, prestado, fotoVista: false, extra: 0, estadoModo: modoActual(s)?.inicia(s.estadoRonda, presentes(s)) ?? null, abierto: 0, clips: {} }, t, ent);
  const conFrase = ultima ? habla(h, [{ papel: 'frase', texto: FRASES.ultima }], t + 200, ent, true) : { ...h, lectura: null };
  /* Los clips de la pregunta viajan ya para precargarse; la pantalla avisa con `lista`. */
  return a(conFrase, 'preparar', t, modoActual(s)?.previo || PREPARAR_MAX_MS);
};

const lee = (s: Sala, t: number, ent: Entorno): Sala => {
  const espera = encadenada(s) ? 100 : 500;
  const h = guionPregunta(s, t + espera, ent);
  /* Si se puede actuar durante la lectura, vale desde que se ve la pregunta: con el botón activo, pulsar no puede ser «demasiado pronto». */
  const m = modoActual(s);
  const x = { ...h, abierto: m?.enLectura ? t : t + espera };
  const c = contexto(x, ent);
  const dura = (h.lectura?.fin ?? t) - t;
  return a(x, 'leer', t, m?.desdeLectura && c ? Math.min(dura, Math.max(0, m.plazo(x.estadoModo, { ...c, ahora: t }) - t)) : dura);
};

const abre = (s: Sala, t: number, corta: boolean): Sala => a({ ...s, abierto: corta || modoActual(s)?.desdeLectura ? s.abierto : t, lectura: null, clips: {} }, 'abrir', t, 0);

const revela = (s: Sala, t: number, ent: Entorno): Sala => {
  const p = preguntaActual(s);
  const c = contexto(s, ent);
  const m = modoActual(s);
  if (!p || !c || !m) return s;
  const n = numeroPregunta(s);
  const b = reparte(m.resultados(s.estadoModo, c), c.jugadores, s.rachas, n, { porTiempo: m.id === 'todos', velocidad: s.ajustes.velocidad, restar: s.ajustes.restar });
  const equipos = c.equipos ? deEquipos(b.apuntes, c.equipos, c.jugadores, n, m.id === 'pulsador') : [];
  const anotada: Sala = {
    ...s,
    puestosAntes: s.libro.length ? puestos(s) : {},
    rachasAntes: s.rachas,
    rachas: b.rachas,
    libro: apunta(s.libro, [...b.apuntes, ...equipos]),
    estadoRondaAntes: s.estadoRonda,
    estadoRonda: m.trasPregunta(s.estadoRonda, s.estadoModo, c),
  };
  if (m.rafaga) return a({ ...anotada, lectura: null, clips: {} }, 'revelar', t, m.revelaMs(s.estadoModo, c));
  /* En las de número, la cifra se ve y la explicación la dice con palabras. */
  const solucion: readonly Trozo[] = p.numero ? [] : [{ papel: 'frase', texto: FRASES.correcta, pausa: estiloDe(s) === 'suspense' ? 1200 : 120 }, { papel: 'solucion', texto: p.opciones[p.correcta] ?? '', pausa: 500 }];
  /* Si la pregunta está grabada y su explicación no, se deja tiempo para leerla: cambiar de voz a mitad queda mal. */
  const callada = p.explicacion !== '' && ent.fonoteca(p.texto, 'normal') !== null && ent.fonoteca(p.explicacion, 'normal') === null;
  const explicacion: readonly Trozo[] = s.ajustes.leeExplicacion && p.explicacion && !callada ? [{ papel: 'explicacion', texto: p.explicacion }] : [];
  const h = habla(anotada, [...solucion, ...explicacion], t + (p.numero ? 1600 : 500), ent);
  return a(h, 'revelar', t, Math.max(p.numero ? 7000 : 5500, (h.lectura?.fin ?? t) - t + 1200 + (callada ? 900 + p.explicacion.length * 38 : 0)));
};

const acabada = (s: Sala): boolean => {
  const r = rondaActual(s);
  return !r || s.indice + 1 >= r.preguntas.length || (modoActual(s)?.rondaAcabada(s.estadoRonda, presentes(s)) ?? false);
};

/** Quienes comparten el primer puesto y siguen ahí. En equipos, todos sus miembros. */
const empatados = (s: Sala): readonly Id[] => {
  if (s.rondas.some((r) => r.oro)) return [];
  const pos = puestos(s);
  const gente = compiten(s).filter((j) => j.conectado);
  const lideres = s.ajustes.equipos ? equiposVivos(s).filter((n) => pos[idEquipo(n)] === 1 && total(s.libro, idEquipo(n)) > 0 && gente.some((j) => j.equipo === n)) : gente.filter((j) => pos[j.id] === 1 && total(s.libro, j.id) > 0);
  return lideres.length < 2 ? [] : s.ajustes.equipos ? gente.filter((j) => pos[idEquipo(j.equipo)] === 1).map((j) => j.id) : gente.filter((j) => pos[j.id] === 1).map((j) => j.id);
};

/** En los juegos encadenados no hay tiempo de esperar a que baje una foto. */
const vale = (m: ModoId, p: Pregunta): boolean => modos[m].sirve(p) && !(modos[m].rafaga && esLejana(p.imagen));

const oro = (s: Sala, ent: Entorno): Sala | null => {
  const quienes = empatados(s);
  if (quienes.length === 0) return null;
  const usadas = s.rondas.flatMap((r) => r.preguntas.map((p) => p.id));
  const [ronda] = eligePreguntas([{ modo: 'pulsador', n: 1 }], aptas(ent.banco, s.ajustes).filter((p) => !usadas.includes(p.id)), s.vistas, ent.mundo.azar, (m, q) => vale(m, q), s.ajustes.nivel);
  const p = ronda?.preguntas[0];
  return p ? { ...s, rondas: [...s.rondas, { modo: 'pulsador', preguntas: [aviva(p, ent.mundo)], oro: quienes }], ronda: s.rondas.length, indice: 0, vistas: [...s.vistas.filter((v) => v !== p.id), p.id] } : null;
};

const siguientePregunta = (s: Sala, t: number, ent: Entorno): Sala => {
  if (!acabada(s)) return prepara({ ...s, indice: s.indice + 1 }, t, ent);
  const r = rondaActual(s);
  const guardados = r?.trozoDe ? { ...s.guardados, [r.modo]: s.estadoRonda } : s.guardados;
  /* Al mezclar juegos, los trozos que faltan de uno que ya se ha decidido no se juegan. */
  const sobra = (x: Ronda): boolean => x.trozoDe !== undefined && modos[x.modo].recuerda && x.modo in guardados && modos[x.modo].rondaAcabada(guardados[x.modo], presentes(s));
  const toca = s.rondas.findIndex((x, i) => i > s.ronda && !sobra(x));
  if (toca > 0) return presenta({ ...s, guardados, ronda: toca, indice: 0 }, t, ent);
  const desempate = oro(s, ent);
  return desempate ? presenta(desempate, t, ent) : podio(s, t, ent);
};

const podio = (s: Sala, t: number, ent: Entorno): Sala => a(habla({ ...s, clips: {} }, [{ papel: 'frase', texto: FRASES.podio }], t + 300, ent), 'podio', t, null);

/** Revisa si la pregunta debe cortar la lectura, cerrarse o cambiar de plazo. */
const asienta = (s: Sala, ent: Entorno): Sala => {
  const m = modoActual(s);
  const c = contexto(s, ent);
  if (!m || !c || (s.fase !== 'leer' && s.fase !== 'abrir')) return s;
  if (s.fase === 'leer') return m.cortaLectura(s.estadoModo, c) ? asienta(abre(s, c.ahora, true), ent) : s;
  return m.terminado(s.estadoModo, c) ? cierra(s, c.ahora) : { ...s, hasta: m.plazo(s.estadoModo, c) };
};
const cierra = (s: Sala, t: number): Sala => a(s, 'cerrar', t, modoActual(s)?.rafaga ? CERRAR_RAFAGA_MS : estilo(estiloDe(s)).dramaMs);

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
      /* «¿Qué monumento es este?» sin la foto no se puede preguntar. */
      return preguntaActual(s)?.lejos && !s.fotoVista ? sinFoto(s, numeroPregunta(s), ent) : lee(s, t, ent);
    case 'leer':
      return asienta(abre(s, t, false), ent);
    case 'abrir':
      if (!m || !c) return s;
      return forzado ? cierra(s, t) : asienta({ ...s, estadoModo: m.vence(s.estadoModo, c) }, ent);
    case 'cerrar':
      return revela(s, t, ent);
    case 'revelar':
      /* En ráfaga, la clasificación espera al final del juego. */
      return m?.rafaga && !acabada(s) ? siguientePregunta(s, t, ent) : a({ ...s, lectura: null, clips: {} }, 'puntos', t, 5500);
    case 'puntos':
      return siguientePregunta(s, t, ent);
  }
};

const FASES_MANUALES: readonly Fase[] = ['revelar', 'puntos'];
const espera = (s: Sala): boolean => !s.ajustes.automatico && FASES_MANUALES.includes(s.fase) && !(s.fase === 'revelar' && modoActual(s)?.rafaga);

export const avanza = (s: Sala, ent: Entorno): Sala => {
  let x = s;
  for (let i = 0; i < 20 && x.pausa === null && x.hasta !== null && !espera(x) && horaJuego(x, ent.mundo.ahora) >= x.hasta; i++) x = paso(x, ent, false);
  return x;
};
/** Milisegundos hasta el próximo cambio, o null si nada corre. */
export const falta = (s: Sala, ahora: number): number | null => (s.pausa !== null || s.hasta === null || espera(s) ? null : Math.max(0, s.hasta - horaJuego(s, ahora)));

export const siguiente = (s: Sala, ent: Entorno): Sala => (s.pausa ? s : paso(s, ent, true));

export const pantallaLista = (s: Sala, clave: number, ent: Entorno): Sala => {
  /* Donde se actúa antes de la pregunta, manda ese tiempo: las voces ya se bajan mientras tanto. */
  if (s.fase !== 'preparar' || clave !== numeroPregunta(s) || s.hasta === null) return s;
  if (modoActual(s)?.previo) return { ...s, fotoVista: true };
  const min = Math.max(s.desde + (encadenada(s) ? PREPARAR_RAFAGA_MS : PREPARAR_MIN_MS), s.lectura?.fin ?? 0);
  return avanza({ ...s, fotoVista: true, hasta: Math.min(s.hasta, min) }, ent);
};

/** Con dos fotos que no llegan, se da por hecho que no hay internet. */
const FOTOS_MAL = 2;
/** La tele no ha podido con la foto: esa pregunta se cambia por otra parecida que no dependa de internet. */
export const sinFoto = (s: Sala, clave: number, ent: Entorno): Sala => {
  if (s.fase !== 'preparar' || clave !== numeroPregunta(s) || s.fotoVista) return s;
  /* Si la que falla es una foto incrustada, la pregunta sigue con el texto. */
  if (!preguntaActual(s)?.lejos) return pantallaLista(s, clave, ent);
  const fotosMal = s.fotosMal + 1;
  const usadas = new Set(s.rondas.flatMap((r) => r.preguntas.map((p) => p.id)));
  const libres = aptas(ent.banco, { ...s.ajustes, fotos: 'si' }).filter((p) => !esLejana(p.imagen) && !usadas.has(p.id));
  const vistas = new Set(s.vistas);
  const cambios = new Map<Id, Id>();
  const suplente = (modo: ModoId, vieja: PreguntaViva): PreguntaViva | null => {
    const nivel = ent.banco.find((p) => p.id === vieja.id)?.dificultad ?? 3;
    const pena = (p: Pregunta): number => (p.tema === vieja.tema ? 0 : 10) + (vistas.has(p.id) ? 5 : 0) + Math.abs(p.dificultad - nivel);
    const mejor = baraja(libres.filter((p) => !usadas.has(p.id) && vale(modo, p)), ent.mundo.azar).reduce<Pregunta | null>((m, p) => (m === null || pena(p) < pena(m) ? p : m), null);
    if (!mejor) return null;
    usadas.add(mejor.id);
    cambios.set(vieja.id, mejor.id);
    return aviva(mejor, ent.mundo);
  };
  const rondas = s.rondas.map((r, i) => ({ ...r, preguntas: r.preguntas.map((p, k) => {
    const esta = i === s.ronda && k === s.indice;
    const queda = i > s.ronda || (i === s.ronda && k > s.indice);
    return p.lejos && (esta || (queda && fotosMal >= FOTOS_MAL)) ? (suplente(r.modo, p) ?? p) : p;
  }) }));
  const x: Sala = { ...s, rondas, fotosMal, vistas: s.vistas.map((v) => cambios.get(v) ?? v) };
  const t = horaJuego(s, ent.mundo.ahora);
  /* Si no queda ninguna para ponerla en su lugar, se pasa a la siguiente. */
  if (preguntaActual(x)?.lejos) return siguientePregunta(x, t, ent);
  const h = guionPregunta(x, t, ent);
  /* Donde se apuesta antes de la pregunta, lo apostado sigue valiendo y el tiempo no cambia. */
  return { ...h, clips: { ...s.clips, ...h.clips }, lectura: s.lectura, hasta: modoActual(s)?.previo ? s.hasta : t + PREPARAR_MAX_MS };
};

export const empieza = (s: Sala, ent: Entorno): Sala => {
  if ((s.fase !== 'sala' && s.fase !== 'podio') || presentes({ ...s, rondas: [] }).length === 0) return s;
  const plan = planDe(s.ajustes, presentes({ ...s, rondas: [] }).length, ent.mundo.azar);
  const juegos = eligePreguntas(plan, aptas(ent.banco, s.ajustes), s.vistas, ent.mundo.azar, vale, s.ajustes.nivel);
  const elegidas = s.ajustes.mezcla ? saltea(juegos, (m) => modos[m].trozo, ent.mundo.azar) : juegos;
  if (elegidas.length === 0) return { ...s, aviso: 'No hay preguntas para esta partida. Cambia el juego, los temas, los años o la dificultad.' };
  const rondas = elegidas.map((r): Ronda => ({ ...r, preguntas: r.preguntas.map((p) => aviva(p, ent.mundo)) }));
  const ids = elegidas.flatMap((r) => r.preguntas.map((p) => p.id));
  return presenta(
    { ...s, rondas, ronda: 0, indice: 0, libro: [], rachas: {}, rachasAntes: {}, puestosAntes: {}, prestado: null, guardados: {}, fotosMal: 0, vistas: [...s.vistas.filter((v) => !ids.includes(v)), ...ids].slice(-MAX_VISTAS), pausa: null, pausado: 0 },
    ent.mundo.ahora,
    ent,
  );
};

export const actua = (s: Sala, quien: Id, accion: unknown, en: number, ent: Entorno): Sala => {
  const m = modoActual(s);
  const c = contexto(s, ent);
  const j = s.jugadores.find((x) => x.id === quien);
  const solo = rondaActual(s)?.oro;
  if (!m || !c || !j || j.presenta || s.pausa || (solo && !solo.includes(quien))) return s;
  const leida = m.lee(accion);
  if (leida === null) return s;
  /* En ráfaga no hay salida falsa: quien toca entre dos preguntas llega tarde a la anterior. */
  if (s.fase === 'preparar' && m.previo) {
    const x = { ...s, estadoModo: m.aplica(s.estadoModo, leida, quien, en - s.pausado, c) };
    return m.previoListo(x.estadoModo, c) ? avanza({ ...x, hasta: Math.max(c.ahora, s.desde + PREPARAR_MIN_MS, s.lectura?.fin ?? 0) }, ent) : x;
  }
  if (s.fase === 'preparar') return m.enLectura && !m.rafaga ? { ...s, estadoModo: m.anticipa(s.estadoModo, quien, c) } : s;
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
  return m.empezada(s.estadoModo) ? { ...s, aviso: 'Ya hay respuestas: no se puede repetir.' } : lee(s, c.ahora, ent);
};

/** El presentador alarga o acorta la pregunta en curso. */
export const masTiempo = (s: Sala, segundos: number, ent: Entorno): Sala =>
  s.pausa || (s.fase !== 'leer' && s.fase !== 'abrir') ? { ...s, aviso: 'Solo se puede cambiar el tiempo mientras se responde.' } : asienta({ ...s, extra: Math.min(120, Math.max(-60, s.extra + segundos)) }, ent);

export const presta = (s: Sala, e: EstiloLectura, preguntas: number): Sala => ({ ...s, prestado: preguntas > 0 ? { estilo: e, quedan: preguntas } : null });

/** Quita la pregunta: si ya había dado puntos, los devuelve con apuntes contrarios. */
export const anula = (s: Sala, ent: Entorno): Sala => {
  if (s.pausa || ['sala', 'podio', 'presentacion'].includes(s.fase)) return s;
  const puntuada = s.fase === 'revelar' || s.fase === 'puntos';
  return siguientePregunta(puntuada ? { ...s, libro: anulaPregunta(s.libro, numeroPregunta(s)), rachas: s.rachasAntes, estadoRonda: s.estadoRondaAntes } : s, horaJuego(s, ent.mundo.ahora), ent);
};

export const termina = (s: Sala, ent: Entorno): Sala => (s.fase === 'sala' || s.fase === 'podio' ? s : podio(sigue(s, ent.mundo.ahora), horaJuego(sigue(s, ent.mundo.ahora), ent.mundo.ahora), ent));
export const aSala = (s: Sala): Sala => (s.fase === 'podio' ? { ...a({ ...s, lectura: null, clips: {}, rondas: [], libro: [], rachas: {} }, 'sala', 0, null) } : s);

/** `para`: un jugador o, jugando por equipos, un equipo (`#0`). */
export const suma = (s: Sala, para: Id, puntos: number): Sala => {
  const vale = s.ajustes.equipos ? equiposVivos(s).some((n) => idEquipo(n) === para) : compiten(s).some((j) => j.id === para);
  return s.fase === 'sala' || !vale ? s : { ...s, libro: apunta(s.libro, [{ pregunta: null, para, puntos, motivo: 'manual' }]) };
};

/** El equipo con menos gente, para que se llenen a la par. */
const equipoLibre = (jugadores: readonly Jugador[], equipos: number): number => {
  const cuantos = Array.from({ length: Math.max(1, equipos) }, (_, n) => jugadores.filter((j) => j.equipo === n && !j.presenta).length);
  return cuantos.indexOf(Math.min(...cuantos));
};
const reequipa = (jugadores: readonly Jugador[], equipos: number): readonly Jugador[] => {
  let n = 0;
  return jugadores.map((j) => ({ ...j, equipo: equipos && !j.presenta ? n++ % equipos : 0 }));
};
/** Los equipos no se tocan a mitad de partida: descuadraría los puntos ya dados. */
export const conAjustes = (s: Sala, nuevos: Ajustes): Sala => {
  const quieta = s.fase === 'sala' || s.fase === 'podio';
  const ajustes = quieta ? nuevos : { ...nuevos, equipos: s.ajustes.equipos };
  if (ajustes.equipos === s.ajustes.equipos) return { ...s, ajustes };
  /* Con otros equipos, el marcador de la partida anterior ya no se puede enseñar. */
  return { ...aSala(s), ajustes, jugadores: reequipa(s.jugadores, ajustes.equipos) };
};
export const cambiaEquipo = (s: Sala, quien: Id, equipo: number): Sala =>
  s.fase !== 'sala' || !Number.isInteger(equipo) || equipo < 0 || equipo >= s.ajustes.equipos ? s : { ...s, jugadores: s.jugadores.map((j) => (j.id === quien ? { ...j, equipo } : j)) };
export const mezclaEquipos = (s: Sala, azar: Mundo['azar']): Sala => {
  if (s.fase !== 'sala' || !s.ajustes.equipos) return s;
  const nuevos = reequipa(baraja(s.jugadores, azar), s.ajustes.equipos);
  return { ...s, jugadores: s.jugadores.map((j) => ({ ...j, equipo: nuevos.find((x) => x.id === j.id)?.equipo ?? 0 })) };
};

export const entra = (s: Sala, j: Omit<Jugador, 'conectado' | 'presenta' | 'equipo'>): Sala | null => {
  if (s.jugadores.length >= MAX_JUGADORES) return null;
  const rivales = compiten(s);
  const x = { ...s, jugadores: [...s.jugadores, { ...j, equipo: s.ajustes.equipos ? equipoLibre(s.jugadores, s.ajustes.equipos) : 0, conectado: true, presenta: false }], anfitrion: s.anfitrion ?? j.id };
  if (s.fase === 'sala' || s.fase === 'podio' || !s.ajustes.alcanza || rivales.length === 0) return x;
  const puntos = Math.max(0, Math.min(...rivales.map((r) => total(s.libro, r.id))));
  return { ...x, libro: apunta(s.libro, [{ pregunta: null, para: j.id, puntos, motivo: 'entrada' }]) };
};

export const conecta = (s: Sala, id: Id, conectado: boolean): Sala => ({ ...s, jugadores: s.jugadores.map((j) => (j.id === id ? { ...j, conectado } : j)) });
const sinEllos = (s: Sala, jugadores: readonly Jugador[]): Sala => ({ ...s, jugadores, anfitrion: jugadores.some((j) => j.id === s.anfitrion) ? s.anfitrion : (jugadores.find((j) => j.conectado)?.id ?? jugadores[0]?.id ?? null) });
export const sale = (s: Sala, id: Id): Sala => sinEllos(s, s.jugadores.filter((j) => j.id !== id));
/** Quita de la sala a quienes ya no están. A mitad de partida no: podrían volver. */
export const limpia = (s: Sala): Sala => (s.fase === 'sala' ? sinEllos(s, s.jugadores.filter((j) => j.conectado)) : s);
export const MAX_CARGADAS = 200;
/** Suma las preguntas que faltan, sin repetir las que ya hay en el juego ni pasar del tope. */
export const carga = (s: Sala, nuevas: readonly Pregunta[], banco: readonly Pregunta[]): Sala => {
  const hay = new Set([...banco, ...s.cargadas].map(huella));
  const faltan = nuevas.filter((p) => { const h = huella(p); return hay.has(h) ? false : Boolean(hay.add(h)); });
  return faltan.length ? { ...s, cargadas: [...s.cargadas, ...faltan].slice(0, MAX_CARGADAS) } : s;
};
export const descarga = (s: Sala): Sala => (s.cargadas.length ? { ...s, cargadas: [], ajustes: { ...s.ajustes, fuente: 'todas' } } : s);
/** Si quien manda se ha ido, hereda el mando otra persona conectada. */
export const hereda = (s: Sala): Sala => {
  const otro = s.jugadores.find((j) => j.conectado);
  return s.jugadores.some((j) => j.id === s.anfitrion && j.conectado) || !otro ? s : { ...s, anfitrion: otro.id };
};
/** Presentar da acceso a la solución, así que durante la partida no se puede volver a competir. */
export const presentador = (s: Sala, id: Id, presenta: boolean): Sala =>
  !presenta && s.fase !== 'sala' && s.fase !== 'podio' ? { ...s, aviso: 'Podrás volver a jugar cuando acabe la partida.' } : { ...s, jugadores: s.jugadores.map((j) => (j.id === id ? { ...j, presenta } : j)) };
export { asienta };
