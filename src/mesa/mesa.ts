import * as M from '../dominio/motor.ts';
import { acota, mediana, ventana } from '../dominio/reloj.ts';
import type { Entorno, Fonoteca, Id, Mundo, Papel, Pregunta, Sala } from '../dominio/tipos.ts';
import type { Sitio } from '../web/conexion.ts';
import { esEstilo, esLejana, esObjeto, leeOrden, leePreguntas, limpiaNombre, mezclaAjustes } from '../dominio/validar.ts';
import { vista } from '../dominio/vistas.ts';
import { aleatorio, codigoNuevo, entero } from './azar.ts';

/** Un dispositivo conectado, venga por WebSocket, por intermediario o de la propia página. */
export type Enchufe = {
  readonly abierto: () => boolean;
  readonly envia: (texto: string) => void;
  /** Mide la ida y vuelta: el otro extremo devuelve la misma marca por `alEco`. */
  readonly sonda: (marca: string) => void;
  readonly cierra: (codigo: number) => void;
};
export type Extremo = { readonly mensaje: (texto: string) => void; readonly eco: (marca: string) => void; readonly fin: () => void };
export type Almacen = { readonly lee: () => { readonly sala: Sala; readonly hora: number } | null; readonly guarda: (s: Sala, hora: number) => void };
export type Red = { readonly letras: number; readonly topeIdaVuelta: number; readonly ventanaMax: number };
export const RED_LOCAL: Red = { letras: 4, topeIdaVuelta: 150, ventanaMax: 250 };
/** Por internet los retrasos son mayores, así que el margen también. */
export const RED_INTERNET: Red = { letras: 6, topeIdaVuelta: 500, ventanaMax: 500 };

type Conexion = { readonly ws: Enchufe; papel: 'pantalla' | 'movil' | null; jugador: Id | null; rtts: number[]; ultima: string; fallos: number; cupo: number; sonido: boolean; gesto: number; canciones: number; falloMusica: string | null };

const id = (): Id => aleatorio(12);
const mundo = (): Mundo => ({ ahora: Date.now(), azar: (n) => entero(Math.max(1, n)), id });
const SIN_PANTALLA_MS = 4000;
/** Quien lleva el mando tiene este margen para volver (recarga, bloqueo del móvil) antes de cederlo. */
const RELEVO_MS = 15_000;
/** Quien está cargando preguntas sale a otra aplicación a copiarlas: el mando le espera más. */
const RESERVA_MS = 3 * 60_000;
/** Un corte breve no cuenta como ausencia: si no, la pregunta se cerraría sin esperar a quien está volviendo. */
const AUSENCIA_MS = 3000;
/** Tras reiniciar, quienes estaban siguen contando como presentes este rato: si no, el primero en volver cerraría la pregunta. */
const REGRESO_MS = 8000;
const LATIDO_MS = 5000;
const CUPO = 40;
const GESTO_MS = 700;
const MAX_PUNTOS = 5000;
/** Los intermediarios no admiten mensajes muy grandes: las fotos van por trozos. */
const TROZO = 12_000;
/** Pasado este tiempo, una partida guardada es de otro día: se conservan los ajustes y lo ya preguntado, no la gente. */
const CADUCA_MS = 4 * 3600_000;

export type Mesa = {
  readonly conecta: (ws: Enchufe) => Extremo;
  readonly clip: (id: string) => string | null;
  /** Imagen de la pregunta en curso, por su nombre al azar. */
  readonly imagen: (id: string) => string | null;
  readonly codigo: () => string;
  /** Si ese testigo es el de quien lleva el mando: solo esa persona toca los archivos de música. */
  readonly esMando: (testigo: string) => boolean;
  /** El aparato que lleva la partida deja de atender (pantalla bloqueada, otra aplicación) y vuelve. */
  readonly duerme: () => void;
  readonly despierta: () => void;
  readonly guardaYa: () => void;
  readonly cierra: () => void;
};

export const creaMesa = (o: { readonly fonoteca: Fonoteca; readonly banco: () => readonly Pregunta[]; readonly almacen: Almacen; readonly urls: () => readonly string[]; readonly red?: Red;
  /** Dónde está cada grabación, para la tele que se las baja por su cuenta. */
  readonly donde?: (archivo: string) => Sitio | null }): Mesa => {
  const red = o.red ?? RED_LOCAL;
  const codigo = (): string => codigoNuevo(red.letras);
  const conexiones = new Set<Conexion>();
  const aplicadas = new Map<Id, Set<Id>>();
  const leida = o.almacen.lee();
  const caducada = leida !== null && Date.now() - leida.hora > CADUCA_MS;
  const previa = caducada ? null : leida;
  let sala: Sala = previa
    ? M.pausa({ ...previa.sala, codigo: previa.sala.codigo.length === red.letras ? previa.sala.codigo : codigo(), jugadores: previa.sala.jugadores }, 'sin-jugadores', previa.hora)
    : { ...M.salaNueva(codigo()), ...(leida ? { ajustes: leida.sala.ajustes, vistas: leida.sala.vistas, cargadas: leida.sala.cargadas } : {}) };
  let direccion = 0;
  let reloj: ReturnType<typeof setTimeout> | null = null;
  let envio: ReturnType<typeof setTimeout> | null = null;
  let sinPantalla: ReturnType<typeof setTimeout> | null = null;
  let relevo: ReturnType<typeof setTimeout> | null = null;
  let reserva: { readonly quien: Id; readonly hasta: number } | null = null;
  const ausencias = new Map<Id, ReturnType<typeof setTimeout>>();
  /** Quienes estaban cuando se cerró el programa y aún no han vuelto. */
  const faltan = new Set<Id>(previa ? previa.sala.jugadores.filter((j) => j.conectado).map((j) => j.id) : []);
  const regreso = setTimeout(() => {
    const s = [...faltan].reduce((x, j) => M.conecta(x, j, false), sala);
    if (faltan.size === 0) return;
    faltan.clear();
    cambia(vigila(M.asienta(s, entorno())));
  }, REGRESO_MS);

  const pantallas = (): readonly Conexion[] => [...conexiones].filter((c) => c.papel === 'pantalla');
  const deJugador = (): readonly Conexion[] => [...conexiones].filter((c) => c.jugador !== null);
  /* La misma lista mientras no cambie nada: quien la recorre se apoya en eso para no repetir cuentas. */
  let junto: { readonly serie: readonly Pregunta[]; readonly cargadas: readonly Pregunta[]; readonly todo: readonly Pregunta[] } | null = null;
  const banco = (): readonly Pregunta[] => {
    const serie = o.banco();
    if (sala.cargadas.length === 0) return serie;
    if (junto?.serie !== serie || junto.cargadas !== sala.cargadas) junto = { serie, cargadas: sala.cargadas, todo: [...serie, ...sala.cargadas] };
    return junto.todo;
  };
  const entorno = (): Entorno => ({ mundo: mundo(), fonoteca: o.fonoteca, banco: banco(), ventanaMs: ventana(deJugador().map((c) => mediana(c.rtts)), red.ventanaMax) });

  const manda = (c: Conexion, x: unknown): void => {
    if (c.ws.abierto()) c.ws.envia(JSON.stringify(x));
  };
  const papelDe = (c: Conexion): Papel => (c.papel === 'pantalla' ? 'pantalla' : sala.jugadores.some((j) => j.id === c.jugador && j.presenta) ? 'presentador' : 'jugador');

  const reparte = (): void => {
    envio = null;
    const ent = entorno();
    const extras = { direcciones: o.urls(), direccion, haySonido: pantallas().some((p) => p.sonido), hayPantalla: pantallas().length > 0,
      canciones: Math.max(0, ...pantallas().map((p) => p.canciones)), falloMusica: pantallas().map((p) => p.falloMusica).find((f) => f !== null) ?? null };
    for (const c of conexiones) {
      if (c.papel === null || (c.papel === 'movil' && c.jugador === null)) continue;
      const texto = JSON.stringify({ tipo: 'vista', vista: vista(sala, papelDe(c), c.jugador, ent, extras) });
      if (texto !== c.ultima) {
        c.ultima = texto;
        if (c.ws.abierto()) c.ws.envia(texto);
      }
    }
    o.almacen.guarda(sala, Date.now());
  };

  const cambia = (s: Sala): void => {
    sala = M.avanza(s, entorno());
    if (reloj) clearTimeout(reloj);
    const f = M.falta(sala, Date.now());
    reloj = f === null ? null : setTimeout(() => cambia(sala), Math.max(1, f));
    envio ??= setTimeout(reparte, 12);
  };

  /** Si se va todo el mundo o la tele, la partida espera sola; al volver, sigue sola. */
  const vigila = (s: Sala): Sala => {
    const t = Date.now();
    const hayGente = s.jugadores.some((j) => j.conectado && !j.presenta && !faltan.has(j.id));
    const hayTele = pantallas().length > 0;
    let x = s;
    if (s.jugadores.some((j) => j.id === s.anfitrion && j.conectado)) { if (relevo) clearTimeout(relevo); relevo = null; }
    else relevo ??= setTimeout(() => { relevo = null; cambia(M.hereda(sala)); }, s.fase === 'sala' && reserva?.quien === s.anfitrion ? Math.max(RELEVO_MS, reserva.hasta - t) : RELEVO_MS);
    if (x.pausa?.motivo === 'sin-jugadores' && hayGente) x = M.sigue(x, t);
    if (x.pausa?.motivo === 'sin-pantalla' && hayTele) x = M.sigue(x, t);
    if (!hayGente) return M.pausa(x, 'sin-jugadores', t);
    if (hayTele && sinPantalla) {
      clearTimeout(sinPantalla);
      sinPantalla = null;
    } else if (!hayTele && !sinPantalla)
      sinPantalla = setTimeout(() => {
        sinPantalla = null;
        if (pantallas().length === 0) cambia(M.pausa(sala, 'sin-pantalla', Date.now()));
      }, SIN_PANTALLA_MS);
    return x;
  };

  const repetida = (quien: Id, orden: Id): boolean => {
    const s = aplicadas.get(quien) ?? new Set<Id>();
    aplicadas.set(quien, s);
    if (s.has(orden)) return true;
    s.add(orden);
    if (s.size > 200) for (const x of s) { s.delete(x); break; }
    return false;
  };

  const ordena = (c: Conexion, quien: Id, tipo: string, d: unknown, horaCliente: number | undefined): void => {
    const j = sala.jugadores.find((x) => x.id === quien);
    if (!j) return;
    const ent = entorno();
    const t = ent.mundo.ahora;
    const dato = esObjeto(d) ? d : {};
    const otro = typeof dato.quien === 'string' ? dato.quien : '';
    /* Una respuesta que llega tarde es de la pregunta anterior: no puede contar para esta. */
    if (tipo === 'accion' && typeof dato.numero === 'number' && dato.numero !== M.numeroPregunta(sala) + 1) return;
    if (tipo === 'accion') {
      const en = acota(horaCliente, t, mediana(c.rtts), red.topeIdaVuelta);
      const p = sala.pausa;
      /* Se contestó antes de la pausa y ha llegado después: cuenta, como si el reloj siguiera parado en ese instante. */
      if (p && en < p.en) return cambia({ ...M.actua({ ...sala, pausa: null }, quien, d, en, { ...ent, mundo: { ...ent.mundo, ahora: p.en } }), pausa: p });
      return cambia(M.actua(M.avanza(sala, ent), quien, d, en, ent));
    }
    if (tipo === 'salir') return expulsa(quien);
    if (tipo === 'equipo') return cambia(M.cambiaEquipo(sala, quien, Number(dato.equipo)));
    if (tipo === 'gesto') {
      if (t - c.gesto < GESTO_MS) return;
      c.gesto = t;
      return pantallas().forEach((p) => manda(p, { tipo: 'gesto', quien }));
    }
    if (quien !== sala.anfitrion && !j.presenta) return;
    switch (tipo) {
      case 'empezar': return cambia(vigila(M.empieza(sala, ent)));
      case 'siguiente': return cambia(M.siguiente(sala, ent));
      case 'pausa': return cambia(M.pausa(sala, 'manual', t));
      case 'seguir': return cambia(vigila(M.sigue(sala, t)));
      case 'repetir': return cambia(M.repite(sala, ent));
      case 'anular': return cambia(M.anula(sala, ent));
      case 'terminar': return cambia(M.termina(sala, ent));
      case 'sala': return cambia(M.aSala(sala));
      case 'ajustes': return cambia(M.conAjustes(sala, mezclaAjustes(sala.ajustes, d)));
      case 'mezclar': return cambia(M.mezclaEquipos(sala, ent.mundo.azar));
      case 'limpiar': return cambia(M.limpia(sala));
      case 'presentar': return cambia(vigila(M.presentador(sala, quien, dato.si === true)));
      case 'ceder': return cambia(sala.jugadores.some((x) => x.id === otro && x.conectado) ? { ...sala, anfitrion: otro } : sala);
      case 'expulsar': return otro === quien ? undefined : expulsa(otro);
      /* Se han guardado o quitado canciones: la tele vuelve a mirar cuáles hay. */
      case 'canciones': return pantallas().forEach((p) => manda(p, { tipo: 'canciones' }));
      case 'reserva': reserva = { quien, hasta: t + RESERVA_MS }; return;
      /* Llegan por tandas, porque los mensajes son cortos, y solo entre partidas. */
      case 'cargar': {
        if (sala.fase !== 'sala' && sala.fase !== 'podio') return;
        const { buenas } = leePreguntas(Array.isArray(dato.lista) ? dato.lista.slice(0, 40) : [], 'sala', true);
        const antes = sala.cargadas.length;
        /* Una foto incrustada pesa demasiado para este camino; una dirección, no. */
        cambia(M.carga(sala, buenas.map((p) => (esLejana(p.imagen) ? p : { ...p, imagen: null, credito: '', aclara: false })), o.banco()));
        return manda(c, { tipo: 'cargadas', tanda: Number(dato.tanda), nuevas: sala.cargadas.length - antes });
      }
      case 'descargar': return sala.fase === 'sala' || sala.fase === 'podio' ? cambia(M.descarga(sala)) : undefined;
      case 'tiempo': return Number.isInteger(dato.segundos) ? cambia(M.masTiempo(sala, Number(dato.segundos), ent)) : undefined;
      case 'prestar': { const e = esEstilo(dato.estilo); return e && Number.isInteger(dato.preguntas) ? cambia(M.presta(sala, e, Math.min(20, Number(dato.preguntas)))) : undefined; }
      /* Solo quien presenta: quien juega no se da puntos a sí mismo. */
      case 'sumar': return j.presenta && Number.isInteger(dato.puntos) && Math.abs(Number(dato.puntos)) <= MAX_PUNTOS ? cambia(M.suma(sala, otro, Number(dato.puntos))) : undefined;
      default: return undefined;
    }
  };

  const expulsa = (quien: Id): void => {
    for (const c of deJugador()) if (c.jugador === quien) {
      manda(c, { tipo: 'fuera' });
      c.jugador = null;
    }
    faltan.delete(quien);
    cambia(vigila(M.sale(sala, quien)));
  };

  const adopta = (c: Conexion, jugador: Id): void => {
    for (const v of deJugador()) if (v !== c && v.jugador === jugador) {
      v.jugador = null;
      v.ws.cierra(4001);
    }
    c.jugador = jugador;
    const a = ausencias.get(jugador);
    if (a) { clearTimeout(a); ausencias.delete(jugador); }
    faltan.delete(jugador);
    cambia(vigila(M.conecta(sala, jugador, true)));
  };

  const hola = (c: Conexion, d: Record<string, unknown>): void => {
    if (d.papel === 'pantalla') {
      c.papel = 'pantalla';
      return cambia(vigila(sala));
    }
    c.papel = 'movil';
    const j = typeof d.testigo === 'string' ? sala.jugadores.find((x) => x.testigo === d.testigo) : undefined;
    return j ? adopta(c, j.id) : manda(c, { tipo: 'entra' });
  };

  const entra = (c: Conexion, d: Record<string, unknown>): void => {
    if (c.papel !== 'movil' || c.jugador) return;
    const no = (texto: string): void => manda(c, { tipo: 'error', texto });
    if (typeof d.codigo !== 'string' || d.codigo.trim().toUpperCase() !== sala.codigo) return no('Ese código no es el que sale en la tele.');
    const nombre = limpiaNombre(d.nombre);
    if (!nombre) return no('Prueba con otro nombre.');
    if (sala.jugadores.some((j) => j.nombre.toLowerCase() === nombre.toLowerCase())) return no('Ese nombre ya está cogido.');
    const n = (x: unknown): number => (Number.isInteger(x) ? Math.abs(Number(x)) % 8 : 0);
    const nuevo = { id: id(), testigo: aleatorio(24), nombre, color: n(d.color), figura: n(d.figura) };
    const s = M.entra(sala, nuevo);
    if (!s) return no('La sala está llena.');
    sala = s;
    manda(c, { tipo: 'bienvenida', testigo: nuevo.testigo });
    adopta(c, nuevo.id);
  };

  const clip = (x: string): string | null => (Object.prototype.hasOwnProperty.call(sala.clips, x) ? (sala.clips[x] ?? null) : null);
  const imagen = (x: string): string | null => {
    const p = M.preguntaActual(sala);
    return p !== null && p.imagen === x && sala.fase !== 'presentacion' ? (banco().find((q) => q.id === p.id)?.imagen ?? null) : null;
  };
  /** Lo que pide una tele que solo muestra. Los nombres son al azar, así que preguntar por ellos no adelanta nada. */
  const surte = (c: Conexion, tipo: string, d: Record<string, unknown>): void => {
    if (tipo === 'voces' && Array.isArray(d.ids)) {
      const donde: Record<string, unknown> = {};
      d.ids.slice(0, 60).forEach((x: unknown) => { if (typeof x === 'string') { const a = clip(x); donde[x] = a === null ? null : (o.donde?.(a) ?? null); } });
      return manda(c, { tipo: 'voces', donde });
    }
    if (tipo !== 'imagen' || typeof d.id !== 'string') return;
    const foto = imagen(d.id) ?? '';
    const partes = Math.max(1, Math.ceil(foto.length / TROZO));
    for (let i = 0; i < partes; i++) manda(c, { tipo: 'imagen', id: d.id, parte: i, partes, datos: foto.slice(i * TROZO, (i + 1) * TROZO) });
  };

  const recibe = (c: Conexion, crudo: string): void => {
    if (c.cupo-- <= 0) return;
    let x: unknown;
    try {
      x = JSON.parse(crudo);
    } catch {
      return;
    }
    const orden = leeOrden(x);
    if (!orden) return;
    const d = esObjeto(orden.datos) ? orden.datos : {};
    if (orden.tipo === 'reloj') return manda(c, { tipo: 'reloj', id: orden.id, servidor: Date.now() });
    if (orden.tipo === 'hola') return c.papel === null ? hola(c, d) : undefined;
    if (orden.tipo === 'entrar') return entra(c, d);
    if (c.papel === 'pantalla') {
      if (orden.tipo === 'lista' && typeof d.numero === 'number') return cambia((d.sinFoto === true ? M.sinFoto : M.pantallaLista)(sala, d.numero - 1, entorno()));
      if (orden.tipo === 'sonido') { c.sonido = d.si === true; return cambia(sala); }
      if (orden.tipo === 'musica') {
        c.canciones = Number.isInteger(d.canciones) ? Math.min(999, Math.max(0, Number(d.canciones))) : 0;
        c.falloMusica = ['mias', 'enlace', 'youtube'].find((f) => f === d.fallo) ?? null;
        return cambia(sala);
      }
      if (orden.tipo === 'direccion') { direccion = (direccion + 1) % Math.max(1, o.urls().length); return cambia(sala); }
      return surte(c, orden.tipo, d);
    }
    if (c.jugador && !repetida(c.jugador, orden.id)) ordena(c, c.jugador, orden.tipo, orden.datos, orden.horaCliente);
  };

  const conecta = (ws: Enchufe): Extremo => {
    const c: Conexion = { ws, papel: null, jugador: null, rtts: [], ultima: '', fallos: 0, cupo: CUPO, sonido: false, gesto: 0, canciones: 0, falloMusica: null };
    conexiones.add(c);
    const mide = (): void => { if (ws.abierto()) ws.sonda(String(performance.now())); };
    for (let i = 0; i < 5; i++) setTimeout(mide, i * 160);
    return {
      eco: (marca) => {
      c.fallos = 0;
      const ms = performance.now() - Number(marca);
      if (ms >= 0 && ms < 5000) c.rtts = [...c.rtts, ms].slice(-9);
      },
      mensaje: (texto) => recibe(c, texto),
      fin: () => {
      if (!conexiones.has(c)) return;
      conexiones.delete(c);
      const j = c.jugador;
      const esta = (): boolean => deJugador().some((v) => v.jugador === j);
      if (j && !esta() && !ausencias.has(j)) ausencias.set(j, setTimeout(() => {
        ausencias.delete(j);
        if (!esta()) cambia(vigila(M.asienta(M.conecta(sala, j, false), entorno())));
      }, AUSENCIA_MS));
      cambia(vigila(sala));
      },
    };
  };

  const latido = setInterval(() => {
    for (const c of conexiones) {
      if (c.fallos++ >= 2) c.ws.cierra(4000);
      else if (c.ws.abierto()) c.ws.sonda(String(performance.now()));
    }
  }, LATIDO_MS);
  const cupos = setInterval(() => { for (const c of conexiones) c.cupo = CUPO; }, 1000);

  return {
    conecta,
    clip,
    imagen,
    codigo: () => sala.codigo,
    esMando: (t) => t !== '' && sala.jugadores.some((j) => j.testigo === t && (j.id === sala.anfitrion || j.presenta)),
    /* Se avisa en el acto: el móvil puede congelar la página un instante después. */
    duerme: () => { cambia(M.pausa(sala, 'dormido', Date.now())); if (envio) clearTimeout(envio); reparte(); },
    despierta: () => { if (sala.pausa?.motivo === 'dormido') cambia(vigila(M.sigue(sala, Date.now()))); },
    guardaYa: () => o.almacen.guarda(sala, Date.now()),
    cierra: () => { clearInterval(latido); clearInterval(cupos); if (reloj) clearTimeout(reloj); if (envio) clearTimeout(envio); if (sinPantalla) clearTimeout(sinPantalla); if (relevo) clearTimeout(relevo); clearTimeout(regreso); ausencias.forEach((a) => clearTimeout(a)); },
  };
};
