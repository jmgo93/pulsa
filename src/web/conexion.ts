import type { Ritmo } from '../dominio/tipos.ts';
import type { Vista } from '../dominio/vistas.ts';

/** Trozo de `voz-<ritmo>.bin` que ocupa una grabación. */
export type Sitio = { readonly ritmo: Ritmo; readonly desde: number; readonly hasta: number };
export type Mensaje =
  | { tipo: 'vista'; vista: Vista }
  | { tipo: 'reloj'; id: string; servidor: number }
  | { tipo: 'bienvenida'; testigo: string }
  | { tipo: 'entra' }
  | { tipo: 'fuera' }
  | { tipo: 'cargadas'; tanda: number; nuevas: number }
  | { tipo: 'gesto'; quien: string }
  | { tipo: 'voces'; donde: Readonly<Record<string, Sitio | null>> }
  | { tipo: 'imagen'; id: string; parte: number; partes: number; datos: string }
  | { tipo: 'error'; texto: string };

/** Lo mínimo de un WebSocket: lo cumplen el de verdad, el intermediario y el de la propia página. */
export type Tubo = {
  readyState: number;
  send: (texto: string) => void;
  close: () => void;
  onopen: (() => void) | null;
  onmessage: ((e: { data: string }) => void) | null;
  /** `dato`: con el código 4411, la sala a la que se ha ido esa tele. */
  onclose: ((e: { code: number; dato?: string }) => void) | null;
};
export const tuboLocal = (): Tubo => new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`) as unknown as Tubo;

export type Conexion = {
  readonly manda: (tipo: string, datos?: unknown, en?: number) => void;
  /** Hora del servidor. Admite un instante de `performance.now()` ya capturado. */
  readonly hora: (en?: number) => number;
  readonly horaJuego: (v: Vista) => number;
};

const REPITE_MS = 12_000;
/** `crypto.randomUUID` no existe sin https, así que el identificador se hace aquí. */
let cuenta = 0;
const arranque = Math.random().toString(36).slice(2, 10);
const nuevoId = (): string => `${arranque}-${(cuenta += 1)}`;

export const conecta = (o: { readonly tubo: () => Tubo; readonly saluda: () => unknown; readonly recibe: (m: Mensaje) => void; readonly estado: (unida: boolean, codigo: number) => void }): Conexion => {
  let ws: Tubo | null = null;
  let desfase = Date.now() - performance.now();
  let medidas: { rtt: number; desfase: number }[] = [];
  const vuelo: Record<string, number> = {};
  let espera = 400;
  let ultimo = performance.now();
  /**
   * Lo último que ha hecho el jugador. Si la conexión se corta, puede haberse perdido sin aviso:
   * al volver se repite con el mismo identificador, y la mesa descarta lo que ya tenía.
   */
  let recientes: { en: number; orden: unknown }[] = [];

  const crudo = (x: unknown): boolean => {
    if (!ws || ws.readyState !== 1) return false;
    ws.send(JSON.stringify(x));
    return true;
  };
  const pregunta = (): void => {
    const id = nuevoId();
    vuelo[id] = performance.now();
    crudo({ id, tipo: 'reloj' });
  };
  const sincroniza = (): void => { for (let i = 0; i < 7; i++) setTimeout(pregunta, i * 130); };
  const anota = (id: string, servidor: number): void => {
    const salida = vuelo[id];
    if (salida === undefined) return;
    delete vuelo[id];
    const ahora = performance.now();
    medidas = [...medidas, { rtt: ahora - salida, desfase: servidor - (salida + ahora) / 2 }].slice(-14);
    const mejores = [...medidas].sort((a, b) => a.rtt - b.rtt).slice(0, 3);
    desfase = mejores.reduce((s, m) => s + m.desfase, 0) / mejores.length;
  };

  const abre = (): void => {
    const w = o.tubo();
    ws = w;
    w.onopen = () => {
      espera = 400;
      ultimo = performance.now();
      medidas = [];
      crudo({ id: nuevoId(), tipo: 'hola', datos: o.saluda() });
      recientes = recientes.filter((x) => performance.now() - x.en < REPITE_MS);
      recientes.forEach((x) => crudo(x.orden));
      sincroniza();
      o.estado(true, 0);
    };
    w.onmessage = (e) => {
      ultimo = performance.now();
      const m = JSON.parse(e.data) as Mensaje;
      if (m.tipo === 'reloj') anota(m.id, m.servidor);
      else o.recibe(m);
    };
    w.onclose = (e) => {
      if (ws !== w) return;
      ws = null;
      o.estado(false, e.code);
      if (e.code === 4001) return;
      setTimeout(abre, espera);
      espera = Math.min(3000, espera * 1.6);
    };
  };
  const revive = (): void => {
    if (document.hidden) return;
    /* Al desbloquear el móvil, la conexión puede parecer viva y no estarlo. */
    if (ws && ws.readyState === 1) sincroniza();
  };
  document.addEventListener('visibilitychange', revive);
  setInterval(sincroniza, 20_000);
  setInterval(() => {
    pregunta();
    const w = ws;
    if (w && w.readyState === 1 && performance.now() - ultimo > 9000) {
      ws = null;
      w.onclose = null;
      w.close();
      o.estado(false, 0);
      abre();
    }
  }, 3000);
  abre();

  const hora = (en = performance.now()): number => en + desfase;
  return {
    hora,
    horaJuego: (v) => (v.pausa ? v.pausa.en : hora()) - v.pausado,
    manda: (tipo, datos, en) => {
      const orden = { id: nuevoId(), tipo, datos, ...(en === undefined ? {} : { horaCliente: hora(en) }) };
      if (tipo === 'accion') recientes = [...recientes, { en: performance.now(), orden }].slice(-4);
      crudo(orden);
    },
  };
};
