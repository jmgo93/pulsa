import { compiten, contexto, modoActual, numeroPregunta, preguntaActual, puestos, totalPreguntas } from './motor.ts';
import { total } from './puntos.ts';
import type { Ajustes, Entorno, Fase, Id, LecturaViva, ModoId, MotivoPausa, Papel, Sala, VistaModo } from './tipos.ts';

export type VistaJugador = {
  readonly id: Id; readonly nombre: string; readonly color: number; readonly figura: number; readonly conectado: boolean; readonly presenta: boolean; readonly anfitrion: boolean;
  readonly puntos: number; readonly puesto: number; readonly sube: number; readonly gana: number; readonly racha: number;
};
export type Vista = {
  readonly papel: Papel;
  readonly codigo: string;
  readonly fase: Fase;
  readonly desde: number;
  readonly hasta: number | null;
  readonly pausa: { readonly en: number; readonly motivo: MotivoPausa } | null;
  readonly pausado: number;
  readonly jugadores: readonly VistaJugador[];
  readonly ajustes: Ajustes;
  readonly numero: number;
  readonly total: number;
  readonly modo: { readonly id: ModoId; readonly nombre: string; readonly explicacion: string } | null;
  readonly pregunta: { readonly texto: string; readonly tema: string; readonly opciones: readonly string[] | null } | null;
  readonly abierto: number;
  readonly cierre: number;
  readonly juego: VistaModo | null;
  readonly solucion: { readonly correcta: number; readonly explicacion: string } | null;
  readonly lectura: LecturaViva | null;
  readonly precarga: readonly Id[];
  readonly premios: readonly { readonly titulo: string; readonly quien: Id; readonly dato: string }[];
  readonly aviso: string | null;
  readonly yo: Id | null;
  readonly direcciones: readonly string[];
  readonly direccion: number;
  readonly haySonido: boolean;
  readonly hayPantalla: boolean;
};
export type Extras = Pick<Vista, 'direcciones' | 'direccion' | 'haySonido' | 'hayPantalla'>;

const premios = (s: Sala): Vista['premios'] => {
  const mejor = (titulo: string, valor: (id: Id) => number, dato: (n: number) => string, min: number): Vista['premios'] => {
    const top = compiten(s).map((j) => ({ quien: j.id, n: valor(j.id) })).sort((x, y) => y.n - x.n)[0];
    return top && top.n >= min ? [{ titulo, quien: top.quien, dato: dato(top.n) }] : [];
  };
  return [
    ...mejor('Mejor racha', (id) => s.rachas[id]?.mejor ?? 0, (n) => `${n} seguidas`, 2),
    ...mejor('Dedo rápido', (id) => s.rachas[id]?.pulsos ?? 0, (n) => (n === 1 ? '1 pulsador' : `${n} pulsadores`), 1),
    ...mejor('Más aciertos', (id) => s.rachas[id]?.aciertos ?? 0, (n) => `${n} aciertos`, 2),
  ];
};

/**
 * Única salida hacia los dispositivos. Todo lo que delata la solución depende de `revelado`,
 * y solo quien presenta (y por tanto no compite) la recibe antes.
 */
export const vista = (s: Sala, papel: Papel, quien: Id | null, ent: Entorno, extras: Extras): Vista => {
  const p = preguntaActual(s);
  const m = modoActual(s);
  const c = contexto(s, ent);
  const r = s.rondas[s.ronda];
  const revelado = s.fase === 'revelar' || s.fase === 'puntos';
  const enJuego = ['leer', 'abrir', 'cerrar', 'revelar', 'puntos'].includes(s.fase);
  const juego = m && c && (enJuego || s.fase === 'preparar') ? m.vista(s.estadoModo, quien, revelado, c) : null;
  const pos = puestos(s);
  const mostrarPuntos = s.fase !== 'revelar' || papel === 'jugador';
  const hayTurno = juego?.tipo === 'pulsador' && (juego.turno !== null || juego.rebote || s.fase === 'cerrar' || revelado);
  const opcionesVisibles = p !== null && enJuego && (papel === 'presentador' || juego?.tipo === 'todos' || hayTurno);
  return {
    papel,
    codigo: s.codigo,
    fase: s.fase,
    desde: s.desde,
    hasta: s.hasta,
    pausa: s.pausa,
    pausado: s.pausado,
    jugadores: s.jugadores.map((j) => {
      const gana = s.libro.filter((a) => a.para === j.id && a.pregunta === numeroPregunta(s)).reduce((n, a) => n + a.puntos, 0);
      const puntos = total(s.libro, j.id);
      return {
        id: j.id, nombre: j.nombre, color: j.color, figura: j.figura, conectado: j.conectado, presenta: j.presenta, anfitrion: j.id === s.anfitrion,
        puntos: mostrarPuntos ? puntos : puntos - gana, puesto: pos[j.id] ?? 0, sube: revelado ? (s.puestosAntes[j.id] ?? pos[j.id] ?? 0) - (pos[j.id] ?? 0) : 0,
        gana: revelado ? gana : 0, racha: s.rachas[j.id]?.actual ?? 0,
      };
    }),
    ajustes: s.ajustes,
    numero: numeroPregunta(s) + 1,
    total: totalPreguntas(s),
    modo: m && r ? { id: r.modo, nombre: m.nombre, explicacion: m.explicacion } : null,
    pregunta: p && (enJuego || papel === 'presentador') ? { texto: p.texto, tema: p.tema, opciones: opcionesVisibles ? p.opciones : null } : p && s.fase === 'preparar' ? { texto: '', tema: p.tema, opciones: null } : null,
    abierto: s.abierto,
    cierre: juego?.tipo === 'pulsador' ? (s.hasta ?? 0) : s.abierto + s.ajustes.segundos * 1000,
    juego,
    solucion: p && enJuego && (revelado || papel === 'presentador') ? { correcta: p.correcta, explicacion: p.explicacion } : null,
    lectura: papel === 'pantalla' ? s.lectura : null,
    precarga: papel === 'pantalla' ? Object.keys(s.clips) : [],
    premios: s.fase === 'podio' ? premios(s) : [],
    aviso: papel === 'pantalla' ? null : s.aviso,
    yo: quien,
    ...extras,
  };
};
