export type Id = string;
export type Papel = 'pantalla' | 'jugador' | 'presentador';
export type EstiloLectura = 'normal' | 'rapido' | 'ametralladora' | 'lento' | 'suspense' | 'solo-pregunta' | 'muda';
export type Ritmo = 'lento' | 'normal' | 'rapido' | 'ametralladora';

export type Pregunta = {
  readonly id: Id;
  readonly texto: string;
  /** La primera es la correcta; se barajan al entrar en juego. */
  readonly opciones: readonly [string, string, string, string];
  readonly explicacion: string;
  readonly tema: string;
  readonly dificultad: number;
  readonly edadMinima: number;
};

/** Pregunta ya barajada dentro de una partida. `correcta` nunca sale del servidor antes de revelar. */
export type PreguntaViva = {
  readonly id: Id;
  readonly texto: string;
  readonly opciones: readonly string[];
  readonly correcta: number;
  readonly explicacion: string;
  readonly tema: string;
};

/** Hora y azar inyectados: el dominio no toca el sistema. */
export type Mundo = { readonly ahora: number; readonly azar: (max: number) => number; readonly id: () => Id };

export type Motivo = 'acierto' | 'racha' | 'fallo' | 'rebote' | 'manual' | 'anulacion';
export type Apunte = {
  readonly n: number;
  readonly pregunta: number | null;
  readonly para: Id;
  readonly puntos: number;
  readonly motivo: Motivo;
  readonly anula?: number;
};

/** Lo que un modo dice que ha pasado. Los puntos los pone `puntos.ts`, igual para todos los modos. */
export type Resultado = {
  readonly quien: Id;
  readonly acierto: boolean;
  readonly motivo: 'velocidad' | 'pulsador' | 'rebote';
  /** Parte del tiempo gastada, de 0 (al instante) a 1 (al límite). */
  readonly gastado: number;
};

export type ContextoPregunta = {
  readonly pregunta: PreguntaViva;
  /** Hora de juego: no corre durante las pausas. */
  readonly ahora: number;
  readonly abierto: number;
  readonly segundos: number;
  readonly jugadores: readonly Id[];
  readonly ventanaMs: number;
  readonly azar: (max: number) => number;
};

export type VistaModo =
  | { readonly tipo: 'todos'; readonly respondieron: readonly Id[]; readonly mia: number | null; readonly reparto: readonly number[] | null }
  | {
      readonly tipo: 'pulsador';
      readonly turno: Id | null;
      readonly turnoHasta: number | null;
      readonly fuera: readonly Id[];
      readonly descartadas: readonly number[];
      readonly esperaHasta: number | null;
      readonly miPulso: 'enviado' | 'ganado' | 'perdido' | null;
      readonly diferencias: readonly { readonly quien: Id; readonly ms: number }[];
      readonly sorteo: boolean;
      readonly rebote: boolean;
      readonly ganador: Id | null;
    };

/** Un modo decide reglas. No conoce red, DOM ni audio, y su estado es JSON puro para sobrevivir a un reinicio. */
export interface Modo<Estado, Accion> {
  readonly id: Id;
  readonly nombre: string;
  readonly explicacion: string;
  readonly voz: string;
  readonly leeOpciones: boolean;
  /** Si se puede actuar mientras la voz todavía lee. */
  readonly enLectura: boolean;
  inicia(): Estado;
  /** Valida la acción venga de donde venga. */
  lee(accion: unknown): Accion | null;
  /** `en`: hora de juego ya acotada por el servidor. */
  aplica(e: Estado, a: Accion, quien: Id, en: number, c: ContextoPregunta): Estado;
  /** Pulsar antes de que empiece la pregunta. */
  anticipa(e: Estado, quien: Id, c: ContextoPregunta): Estado;
  vence(e: Estado, c: ContextoPregunta): Estado;
  plazo(e: Estado, c: ContextoPregunta): number;
  cortaLectura(e: Estado): boolean;
  terminado(e: Estado, c: ContextoPregunta): boolean;
  resultados(e: Estado, c: ContextoPregunta): readonly Resultado[];
  /** Única salida hacia los dispositivos. */
  vista(e: Estado, quien: Id | null, revelado: boolean, c: ContextoPregunta): VistaModo;
}

export type ModoId = 'todos' | 'pulsador';
export type Fase = 'sala' | 'presentacion' | 'preparar' | 'leer' | 'abrir' | 'cerrar' | 'revelar' | 'puntos' | 'podio';

export type Ajustes = {
  readonly estilo: EstiloLectura;
  readonly leeExplicacion: boolean;
  readonly volumen: { readonly voz: number; readonly musica: number; readonly efectos: number };
  readonly restar: boolean;
  readonly peques: boolean;
  readonly automatico: boolean;
  readonly segundos: number;
  readonly velada: VeladaId;
};
export type VeladaId = 'corta' | 'larga' | 'todos' | 'pulsador';

export type Jugador = {
  readonly id: Id;
  /** Secreto del dispositivo: nunca sale en una vista. */
  readonly testigo: string;
  readonly nombre: string;
  readonly color: number;
  readonly figura: number;
  readonly conectado: boolean;
  readonly presenta: boolean;
};

export type Pieza = { readonly papel: 'pregunta' | 'opcion' | 'solucion' | 'explicacion' | 'frase'; readonly indice: number; readonly texto: string; readonly clip: Id | null; readonly en: number; readonly ms: number };
export type LecturaViva = { readonly clave: Id; readonly inicio: number; readonly fin: number; readonly piezas: readonly Pieza[]; readonly ritmo: Ritmo };

export type Racha = { readonly actual: number; readonly mejor: number; readonly aciertos: number; readonly pulsos: number };
export type MotivoPausa = 'manual' | 'sin-jugadores' | 'sin-pantalla';

export type Sala = {
  readonly codigo: string;
  readonly jugadores: readonly Jugador[];
  readonly anfitrion: Id | null;
  readonly ajustes: Ajustes;
  readonly fase: Fase;
  readonly desde: number;
  readonly hasta: number | null;
  readonly rondas: readonly { readonly modo: ModoId; readonly preguntas: readonly PreguntaViva[] }[];
  readonly ronda: number;
  readonly indice: number;
  readonly estadoModo: unknown;
  readonly abierto: number;
  readonly lectura: LecturaViva | null;
  /** Clips de voz que la pantalla puede pedir ahora mismo: nombre al azar → archivo real. */
  readonly clips: Readonly<Record<Id, string>>;
  readonly libro: readonly Apunte[];
  readonly rachas: Readonly<Record<Id, Racha>>;
  readonly rachasAntes: Readonly<Record<Id, Racha>>;
  readonly puestosAntes: Readonly<Record<Id, number>>;
  readonly pausa: { readonly en: number; readonly motivo: MotivoPausa } | null;
  readonly pausado: number;
  readonly vistas: readonly Id[];
  readonly aviso: string | null;
};

/** Voces grabadas disponibles, por texto y ritmo. */
export type Fonoteca = (texto: string, ritmo: Ritmo) => { readonly archivo: string; readonly ms: number } | null;
export type Entorno = { readonly mundo: Mundo; readonly fonoteca: Fonoteca; readonly banco: readonly Pregunta[]; readonly ventanaMs: number };

export type Orden = { readonly id: Id; readonly tipo: string; readonly datos: unknown; readonly horaCliente?: number };
