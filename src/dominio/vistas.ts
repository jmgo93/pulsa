import { compiten, contexto, equiposVivos, modoActual, numeroPregunta, otraVez, preguntaActual, puestos, rondaActual, segundosDe, totalPreguntas } from './motor.ts';
import { ENGANO, idEquipo, total } from './puntos.ts';
import type { Ajustes, Apunte, Entorno, Fase, Id, LecturaViva, ModoId, MotivoPausa, Papel, Pregunta, Sala, VistaModo } from './tipos.ts';
import { aptas } from './veladas.ts';

export type VistaJugador = {
  readonly id: Id; readonly nombre: string; readonly color: number; readonly figura: number; readonly equipo: number; readonly conectado: boolean; readonly presenta: boolean; readonly anfitrion: boolean;
  readonly puntos: number; readonly puesto: number; readonly sube: number; readonly gana: number; readonly racha: number;
};
export type VistaEquipo = { readonly id: Id; readonly equipo: number; readonly puntos: number; readonly puesto: number; readonly sube: number; readonly gana: number };
export type Vista = {
  readonly papel: Papel;
  readonly codigo: string;
  readonly fase: Fase;
  readonly desde: number;
  readonly hasta: number | null;
  readonly pausa: { readonly en: number; readonly motivo: MotivoPausa } | null;
  readonly pausado: number;
  readonly jugadores: readonly VistaJugador[];
  /** Vacío si se juega por libre. */
  readonly equipos: readonly VistaEquipo[];
  readonly ajustes: Ajustes;
  /** Pregunta dentro de la partida: identifica, no se enseña. */
  readonly numero: number;
  readonly total: number;
  /** Lo que se enseña: por dónde va el juego actual y la velada. Con los juegos mezclados, la cuenta es la de toda la partida. */
  readonly paso: { readonly pregunta: number; readonly preguntas: number; readonly juego: number; readonly juegos: number };
  /** `vuelve`: ya ha salido antes en esta partida. */
  readonly modo: { readonly id: ModoId; readonly nombre: string; readonly explicacion: string; readonly rafaga: boolean; readonly vuelve: boolean } | null;
  /** Desempate final: solo juegan estas personas. */
  readonly oro: readonly Id[] | null;
  readonly pregunta: { readonly texto: string; readonly tema: string; readonly opciones: readonly string[] | null; readonly unidad: string | null; readonly imagen: Id | null; readonly aclara: boolean; /** De quién es la foto. Solo al revelar. */ readonly credito: string } | null;
  readonly abierto: number;
  readonly cierre: number;
  readonly segundos: number;
  readonly juego: VistaModo | null;
  readonly solucion: { readonly correcta: number; readonly numero: number | null; readonly explicacion: string } | null;
  readonly lectura: LecturaViva | null;
  readonly precarga: readonly Id[];
  readonly premios: readonly { readonly titulo: string; readonly quien: Id; readonly dato: string }[];
  /** Lo que necesita quien prepara la partida. Nunca incluye preguntas. */
  readonly banco: { readonly aptas: number; readonly numeros: number; readonly propias: number; readonly cargadas: number;
    /** Cuántas hay de cada tema con el resto de lo elegido. Salen todos, aunque se queden a cero. */
    readonly temas: readonly { readonly tema: string; readonly n: number }[] } | null;
  readonly aviso: string | null;
  readonly yo: Id | null;
  readonly direcciones: readonly string[];
  readonly direccion: number;
  readonly haySonido: boolean;
  readonly hayPantalla: boolean;
  /** Canciones propias que puede poner la tele. */
  readonly canciones: number;
  /** La música elegida no suena, y se ha vuelto a la del juego. */
  readonly falloMusica: string | null;
};
export type Extras = Pick<Vista, 'direcciones' | 'direccion' | 'haySonido' | 'hayPantalla' | 'canciones' | 'falloMusica'>;

/** Puestos ganados desde el peor momento de la partida hasta el final. */
const remontadas = (s: Sala): Readonly<Record<Id, number>> => {
  const ids = compiten(s).map((j) => j.id);
  const suma: Record<Id, number> = Object.fromEntries(ids.map((id) => [id, 0]));
  const peor: Record<Id, number> = Object.fromEntries(ids.map((id) => [id, 1]));
  const puesto = (id: Id): number => 1 + ids.filter((o) => (suma[o] ?? 0) > (suma[id] ?? 0)).length;
  s.libro.forEach((a: Apunte, i) => {
    if (suma[a.para] !== undefined) suma[a.para] = (suma[a.para] ?? 0) + a.puntos;
    if (s.libro[i + 1]?.pregunta !== a.pregunta) ids.forEach((id) => { peor[id] = Math.max(peor[id] ?? 1, puesto(id)); });
  });
  return Object.fromEntries(ids.map((id) => [id, (peor[id] ?? 1) - puesto(id)]));
};

const premios = (s: Sala): Vista['premios'] => {
  const mejor = (titulo: string, valor: (id: Id) => number, dato: (n: number) => string, min: number): Vista['premios'] => {
    const top = compiten(s).map((j) => ({ quien: j.id, n: valor(j.id) })).sort((x, y) => y.n - x.n)[0];
    return top && top.n >= min ? [{ titulo, quien: top.quien, dato: dato(top.n) }] : [];
  };
  const sube = remontadas(s);
  return [
    ...mejor('Mejor racha', (id) => s.rachas[id]?.mejor ?? 0, (n) => `${n} seguidas`, 2),
    ...mejor('Dedo rápido', (id) => s.rachas[id]?.pulsos ?? 0, (n) => (n === 1 ? '1 pulsador' : `${n} pulsadores`), 1),
    ...mejor('Más aciertos', (id) => s.rachas[id]?.aciertos ?? 0, (n) => `${n} aciertos`, 2),
    ...mejor('Quien mejor miente', (id) => s.libro.filter((a) => a.para === id && a.motivo === 'engano').reduce((n, a) => n + a.puntos / ENGANO, 0), (n) => (n === 1 ? 'Alguien picó' : `Picaron ${n}`), 1),
    ...mejor('Remontada', (id) => sube[id] ?? 0, (n) => `${n} puestos`, 2),
  ];
};

/** Son miles de preguntas y se piden en cada envío: solo se cuentan cuando cambia algo. */
const contadas = new WeakMap<readonly Pregunta[], { readonly clave: string; readonly banco: NonNullable<Vista['banco']> }>();
const bancoDe = (s: Sala, ent: Entorno): Vista['banco'] => {
  const { temas, peques, fuente, nivel, fotos, epoca } = s.ajustes;
  const clave = JSON.stringify([temas, peques, fuente, nivel, fotos, epoca, s.cargadas.length]);
  const ya = contadas.get(ent.banco);
  if (ya?.clave === clave) return ya.banco;
  const cuenta = new Map<string, number>(ent.banco.map((p) => [p.tema, 0] as const));
  aptas(ent.banco, s.ajustes, true).forEach((p) => cuenta.set(p.tema, (cuenta.get(p.tema) ?? 0) + 1));
  const sirven = aptas(ent.banco, s.ajustes);
  const numeros = sirven.filter((p) => p.numero !== null).length;
  const banco = {
    aptas: sirven.length - numeros, numeros, propias: ent.banco.filter((p) => p.propia).length, cargadas: s.cargadas.length,
    temas: [...cuenta].map(([tema, n]) => ({ tema, n })).sort((a, b) => a.tema.localeCompare(b.tema, 'es')),
  };
  contadas.set(ent.banco, { clave, banco });
  return banco;
};

/**
 * Única salida hacia los dispositivos. Todo lo que delata la solución depende de `revelado`,
 * y solo quien presenta (y por tanto no compite) la recibe antes.
 */
export const vista = (s: Sala, papel: Papel, quien: Id | null, ent: Entorno, extras: Extras): Vista => {
  const p = preguntaActual(s);
  const m = modoActual(s);
  const c = contexto(s, ent);
  const r = rondaActual(s);
  const n = numeroPregunta(s);
  const revelado = s.fase === 'revelar' || s.fase === 'puntos';
  const enJuego = ['leer', 'abrir', 'cerrar', 'revelar', 'puntos'].includes(s.fase);
  const juego = m && c && (enJuego || s.fase === 'preparar') ? m.vista(s.estadoModo, s.estadoRonda, quien, revelado, c) : null;
  const pos = puestos(s);
  const mostrarPuntos = s.fase !== 'revelar' || papel === 'jugador';
  const hayTurno = juego?.tipo === 'pulsador' && (juego.turno !== null || juego.rebote || s.fase === 'cerrar' || revelado);
  const opcionesVisibles = p !== null && p.opciones.length > 0 && enJuego && (papel === 'presentador' || (juego?.tipo !== 'trola' && (juego?.tipo !== 'pulsador' || hayTurno)));
  const segundos = segundosDe(s);
  const manda = quien !== null && (quien === s.anfitrion || papel === 'presentador');
  const marcador = (id: Id): { puntos: number; puesto: number; sube: number; gana: number } => {
    const gana = s.libro.reduce((x, a) => (a.para === id && a.pregunta === n ? x + a.puntos : x), 0);
    const puntos = total(s.libro, id);
    const puesto = pos[id] ?? 0;
    return { puntos: mostrarPuntos ? puntos : puntos - gana, puesto, sube: revelado ? (s.puestosAntes[id] ?? puesto) - puesto : 0, gana: revelado ? gana : 0 };
  };
  /* La imagen solo la pide la tele; el móvil sabe que la hay para decir «mira la tele». */
  const imagen = p?.imagen ? (papel === 'pantalla' ? p.imagen : '') : null;
  const deLaPregunta = p && { tema: p.tema, imagen, credito: revelado && papel === 'pantalla' ? p.credito : '', aclara: p.aclara, unidad: p.numero?.unidad ?? null };
  return {
    papel,
    codigo: s.codigo,
    fase: s.fase,
    desde: s.desde,
    /* La bomba no dice cuándo estalla. */
    hasta: m && !m.reloj && enJuego ? null : s.hasta,
    pausa: s.pausa,
    pausado: s.pausado,
    jugadores: s.jugadores.map((j) => ({
      id: j.id, nombre: j.nombre, color: s.ajustes.equipos ? j.equipo : j.color, figura: j.figura, equipo: j.equipo, conectado: j.conectado, presenta: j.presenta, anfitrion: j.id === s.anfitrion,
      ...marcador(j.id), racha: s.rachas[j.id]?.actual ?? 0,
    })),
    equipos: equiposVivos(s).map((e) => ({ id: idEquipo(e), equipo: e, ...marcador(idEquipo(e)) })),
    ajustes: s.ajustes,
    numero: n + 1,
    total: totalPreguntas(s),
    paso: r?.trozoDe ? { pregunta: n + 1, preguntas: totalPreguntas(s), juego: 1, juegos: 1 } : { pregunta: s.indice + 1, preguntas: r?.preguntas.length ?? 0, juego: s.ronda + 1, juegos: s.rondas.length },
    modo: m && r ? { id: r.modo, nombre: r.oro ? 'Pregunta de oro' : m.nombre, explicacion: r.oro ? 'Empate en cabeza: gana quien acierte primero.' : m.explicacion, rafaga: m.rafaga, vuelve: otraVez(s) } : null,
    oro: r?.oro ?? null,
    pregunta: deLaPregunta && p && (enJuego || papel === 'presentador') ? { ...deLaPregunta, texto: p.texto, opciones: opcionesVisibles ? p.opciones : null } : deLaPregunta && s.fase === 'preparar' ? { ...deLaPregunta, texto: '', opciones: null } : null,
    abierto: s.abierto,
    cierre: juego?.tipo === 'pulsador' ? (s.hasta ?? 0) : s.abierto + segundos * 1000,
    segundos,
    juego,
    solucion: p && enJuego && (revelado || papel === 'presentador') ? { correcta: p.correcta, numero: p.numero?.valor ?? null, explicacion: p.explicacion } : null,
    lectura: papel === 'pantalla' ? s.lectura : null,
    precarga: papel === 'pantalla' ? Object.keys(s.clips) : [],
    premios: s.fase === 'podio' ? premios(s) : [],
    banco: manda && (s.fase === 'sala' || s.fase === 'podio') ? bancoDe(s, ent) : null,
    aviso: papel === 'pantalla' ? null : s.aviso,
    yo: quien,
    ...extras,
  };
};
