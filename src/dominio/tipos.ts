export type Id = string;
export type Papel = 'pantalla' | 'jugador' | 'presentador';
export type EstiloLectura = 'normal' | 'rapido' | 'ametralladora' | 'lento' | 'suspense' | 'solo-pregunta' | 'muda';
export type Ritmo = 'lento' | 'normal' | 'rapido' | 'ametralladora';

/** Respuesta de «Aproxímate». Con la unidad «año» no se separan los millares. */
export type Numero = { readonly valor: number; readonly unidad: string };

export type Pregunta = {
  readonly id: Id;
  readonly texto: string;
  /** La primera es la correcta; se barajan al entrar en juego. Vacía en las preguntas de número. */
  readonly opciones: readonly string[];
  readonly numero: Numero | null;
  /** Imagen como `data:` o en una dirección `https:`. No viaja con la pregunta: la tele la pide por un nombre al azar. */
  readonly imagen: string | null;
  /** De quién es la imagen y con qué licencia. Se enseña al revelar: antes podría dar una pista. */
  readonly credito: string;
  /** La imagen empieza pixelada y se aclara mientras corre el tiempo. */
  readonly aclara: boolean;
  readonly explicacion: string;
  readonly tema: string;
  /** Años de los que trata, o null si no es de ninguna época en concreto. */
  readonly epoca: readonly [number, number] | null;
  /** De qué o de quién habla: en una partida no salen dos preguntas sobre lo mismo. */
  readonly sobre: string;
  readonly dificultad: number;
  readonly edadMinima: number;
  readonly propia: boolean;
};

/** Pregunta ya barajada dentro de una partida. `correcta` y `numero.valor` nunca salen del servidor antes de revelar. */
export type PreguntaViva = {
  readonly id: Id;
  readonly texto: string;
  readonly opciones: readonly string[];
  readonly correcta: number;
  readonly numero: Numero | null;
  /** Nombre al azar con el que la tele pide la imagen. */
  readonly imagen: Id | null;
  /** La imagen está en internet: puede fallar, y entonces hay que cambiar de pregunta. */
  readonly lejos: boolean;
  readonly credito: string;
  readonly aclara: boolean;
  readonly explicacion: string;
  readonly tema: string;
};

/** Hora y azar inyectados: el dominio no toca el sistema. */
export type Mundo = { readonly ahora: number; readonly azar: (max: number) => number; readonly id: () => Id };

export type Motivo = 'acierto' | 'racha' | 'fallo' | 'rebote' | 'nivel' | 'cercania' | 'vida' | 'apuesta' | 'bomba' | 'verdad' | 'engano' | 'equipo' | 'entrada' | 'manual' | 'anulacion';
export type Apunte = {
  readonly n: number;
  readonly pregunta: number | null;
  /** Un jugador, o un equipo como `#0`. */
  readonly para: Id;
  readonly puntos: number;
  readonly motivo: Motivo;
  readonly anula?: number;
};

/** Lo que un modo dice que ha pasado. Los puntos los pone `puntos.ts`, igual para todos los modos. */
export type Resultado = {
  readonly quien: Id;
  readonly acierto: boolean;
  readonly motivo: 'velocidad' | 'pulsador' | 'rebote' | 'fijo' | 'nivel' | 'grada' | 'cercania' | 'vida' | 'pie' | 'apuesta' | 'bomba' | 'verdad' | 'engano';
  /** Parte del tiempo gastada, de 0 (al instante) a 1 (al límite). */
  readonly gastado: number;
  /** `nivel`: escalones que sube o baja. `cercania`: puesto, 0 si no hay premio. `pie`: vidas que quedan. `apuesta`: puntos que gana o pierde. `bomba`: 1 si se libra. `engano`: a cuántas personas. */
  readonly valor?: number;
};

export type ContextoPregunta = {
  readonly pregunta: PreguntaViva;
  /** Hora de juego: no corre durante las pausas. */
  readonly ahora: number;
  readonly abierto: number;
  readonly segundos: number;
  readonly jugadores: readonly Id[];
  /** Equipo de cada jugador, o null si se juega por libre. */
  readonly equipos: Readonly<Record<Id, number>> | null;
  readonly ventanaMs: number;
  readonly azar: (max: number) => number;
};

export type EstadoEscalador = 'sube' | 'planta' | 'cae' | 'cima';
export type Comodin = 'mitad' | 'publico' | 'salto';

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
    }
  | {
      readonly tipo: 'cifras';
      readonly respondieron: readonly Id[];
      readonly mia: number | null;
      /** De la más cercana a la más lejana. Solo al revelar. */
      readonly lista: readonly { readonly quien: Id; readonly valor: number; readonly puesto: number; readonly exacta: boolean }[] | null;
    }
  | {
      readonly tipo: 'escalera';
      readonly niveles: number;
      readonly peldanos: readonly { readonly quien: Id; readonly nivel: number; readonly estado: EstadoEscalador }[];
      readonly respondieron: readonly Id[];
      readonly reparto: readonly number[] | null;
      /** Lo de cada cual: solo viaja a su móvil. */
      readonly mio: {
        readonly nivel: number;
        readonly estado: EstadoEscalador;
        /** Cómo estaba al empezar la pregunta: con eso se sabe si sube, cae o miraba desde la grada. */
        readonly antes: { readonly nivel: number; readonly estado: EstadoEscalador };
        readonly seguro: number;
        readonly opcion: number | null;
        readonly hecho: 'responde' | 'planta' | 'salto' | null;
        readonly quitadas: readonly number[];
        readonly publico: readonly number[] | null;
        readonly gastados: readonly Comodin[];
      } | null;
    }
  | {
      readonly tipo: 'vidas';
      readonly respondieron: readonly Id[];
      readonly mia: number | null;
      readonly reparto: readonly number[] | null;
      readonly vidas: readonly { readonly quien: Id; readonly vidas: number }[];
      readonly pierden: readonly Id[];
      /** Se ha decidido quién queda en pie. */
      readonly fin: boolean;
    }
  | {
      readonly tipo: 'apuesta';
      readonly fase: 'apuesta' | 'contesta';
      readonly apostaron: readonly Id[];
      readonly respondieron: readonly Id[];
      readonly mia: number | null;
      readonly reparto: readonly number[] | null;
      readonly mio: { readonly saldo: number; readonly fichas: number | null; readonly puede: readonly number[] } | null;
      readonly lista: readonly { readonly quien: Id; readonly fichas: number; readonly cambio: number; readonly saldo: number }[] | null;
    }
  | {
      readonly tipo: 'bomba';
      readonly respondieron: readonly Id[];
      readonly lleva: Id | null;
      /** A quién le toca después: si aún no se ha contestado, a quién se le pasaría. */
      readonly despues: Id | null;
      readonly mia: number | null;
      readonly bomba: number;
      readonly bombas: number;
      readonly estalla: boolean;
      readonly suelta: boolean;
    }
  | {
      readonly tipo: 'trola';
      readonly fase: 'escribe' | 'vota';
      readonly hasta: number;
      readonly dura: number;
      readonly respondieron: readonly Id[];
      /** Mezcladas y sin decir cuál es la buena. */
      readonly textos: readonly string[] | null;
      readonly mio: { readonly texto: string | null; /** Lo último que escribió no vale: era la verdad, o no es para la tele. */ readonly rechazo: 'verdad' | 'fea' | null; readonly propia: number; readonly voto: number | null } | null;
      readonly quien: readonly { readonly autores: readonly Id[]; readonly votos: readonly Id[]; readonly verdad: boolean }[] | null;
    };

/** Un modo decide reglas. No conoce red, DOM ni audio, y sus estados son JSON puro para sobrevivir a un reinicio. */
export interface Modo<Estado, Accion, Ronda = null> {
  readonly id: ModoId;
  readonly nombre: string;
  readonly explicacion: string;
  readonly voz: string;
  readonly leeOpciones: boolean;
  /** Si se puede actuar mientras la voz todavía lee. */
  readonly enLectura: boolean;
  /** Preguntas encadenadas: a toda velocidad y sin clasificación entre medias. */
  readonly rafaga: boolean;
  /** Preguntas seguidas de este juego cuando la partida los mezcla todos. */
  readonly trozo: number;
  /** Al mezclar juegos, si lo de un trozo (vidas, escalones, saldo) sigue en el siguiente. */
  readonly recuerda: boolean;
  /** Si esta pregunta vale para este juego. */
  sirve(p: Pregunta): boolean;
  /** Tiempo para actuar viendo solo el tema, antes de leer la pregunta. 0: no se puede. */
  readonly previo: number;
  /** Puntos que recibe cada cual al empezar el juego. */
  readonly regalo: number;
  /** El tiempo cuenta desde que se ve la pregunta, y no desde que se acaba de leer. */
  readonly desdeLectura: boolean;
  /** Si se puede decir cuánto tiempo queda. */
  readonly reloj: boolean;
  /** Tiempo para contestar, a partir del que ha elegido la sala. */
  segundos(base: number): number;
  /** Memoria que dura toda la ronda: niveles, comodines. */
  iniciaRonda(preguntas: number, azar: (max: number) => number): Ronda;
  inicia(r: Ronda, jugadores: readonly Id[]): Estado;
  /** Valida la acción venga de donde venga. */
  lee(accion: unknown): Accion | null;
  /** `en`: hora de juego ya acotada por el servidor. */
  aplica(e: Estado, a: Accion, quien: Id, en: number, c: ContextoPregunta): Estado;
  /** Pulsar antes de que empiece la pregunta. */
  anticipa(e: Estado, quien: Id, c: ContextoPregunta): Estado;
  /** Ya han actuado todos antes de la pregunta: no hay que esperar más. */
  previoListo(e: Estado, c: ContextoPregunta): boolean;
  vence(e: Estado, c: ContextoPregunta): Estado;
  plazo(e: Estado, c: ContextoPregunta): number;
  cortaLectura(e: Estado, c: ContextoPregunta): boolean;
  /** Ya hay respuestas: no se puede volver a leer la pregunta. */
  empezada(e: Estado): boolean;
  terminado(e: Estado, c: ContextoPregunta): boolean;
  resultados(e: Estado, c: ContextoPregunta): readonly Resultado[];
  trasPregunta(r: Ronda, e: Estado, c: ContextoPregunta): Ronda;
  rondaAcabada(r: Ronda, jugadores: readonly Id[]): boolean;
  /** Cuánto se enseña el resultado en los juegos encadenados. */
  revelaMs(e: Estado, c: ContextoPregunta): number;
  /** Única salida hacia los dispositivos. `r` ya incluye el resultado de la pregunta si está revelada. */
  vista(e: Estado, r: Ronda, quien: Id | null, revelado: boolean, c: ContextoPregunta): VistaModo;
}

export type ModoId = 'todos' | 'pulsador' | 'escalera' | 'lluvia' | 'cifras' | 'vidas' | 'apuesta' | 'bomba' | 'trola';
export type Fase = 'sala' | 'presentacion' | 'preparar' | 'leer' | 'abrir' | 'cerrar' | 'revelar' | 'puntos' | 'podio';
export type VeladaId = 'corta' | 'media' | 'larga' | 'maraton' | 'sorpresa' | ModoId | 'propia';
export type Fuente = 'todas' | 'propias' | 'serie';
export type Nivel = 'mezcla' | 'facil' | 'medio' | 'dificil';
export type Fotos = 'si' | 'no' | 'solo';
export type FuenteMusica = 'juego' | 'mias' | 'enlace' | 'ninguna';

export type Ajustes = {
  readonly estilo: EstiloLectura;
  readonly leeExplicacion: boolean;
  readonly volumen: { readonly voz: number; readonly musica: number; readonly efectos: number };
  readonly restar: boolean;
  readonly peques: boolean;
  readonly automatico: boolean;
  readonly segundos: number;
  /** Contestar antes da más puntos. Sin esto, todos los aciertos valen lo mismo. */
  readonly velocidad: boolean;
  /** Quien llega tarde empieza con la puntuación más baja, y no con cero. */
  readonly alcanza: boolean;
  /** 0: cada cual por su cuenta. */
  readonly equipos: number;
  readonly velada: VeladaId;
  /** Preguntas de cada juego en la velada a medida. */
  readonly propia: Readonly<Record<ModoId, number>>;
  readonly fuente: Fuente;
  /** Los temas elegidos. Vacío: todos. */
  readonly temas: readonly string[];
  /** Solo preguntas de estos años, o null para todas. */
  readonly epoca: readonly [number, number] | null;
  readonly nivel: Nivel;
  readonly fotos: Fotos;
  /** Los juegos no van uno detrás de otro, sino a trozos y salteados. */
  readonly mezcla: boolean;
  /** `enlace`: de YouTube o de un archivo de sonido. Se recuerda aunque suene otra cosa. */
  readonly musica: { readonly fuente: FuenteMusica; readonly enlace: string };
};

export type Jugador = {
  readonly id: Id;
  /** Secreto del dispositivo: nunca sale en una vista. */
  readonly testigo: string;
  readonly nombre: string;
  readonly color: number;
  readonly figura: number;
  readonly equipo: number;
  readonly conectado: boolean;
  readonly presenta: boolean;
};

export type Pieza = { readonly papel: 'pregunta' | 'opcion' | 'solucion' | 'explicacion' | 'frase'; readonly indice: number; readonly texto: string; readonly clip: Id | null; readonly en: number; readonly ms: number; /** Cuánto hay que acelerar la grabación, si solo está a ritmo normal. */ readonly estira?: number };
export type LecturaViva = { readonly clave: Id; readonly inicio: number; readonly fin: number; readonly piezas: readonly Pieza[]; readonly ritmo: Ritmo };

export type Racha = { readonly actual: number; readonly mejor: number; readonly aciertos: number; readonly pulsos: number };
/** `dormido`: el móvil que lleva la partida se ha bloqueado o está en otra aplicación. */
export type MotivoPausa = 'manual' | 'sin-jugadores' | 'sin-pantalla' | 'dormido';
/** `oro`: desempate final. Solo juegan esas personas. `trozoDe`: es un trozo de un juego con tantas preguntas en total. */
export type Ronda = { readonly modo: ModoId; readonly preguntas: readonly PreguntaViva[]; readonly oro?: readonly Id[]; readonly trozoDe?: number };

export type Sala = {
  readonly codigo: string;
  readonly jugadores: readonly Jugador[];
  readonly anfitrion: Id | null;
  readonly ajustes: Ajustes;
  readonly fase: Fase;
  readonly desde: number;
  readonly hasta: number | null;
  readonly rondas: readonly Ronda[];
  readonly ronda: number;
  readonly indice: number;
  readonly estadoModo: unknown;
  readonly estadoRonda: unknown;
  readonly estadoRondaAntes: unknown;
  /** Al mezclar juegos, cómo se quedó cada uno la última vez que salió. */
  readonly guardados: Readonly<Partial<Record<ModoId, unknown>>>;
  /** Fotos de internet que no han llegado en esta partida. */
  readonly fotosMal: number;
  /** La tele ya tiene la foto de esta pregunta. */
  readonly fotoVista: boolean;
  readonly abierto: number;
  /** Segundos que el presentador suma o quita a la pregunta en curso. */
  readonly extra: number;
  /** Estilo de lectura prestado para las próximas preguntas. */
  readonly prestado: { readonly estilo: EstiloLectura; readonly quedan: number } | null;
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
  /** Preguntas que ha cargado desde su móvil quien lleva el mando. Son de esta sala: no se mezclan con las que hay guardadas en el aparato de la tele. */
  readonly cargadas: readonly Pregunta[];
  readonly aviso: string | null;
};

/** Voces grabadas disponibles, por texto y ritmo. */
export type Fonoteca = (texto: string, ritmo: Ritmo) => { readonly archivo: string; readonly ms: number; readonly estira?: number } | null;
export type Entorno = { readonly mundo: Mundo; readonly fonoteca: Fonoteca; readonly banco: readonly Pregunta[]; readonly ventanaMs: number };

export type Orden = { readonly id: Id; readonly tipo: string; readonly datos: unknown; readonly horaCliente?: number };
